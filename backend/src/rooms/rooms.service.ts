import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, LessThan } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import { Room, RoomMembership, InviteLink } from './entities';
import { RoomType, MemberRole, VibeTheme } from './enums';
import { CreateRoomDto, UpdateRoomDto, CreateInviteLinkDto } from './dto';

@Injectable()
export class RoomsService {
  private readonly logger = new Logger(RoomsService.name);

  constructor(
    @InjectRepository(Room)
    private readonly roomsRepository: Repository<Room>,
    @InjectRepository(RoomMembership)
    private readonly membershipsRepository: Repository<RoomMembership>,
    @InjectRepository(InviteLink)
    private readonly inviteLinksRepository: Repository<InviteLink>,
  ) {}

  // ──────────────────────────────────────────────────────────
  // Room CRUD
  // ──────────────────────────────────────────────────────────

  /**
   * Create a new room. The creating user becomes the owner.
   */
  async createRoom(userId: string, dto: CreateRoomDto): Promise<Room> {
    // Generate a unique slug from the name
    const baseSlug = dto.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 40);
    const slug = `${baseSlug}-${uuidv4().slice(0, 8)}`;

    const room = this.roomsRepository.create({
      name: dto.name,
      slug,
      description: dto.description,
      type: dto.type || RoomType.PERMANENT,
      vibeTheme: dto.vibeTheme || VibeTheme.MIDNIGHT,
      ownerId: userId,
      isPublic: dto.isPublic ?? false,
      maxMembers: dto.maxMembers ?? 50,
      icebreakersEnabled: dto.icebreakersEnabled ?? true,
      expiresAt: dto.expiresInHours
        ? new Date(Date.now() + dto.expiresInHours * 60 * 60 * 1000)
        : null,
    });

    const savedRoom = await this.roomsRepository.save(room);

    // Automatically add the owner as a member with OWNER role
    await this.membershipsRepository.save({
      roomId: savedRoom.id,
      userId,
      role: MemberRole.OWNER,
    });

