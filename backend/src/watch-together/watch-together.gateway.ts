import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  ConnectedSocket,
  MessageBody,
} from '@nestjs/websockets';
import { Logger } from '@nestjs/common';
import { Server, Socket } from 'socket.io';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { WatchTogetherService } from './watch-together.service';

/**
 * Watch Together Gateway.
 *
 * Socket events:
 *   Client → Server:
 *     watch:start     { roomId, mediaUrl, mediaTitle, duration }
 *     watch:play      { roomId }
 *     watch:pause     { roomId, position }
 *     watch:seek      { roomId, position }
 *     watch:sync      { roomId }  (late joiner requests sync)
 *     watch:end       { roomId }
 *     watch:transfer  { roomId, newHostId }
 *
 *   Server → Client:
 *     watch:state     { ...WatchState }
 *     watch:ended     { roomId }
 *     watch:error     { message }
 */
@WebSocketGateway({
  cors: { origin: '*' },
  namespace: '/watch',
})
export class WatchTogetherGateway {
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(WatchTogetherGateway.name);
  private connectedUsers = new Map<string, string>(); // socketId → userId

  constructor(
    private readonly watchService: WatchTogetherService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async handleConnection(client: Socket) {
    try {
      const token =
        client.handshake.auth?.token ||
        client.handshake.headers?.authorization?.replace('Bearer ', '');
      if (!token) { client.disconnect(); return; }

      const payload = this.jwtService.verify(token, {
        secret: this.configService.get<string>('JWT_ACCESS_SECRET'),
      });
      this.connectedUsers.set(client.id, payload.sub);
    } catch {
      client.disconnect();
    }
  }

  handleDisconnect(client: Socket) {
    this.connectedUsers.delete(client.id);
  }

  @SubscribeMessage('watch:start')
  async handleStart(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: {
      roomId: string;
      mediaUrl: string;
      mediaTitle: string;
      duration: number;
    },
  ) {
    const userId = this.connectedUsers.get(client.id);
    if (!userId) return;

    const state = await this.watchService.startSession(
      data.roomId,
      userId,
      data.mediaUrl,
      data.mediaTitle,
      data.duration,
    );

    client.join(`watch:${data.roomId}`);
    this.server.to(`watch:${data.roomId}`).emit('watch:state', state);
  }

  @SubscribeMessage('watch:play')
  async handlePlay(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string },
  ) {
    const userId = this.connectedUsers.get(client.id);
    if (!userId) return;

    const state = await this.watchService.updateState(data.roomId, userId, {
      state: 'playing',
    });

    if (state) {
      this.server.to(`watch:${data.roomId}`).emit('watch:state', state);
    } else {
      client.emit('watch:error', { message: 'Only the host can control playback' });
    }
  }

  @SubscribeMessage('watch:pause')
  async handlePause(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string; position: number },
  ) {
    const userId = this.connectedUsers.get(client.id);
    if (!userId) return;

    const state = await this.watchService.updateState(data.roomId, userId, {
      state: 'paused',
      position: data.position,
    });

    if (state) {
      this.server.to(`watch:${data.roomId}`).emit('watch:state', state);
    }
  }

  @SubscribeMessage('watch:seek')
  async handleSeek(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string; position: number },
  ) {
    const userId = this.connectedUsers.get(client.id);
    if (!userId) return;

    const state = await this.watchService.updateState(data.roomId, userId, {
      position: data.position,
    });

    if (state) {
      this.server.to(`watch:${data.roomId}`).emit('watch:state', state);
    }
  }

  @SubscribeMessage('watch:sync')
  async handleSync(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string },
  ) {
    const userId = this.connectedUsers.get(client.id);
    if (!userId) return;

    client.join(`watch:${data.roomId}`);
    await this.watchService.addViewer(data.roomId, userId);

    const state = await this.watchService.getState(data.roomId);
    if (state) {
      client.emit('watch:state', state);
    } else {
      client.emit('watch:error', { message: 'No active watch session' });
    }
  }

  @SubscribeMessage('watch:end')
  async handleEnd(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string },
  ) {
    const userId = this.connectedUsers.get(client.id);
    if (!userId) return;

    await this.watchService.endSession(data.roomId);
    this.server.to(`watch:${data.roomId}`).emit('watch:ended', {
      roomId: data.roomId,
    });
  }

  @SubscribeMessage('watch:transfer')
  async handleTransfer(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string; newHostId: string },
  ) {
    const userId = this.connectedUsers.get(client.id);
    if (!userId) return;

    const success = await this.watchService.transferHost(
      data.roomId,
      userId,
      data.newHostId,
    );

    if (success) {
      const state = await this.watchService.getState(data.roomId);
      this.server.to(`watch:${data.roomId}`).emit('watch:state', state);
    } else {
      client.emit('watch:error', { message: 'Cannot transfer host control' });
    }
  }
}
