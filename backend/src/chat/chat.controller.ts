import {
  Controller,
  Get,
  Param,
  Query,
  UseGuards,
  Req,
  ForbiddenException,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiQuery,
} from '@nestjs/swagger';
import { ChatService } from './chat.service';
import { JwtAuthGuard } from '../auth/guards';
import { RoomsService } from '../rooms/rooms.service';

@ApiTags('chat')
@ApiBearerAuth('JWT')
@Controller('chat')
@UseGuards(JwtAuthGuard)
export class ChatController {
  constructor(
    private readonly chatService: ChatService,
    private readonly roomsService: RoomsService,
  ) {}

  /**
   * GET /chat/:roomId/messages — Get paginated messages for a room.
   * Uses cursor-based pagination for efficient loading.
   */
  @Get(':roomId/messages')
  @ApiOperation({ summary: 'Retrieve chat message history for a room' })
  @ApiQuery({
    name: 'cursor',
    required: false,
    description: 'ISO-8601 timestamp string representing the cursor for pagination',
    example: '2026-05-30T16:00:00.000Z',
  })
  @ApiQuery({
    name: 'limit',
    required: false,
    description: 'Max number of messages to fetch (max: 100)',
    schema: { default: 50 },
  })
  @ApiResponse({ status: 200, description: 'Paginated message list and nextCursor details.' })
  @ApiResponse({ status: 401, description: 'Unauthorized.' })
  @ApiResponse({ status: 403, description: 'Access denied: User is not a member of this room.' })
  async getMessages(
    @Param('roomId') roomId: string,
    @Query('cursor') cursor: string,
    @Query('limit') limit: string = '50',
    @Req() req: any,
  ) {
    // Verify the user is a member of the room
    const isMember = await this.roomsService.isMember(roomId, req.user.id);
    if (!isMember) {
      throw new ForbiddenException('You are not a member of this room');
    }

    return this.chatService.getMessages(
      roomId,
      cursor || undefined,
      Math.min(parseInt(limit, 10) || 50, 100), // Cap at 100
    );
  }
}
