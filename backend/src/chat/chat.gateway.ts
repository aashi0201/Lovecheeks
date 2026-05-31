import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  ConnectedSocket,
  MessageBody,
} from '@nestjs/websockets';
import { Logger, UseGuards } from '@nestjs/common';
import { Server, Socket } from 'socket.io';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { ChatService } from './chat.service';
import { RoomsService } from '../rooms/rooms.service';
import { MessageType } from './entities/message.entity';

/**
 * Chat WebSocket Gateway.
 * 
 * Handles real-time messaging, typing indicators, and room events.
 * 
 * Socket.IO events:
 * - join_room: Join a chat room
 * - leave_room: Leave a chat room
 * - send_message: Send a message to a room
 * - typing_start: Broadcast typing indicator
 * - typing_stop: Stop typing indicator
 * 
 * Server emits:
 * - new_message: New message received
 * - user_joined: User joined the room
 * - user_left: User left the room
 * - user_typing: Someone is typing
 * - user_stopped_typing: Someone stopped typing
 * - error: Error message
 */
@WebSocketGateway({
  cors: {
    origin: '*', // TODO: Restrict in production
  },
  namespace: '/chat',
})
export class ChatGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(ChatGateway.name);

  // Track connected users: socketId -> { userId, username }
  private connectedUsers = new Map<
    string,
    { userId: string; username: string; displayName: string }
  >();

  // Simple connection rate limiting
  private connectionAttempts = new Map<string, { count: number; resetAt: number }>();
  private readonly MAX_CONNECTIONS_PER_MINUTE = 30;

  constructor(
    private readonly chatService: ChatService,
    private readonly roomsService: RoomsService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  /**
   * Authenticate on connection using JWT from handshake.
   */
  async handleConnection(client: Socket) {
    try {
      // Rate limit connections by IP
      const clientIp =
        client.handshake.headers['x-forwarded-for']?.toString() ||
        client.handshake.address;

      if (this.isRateLimited(clientIp)) {
        this.logger.warn(`Rate limited connection from ${clientIp}`);
        client.emit('error', { message: 'Too many connection attempts' });
        client.disconnect();
        return;
      }

      // Extract JWT from auth header or query
      const token =
        client.handshake.auth?.token ||
        client.handshake.headers?.authorization?.replace('Bearer ', '');

      if (!token) {
        client.emit('error', { message: 'Authentication required' });
        client.disconnect();
        return;
      }

      // Verify JWT
      const payload = this.jwtService.verify(token, {
        secret: this.configService.get<string>('JWT_ACCESS_SECRET'),
      });

      // Store user info on the socket
      this.connectedUsers.set(client.id, {
        userId: payload.sub,
        username: payload.username,
        displayName: payload.displayName || payload.username,
      });

      this.logger.log(
        `Client connected: ${payload.username} (${client.id})`,
      );
    } catch (error) {
      this.logger.warn(`Auth failed for socket ${client.id}: ${error.message}`);
      client.emit('error', { message: 'Invalid authentication token' });
      client.disconnect();
    }
  }

  handleDisconnect(client: Socket) {
    const user = this.connectedUsers.get(client.id);
    if (user) {
      this.logger.log(`Client disconnected: ${user.username} (${client.id})`);
      this.connectedUsers.delete(client.id);
    }
  }

  /**
   * Join a chat room.
   */
  @SubscribeMessage('join_room')
  async handleJoinRoom(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string },
  ) {
    const user = this.connectedUsers.get(client.id);
    if (!user) return;

    // Verify user is a member of this room
    const isMember = await this.roomsService.isMember(data.roomId, user.userId);
    if (!isMember) {
      client.emit('error', { message: 'You are not a member of this room' });
      return;
    }

    // Join the Socket.IO room
    client.join(data.roomId);

    // Broadcast to room that user joined
    client.to(data.roomId).emit('user_joined', {
      userId: user.userId,
      username: user.username,
      displayName: user.displayName,
    });

    this.logger.log(`${user.username} joined room ${data.roomId}`);
  }

  /**
   * Leave a chat room.
   */
  @SubscribeMessage('leave_room')
  async handleLeaveRoom(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string },
  ) {
    const user = this.connectedUsers.get(client.id);
    if (!user) return;

    client.leave(data.roomId);

    client.to(data.roomId).emit('user_left', {
      userId: user.userId,
      username: user.username,
    });

    this.logger.log(`${user.username} left room ${data.roomId}`);
  }

  /**
   * Send a message to a room.
   */
  @SubscribeMessage('send_message')
  async handleSendMessage(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string; content: string; type?: MessageType },
  ) {
    const user = this.connectedUsers.get(client.id);
    if (!user) return;

    // Validate content
    if (!data.content || data.content.trim().length === 0) {
      client.emit('error', { message: 'Message content cannot be empty' });
      return;
    }

    if (data.content.length > 4000) {
      client.emit('error', { message: 'Message too long (max 4000 characters)' });
      return;
    }

    // Persist to database
    const message = await this.chatService.saveMessage({
      roomId: data.roomId,
      senderId: user.userId,
      content: data.content.trim(),
      type: data.type || MessageType.TEXT,
    });

    // Broadcast to the entire room (including sender)
    this.server.to(data.roomId).emit('new_message', message);
  }

  /**
   * Typing indicator — start.
   */
  @SubscribeMessage('typing_start')
  handleTypingStart(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string },
  ) {
    const user = this.connectedUsers.get(client.id);
    if (!user) return;

    client.to(data.roomId).emit('user_typing', {
      userId: user.userId,
      username: user.username,
    });
  }

  /**
   * Typing indicator — stop.
   */
  @SubscribeMessage('typing_stop')
  handleTypingStop(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { roomId: string },
  ) {
    const user = this.connectedUsers.get(client.id);
    if (!user) return;

    client.to(data.roomId).emit('user_stopped_typing', {
      userId: user.userId,
      username: user.username,
    });
  }

  // ──────────────────────────────────────────────────────────
  // Connection Rate Limiting
  // ──────────────────────────────────────────────────────────

  private isRateLimited(ip: string): boolean {
    const now = Date.now();
    const attempts = this.connectionAttempts.get(ip);

    if (!attempts || now > attempts.resetAt) {
      this.connectionAttempts.set(ip, {
        count: 1,
        resetAt: now + 60000, // 1 minute window
      });
      return false;
    }

    attempts.count++;
    return attempts.count > this.MAX_CONNECTIONS_PER_MINUTE;
  }
}
