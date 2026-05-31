import {
  Controller,
  Get,
  Put,
  Patch,
  Param,
  Body,
  Query,
  UseGuards,
  Req,
  NotFoundException,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiQuery,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards';
import { UsersService } from './users.service';
import { UpdateProfileDto, UpdateMoodDto } from './dto';

@ApiTags('users')
@ApiBearerAuth('JWT')
@Controller('users')
@UseGuards(JwtAuthGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  // ──────────────────────────────────────────────────────────
  // Profile
  // ──────────────────────────────────────────────────────────

  /**
   * GET /users/me — Get current user profile.
   */
  @Get('me')
  @ApiOperation({ summary: 'Get current authenticated user profile' })
  @ApiResponse({ status: 200, description: 'Profile retrieved successfully.' })
  @ApiResponse({ status: 401, description: 'Unauthorized.' })
  async getMyProfile(@Req() req: any) {
    const user = await this.usersService.findById(req.user.id);
    if (!user) throw new NotFoundException('User not found');
    const { passwordHash, ...profile } = user;
    return profile;
  }

  /**
   * PUT /users/me — Update current user profile.
   */
  @Put('me')
  @ApiOperation({ summary: 'Update current user profile (displayName, avatar, bio)' })
  @ApiResponse({ status: 200, description: 'Profile updated successfully.' })
  @ApiResponse({ status: 401, description: 'Unauthorized.' })
  async updateMyProfile(@Req() req: any, @Body() dto: UpdateProfileDto) {
    const user = await this.usersService.updateProfile(req.user.id, dto);
    const { passwordHash, ...profile } = user;
    return profile;
  }

  /**
   * PATCH /users/me/mood — Update status mood.
   */
  @Patch('me/mood')
  @ApiOperation({ summary: 'Update current user status mood badge' })
  @ApiResponse({ status: 200, description: 'Mood updated successfully.' })
  @ApiResponse({ status: 401, description: 'Unauthorized.' })
  async updateMood(@Req() req: any, @Body() dto: UpdateMoodDto) {
    const user = await this.usersService.updateStatusMood(req.user.id, dto.mood);
    return { statusMood: user.statusMood };
  }

  // ──────────────────────────────────────────────────────────
  // Lookup
  // ──────────────────────────────────────────────────────────

  /**
   * GET /users/search — Search users by username.
   */
  @Get('search')
  @ApiOperation({ summary: 'Search users by username prefix (for pairing & invites)' })
  @ApiQuery({ name: 'q', description: 'Username prefix to search', example: 'alex' })
  @ApiQuery({ name: 'limit', required: false, schema: { default: 10 } })
  @ApiResponse({ status: 200, description: 'Matching users returned.' })
  @ApiResponse({ status: 401, description: 'Unauthorized.' })
  async searchUsers(
    @Query('q') query: string,
    @Query('limit') limit: string = '10',
  ) {
    return this.usersService.searchByUsername(
      query,
      Math.min(parseInt(limit, 10) || 10, 50),
    );
  }

  /**
   * GET /users/:id — Get a user's public profile.
   */
  @Get(':id')
  @ApiOperation({ summary: 'Get public profile of another user by ID' })
  @ApiResponse({ status: 200, description: 'User profile found.' })
  @ApiResponse({ status: 401, description: 'Unauthorized.' })
  @ApiResponse({ status: 404, description: 'User not found.' })
  async getUserById(@Param('id') id: string) {
    const user = await this.usersService.findById(id);
    if (!user) throw new NotFoundException('User not found');
    // Return only public fields
    return {
      id: user.id,
      username: user.username,
      displayName: user.displayName,
      avatarUrl: user.avatarUrl,
      statusMood: user.statusMood,
      bio: (user as any).bio || null,
    };
  }
}