    this.logger.log(`Room created: ${savedRoom.name} (${savedRoom.id}) by ${userId}`);
    return savedRoom;
  }

  /**
   * Update room settings. Only owner or admin can update.
   */
  async updateRoom(
    roomId: string,
    userId: string,
    dto: UpdateRoomDto,
  ): Promise<Room> {
    const room = await this.findRoomOrFail(roomId);
    await this.assertAdminOrOwner(roomId, userId);

    Object.assign(room, {
      ...(dto.name !== undefined && { name: dto.name }),
      ...(dto.description !== undefined && { description: dto.description }),
      ...(dto.vibeTheme !== undefined && { vibeTheme: dto.vibeTheme }),
      ...(dto.isPublic !== undefined && { isPublic: dto.isPublic }),
      ...(dto.maxMembers !== undefined && { maxMembers: dto.maxMembers }),
      ...(dto.icebreakersEnabled !== undefined && {
        icebreakersEnabled: dto.icebreakersEnabled,
      }),
    });

    return this.roomsRepository.save(room);
  }

  /**
   * Delete a room. Only the owner can delete.
   */
  async deleteRoom(roomId: string, userId: string): Promise<void> {
    const room = await this.findRoomOrFail(roomId);
    if (room.ownerId !== userId) {
      throw new ForbiddenException('Only the room owner can delete this room');
    }
    await this.roomsRepository.remove(room);
    this.logger.log(`Room deleted: ${room.name} (${roomId}) by ${userId}`);
  }

  /**
   * Get a room by ID with member count.
   */
  async getRoomById(roomId: string): Promise<Room & { memberCount: number }> {
    const room = await this.findRoomOrFail(roomId);
    const memberCount = await this.membershipsRepository.count({
      where: { roomId },
    });
    return { ...room, memberCount };
  }

  /**
   * Get a room by slug.
   */
  async getRoomBySlug(slug: string): Promise<Room | null> {
    return this.roomsRepository.findOne({ where: { slug } });
  }

  /**
   * List rooms the user is a member of.
   */
  async getUserRooms(userId: string): Promise<Room[]> {
    const memberships = await this.membershipsRepository.find({
      where: { userId },
      relations: { room: true },
    });
    return memberships.map((m) => m.room);
  }

  /**
   * List public rooms (for discovery/explore page).
   */
  async getPublicRooms(
    page: number = 1,
    limit: number = 20,
  ): Promise<{ rooms: Room[]; total: number }> {
    const [rooms, total] = await this.roomsRepository.findAndCount({
      where: { isPublic: true },
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    return { rooms, total };
  }

  // ──────────────────────────────────────────────────────────
  // Membership
  // ──────────────────────────────────────────────────────────

  /**
   * Add a user to a room.
   */
  async joinRoom(
    roomId: string,
    userId: string,
    role: MemberRole = MemberRole.MEMBER,
  ): Promise<RoomMembership> {
    const room = await this.findRoomOrFail(roomId);

    // Check if already a member
    const existing = await this.membershipsRepository.findOne({
      where: { roomId, userId },
    });
    if (existing) {
      return existing; // Already a member, return existing membership
    }

    // Check member count
    const memberCount = await this.membershipsRepository.count({
      where: { roomId },
    });
    if (memberCount >= room.maxMembers) {
      throw new BadRequestException('Room is full');
    }

    const membership = this.membershipsRepository.create({
      roomId,
      userId,
      role,
    });

    this.logger.log(`User ${userId} joined room ${roomId}`);
    return this.membershipsRepository.save(membership);
  }

  /**
   * Remove a user from a room.
   */
  async leaveRoom(roomId: string, userId: string): Promise<void> {
    const room = await this.findRoomOrFail(roomId);

    if (room.ownerId === userId) {
      throw new BadRequestException(
        'Owner cannot leave the room. Transfer ownership or delete it.',
      );
    }

    await this.membershipsRepository.delete({ roomId, userId });
    this.logger.log(`User ${userId} left room ${roomId}`);
  }

  /**
   * Get all members of a room.
   */
  async getRoomMembers(roomId: string): Promise<RoomMembership[]> {
    return this.membershipsRepository.find({
      where: { roomId },
      relations: { user: true },
      order: { joinedAt: 'ASC' },
    });
  }

  /**
   * Check if a user is a member of a room.
   */
  async isMember(roomId: string, userId: string): Promise<boolean> {
    const membership = await this.membershipsRepository.findOne({
      where: { roomId, userId },
    });
    return !!membership;
  }

  // ──────────────────────────────────────────────────────────
  // Invite Links
  // ──────────────────────────────────────────────────────────

  /**
   * Create an invite link for a room.
   */
  async createInviteLink(
    roomId: string,
    userId: string,
    dto: CreateInviteLinkDto,
  ): Promise<InviteLink> {
    await this.findRoomOrFail(roomId);
    await this.assertAdminOrOwner(roomId, userId);

    const code = this.generateInviteCode();

    const invite = this.inviteLinksRepository.create({
      roomId,
      code,
      createdBy: userId,
      maxUses: dto.maxUses || null,
      expiresAt: dto.expiresInHours
        ? new Date(Date.now() + dto.expiresInHours * 60 * 60 * 1000)
        : new Date(Date.now() + 24 * 60 * 60 * 1000), // Default 24h
    });

    return this.inviteLinksRepository.save(invite);
  }

  /**
   * Join a room via invite code.
   */
  async joinViaInvite(code: string, userId: string): Promise<RoomMembership> {
    const invite = await this.inviteLinksRepository.findOne({
      where: { code },
    });

    if (!invite) {
      throw new NotFoundException('Invalid invite link');
    }

    // Check expiry
    if (invite.expiresAt && invite.expiresAt < new Date()) {
      throw new BadRequestException('Invite link has expired');
    }

    // Check use count
    if (invite.maxUses && invite.useCount >= invite.maxUses) {
      throw new BadRequestException('Invite link has reached its maximum uses');
    }

    // Increment use count
    invite.useCount += 1;
    await this.inviteLinksRepository.save(invite);

    // Join the room
    return this.joinRoom(invite.roomId, userId);
  }

  // ──────────────────────────────────────────────────────────
  // Temporary Room Cleanup
  // ──────────────────────────────────────────────────────────

  /**
   * Delete expired temporary rooms.
   * Called by the scheduled cron job.
   */
  async cleanupExpiredRooms(): Promise<number> {
    const expired = await this.roomsRepository.find({
      where: {
        type: RoomType.TEMPORARY,
        expiresAt: LessThan(new Date()),
      },
    });

    if (expired.length > 0) {
      await this.roomsRepository.remove(expired);
      this.logger.log(`Cleaned up ${expired.length} expired temporary rooms`);
    }

    return expired.length;
  }

  // ──────────────────────────────────────────────────────────
  // Private Helpers
  // ──────────────────────────────────────────────────────────

  private async findRoomOrFail(roomId: string): Promise<Room> {
    const room = await this.roomsRepository.findOne({ where: { id: roomId } });
    if (!room) {
      throw new NotFoundException('Room not found');
    }
    return room;
  }

  private async assertAdminOrOwner(
    roomId: string,
    userId: string,
  ): Promise<void> {
    const membership = await this.membershipsRepository.findOne({
      where: { roomId, userId },
    });

    if (
      !membership ||
      (membership.role !== MemberRole.OWNER &&
        membership.role !== MemberRole.ADMIN)
    ) {
      throw new ForbiddenException(
        'You must be an admin or owner to perform this action',
      );
    }
  }

  /**
   * Generate a short, URL-safe invite code.
   */
  private generateInviteCode(): string {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
    let code = '';
    for (let i = 0; i < 8; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return code;
  }
}
