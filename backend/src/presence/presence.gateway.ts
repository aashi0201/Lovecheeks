import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  ConnectedSocket,
  MessageBody,
} from '@nestjs/websockets';
import { Logger } from '@nestjs/common';
import { Server, Socket } from 'socket.io';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { PresenceService } from './presence.service';

/**
 * Presence WebSocket Gateway.
 *
 * Handles heartbeat pings and broadcasts presence updates
 * to rooms. Separate namespace from chat to keep concerns clean.
 */
@WebSocketGateway({
  cors: { origin: '*' },
  namespace: '/presence',
})
export class PresenceGateway
  implements OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(PresenceGateway.name);
  private connectedUsers = new Map<string, string>(); // socketId → userId

  constructor(
    private readonly presenceService: PresenceService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async handleConnection(client: Socket) {
    try {
      const token =
        client.handshake.auth?.token ||
        client.handshake.headers?.authorization?.replace('Bearer ', '');

      if (!token) {
        client.disconnect();
        return;
      }

      const payload = this.jwtService.verify(token, {
        secret: this.configService.get<string>('JWT_ACCESS_SECRET'),
      });

      this.connectedUsers.set(client.id, payload.sub);
      await this.presenceService.setOnline(payload.sub, {
        socketId: client.id,
        mood: 'online',
      });

      this.logger.log(`Presence: ${payload.username} connected`);
    } catch {
      client.disconnect();
    }
  }

  async handleDisconnect(client: Socket) {
    const userId = this.connectedUsers.get(client.id);
    if (userId) {
      await this.presenceService.setOffline(userId);
      this.connectedUsers.delete(client.id);
      this.logger.log(`Presence: ${userId} disconnected`);
    }
  }

  /**
   * Client sends a heartbeat every ~30s to stay "online".
   */
  @SubscribeMessage('heartbeat')
  async handleHeartbeat(@ConnectedSocket() client: Socket) {
    const userId = this.connectedUsers.get(client.id);
    if (userId) {
      await this.presenceService.heartbeat(userId);
    }
  }

  /**
   * Client updates their status mood.
   */
  @SubscribeMessage('update_mood')
  async handleUpdateMood(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { mood: string; roomId?: string },
  ) {
    const userId = this.connectedUsers.get(client.id);
    if (!userId) return;

    await this.presenceService.setOnline(userId, {
      socketId: client.id,
      roomId: data.roomId,
      mood: data.mood,
    });

    // Broadcast mood update to the room
    if (data.roomId) {
      client.to(data.roomId).emit('mood_updated', {
        userId,
        mood: data.mood,
      });
    }
  }

  /**
   * Client requests who's online in a room.
   */
  @SubscribeMessage('get_room_presence')
  async handleGetRoomPresence(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string },
  ) {
    const onlineUsers =
      await this.presenceService.getRoomOnlineUsers(data.roomId);
    client.emit('room_presence', {
      roomId: data.roomId,
      onlineUserIds: onlineUsers,
    });
  }
}
