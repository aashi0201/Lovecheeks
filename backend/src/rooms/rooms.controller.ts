import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  Req,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiQuery,
} from '@nestjs/swagger';
import { RoomsService } from './rooms.service';
import { CreateRoomDto, UpdateRoomDto, CreateInviteLinkDto } from './dto';
import { JwtAuthGuard } from '../auth/guards';

@ApiTags('rooms')
@ApiBearerAuth('JWT')
@Controller('rooms')
@UseGuards(JwtAuthGuard)
export class RoomsController {
  constructor(private readonly roomsService: RoomsService) {}

  // ──────────────────────────────────────────────────────────
  // Room CRUD
  // ──────────────────────────────────────────────────────────

  /**
   * POST /rooms — Create a new room
   */
  @Post()
  @ApiOperation({ summary: 'Create a new chat room' })
  @ApiResponse({ status: 201, description: 'Room successfully created.' })
  @ApiResponse({ status: 400, description: 'Invalid input DTO data.' })
  @ApiResponse({ status: 401, description: 'Unauthorized.' })
  async createRoom(@Req() req: any, @Body() dto: CreateRoomDto) {
    return this.roomsService.createRoom(req.user.id, dto);
  }

  /**
   * GET /rooms — List rooms the current user is a member of
   */
  @Get()
  @ApiOperation({ summary: 'Get all rooms that the current user has joined' })
  @ApiResponse({ status: 200, description: 'List of rooms returned.' })
  @ApiResponse({ status: 401, description: 'Unauthorized.' })
  async getMyRooms(@Req() req: any) {
    return this.roomsService.getUserRooms(req.user.id);
  }

  /**
   * GET /rooms/explore — List public rooms (for discovery)
   */
  @Get('explore')
  @ApiOperation({ summary: 'Discover public rooms' })
  @ApiQuery({ name: 'page', required: false, schema: { default: 1 } })
  @ApiQuery({ name: 'limit', required: false, schema: { default: 20 } })
  @ApiResponse({ status: 200, description: 'List of discoverable public rooms.' })
  @ApiResponse({ status: 401, description: 'Unauthorized.' })
  async getPublicRooms(
    @Query('page') page: string = '1',
    @Query('limit') limit: string = '20',
  ) {
    return this.roomsService.getPublicRooms(
      parseInt(page, 10),
      parseInt(limit, 10),
    );
  }

  /**
   * GET /rooms/:id — Get a specific room
   */
  @Get(':id')
  @ApiOperation({ summary: 'Get details of a specific room by ID' })
  @ApiResponse({ status: 200, description: 'Room found and details returned.' })
  @ApiResponse({ status: 401, description: 'Unauthorized.' })
  @ApiResponse({ status: 404, description: 'Room not found.' })
  async getRoom(@Param('id') id: string) {
    return this.roomsService.getRoomById(id);
  }

  /**
   * PUT /rooms/:id — Update room settings
   */
  @Put(':id')
  @ApiOperation({ summary: 'Update room settings' })
  @ApiResponse({ status: 200, description: 'Room settings updated successfully.' })
  @ApiResponse({ status: 401, description: 'Unauthorized.' })
  @ApiResponse({ status: 403, description: 'Only the room owner/admin can modify.' })
  @ApiResponse({ status: 404, description: 'Room not found.' })
  async updateRoom(
    @Param('id') id: string,
    @Req() req: any,
    @Body() dto: UpdateRoomDto,
  ) {
    return this.roomsService.updateRoom(id, req.user.id, dto);
  }

  /**
   * DELETE /rooms/:id — Delete a room
   */
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a room' })
  @ApiResponse({ status: 204, description: 'Room deleted successfully.' })
  @ApiResponse({ status: 401, description: 'Unauthorized.' })
  @ApiResponse({ status: 403, description: 'Only the room owner can delete.' })
  @ApiResponse({ status: 404, description: 'Room not found.' })
  async deleteRoom(@Param('id') id: string, @Req() req: any) {
    await this.roomsService.deleteRoom(id, req.user.id);
  }

  // ──────────────────────────────────────────────────────────
  // Members
  // ──────────────────────────────────────────────────────────

  /**
   * GET /rooms/:id/members — Get all room members
   */
  @Get(':id/members')
  @ApiOperation({ summary: 'Get members list for a specific room' })
  @ApiResponse({ status: 200, description: 'List of members returned.' })
  @ApiResponse({ status: 401, description: 'Unauthorized.' })
  @ApiResponse({ status: 404, description: 'Room not found.' })
  async getMembers(@Param('id') id: string) {
    return this.roomsService.getRoomMembers(id);
  }

  /**
   * POST /rooms/:id/leave — Leave a room
   */
  @Post(':id/leave')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Leave a room' })
  @ApiResponse({ status: 200, description: 'Successfully left the room.' })
  @ApiResponse({ status: 401, description: 'Unauthorized.' })
  @ApiResponse({ status: 404, description: 'Room not found.' })
  async leaveRoom(@Param('id') id: string, @Req() req: any) {
    await this.roomsService.leaveRoom(id, req.user.id);
    return { message: 'Left room successfully' };
  }

  // ──────────────────────────────────────────────────────────
  // Invite Links
  // ──────────────────────────────────────────────────────────

  /**
   * POST /rooms/:id/invites — Create an invite link
   */
  @Post(':id/invites')
  @ApiOperation({ summary: 'Generate a new invite link for the room' })
  @ApiResponse({ status: 201, description: 'Invite link created.' })
  @ApiResponse({ status: 401, description: 'Unauthorized.' })
  @ApiResponse({ status: 403, description: 'Only admins or the owner can create invite links.' })
  async createInviteLink(
    @Param('id') id: string,
    @Req() req: any,
    @Body() dto: CreateInviteLinkDto,
  ) {
    return this.roomsService.createInviteLink(id, req.user.id, dto);
  }

  /**
   * POST /rooms/join/:code — Join a room via invite code
   * Rate limited to prevent invite abuse.
   */
  @Post('join/:code')
  @Throttle({ default: { ttl: 3600000, limit: 20 } }) // 20 joins per hour
  @ApiOperation({ summary: 'Join a room using an invite code' })
  @ApiResponse({ status: 200, description: 'Successfully joined the room.' })
  @ApiResponse({ status: 400, description: 'Invite code is invalid, expired, or fully used.' })
  @ApiResponse({ status: 401, description: 'Unauthorized.' })
  async joinViaInvite(@Param('code') code: string, @Req() req: any) {
    return this.roomsService.joinViaInvite(code, req.user.id);
  }
}
