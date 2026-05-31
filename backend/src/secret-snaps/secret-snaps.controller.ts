import {
  Controller,
  Get,
  Post,
  Body,
  Query,
  UseGuards,
  Req,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiQuery,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards';
import { SecretSnapsService } from './secret-snaps.service';

@ApiTags('secret-snaps')
@ApiBearerAuth('JWT')
@Controller('secret-snaps')
@UseGuards(JwtAuthGuard)
export class SecretSnapsController {
  constructor(private readonly snapsService: SecretSnapsService) {}

  /**
   * POST /secret-snaps — Upload a secret snap for today.
   * Rate limited: 5 per hour (prevent spam uploads).
   */
  @Post()
  @Throttle({ default: { ttl: 3600000, limit: 5 } })
  @ApiOperation({ summary: 'Upload a secret snap (revealed when partner also uploads)' })
  @ApiResponse({ status: 201, description: 'Snap uploaded. Waiting for partner or revealed!' })
  @ApiResponse({ status: 400, description: 'Already uploaded for today.' })
  @ApiResponse({ status: 401, description: 'Unauthorized.' })
  @ApiResponse({ status: 404, description: 'Not currently paired.' })
  async uploadSnap(
    @Req() req: any,
    @Body() body: { imageUrl: string; caption?: string },
  ) {
    return this.snapsService.uploadSnap(req.user.id, body);
  }

  /**
   * GET /secret-snaps/today — Get today's snap status.
   */
  @Get('today')
  @ApiOperation({ summary: 'Get today\'s secret snap status (uploaded? revealed? waiting?)' })
  @ApiResponse({ status: 200, description: 'Today\'s snap status.' })
  @ApiResponse({ status: 401, description: 'Unauthorized.' })
  @ApiResponse({ status: 404, description: 'Not currently paired.' })
  async getTodayStatus(@Req() req: any) {
    return this.snapsService.getTodayStatus(req.user.id);
  }

  /**
   * GET /secret-snaps/history — Get revealed snap history (photo timeline).
   */
  @Get('history')
  @ApiOperation({ summary: 'Get history of revealed secret snap rounds' })
  @ApiQuery({ name: 'page', required: false, schema: { default: 1 } })
  @ApiQuery({ name: 'limit', required: false, schema: { default: 20 } })
  @ApiResponse({ status: 200, description: 'Snap history timeline.' })
  @ApiResponse({ status: 401, description: 'Unauthorized.' })
  @ApiResponse({ status: 404, description: 'Not currently paired.' })
  async getHistory(
    @Req() req: any,
    @Query('page') page: string = '1',
    @Query('limit') limit: string = '20',
  ) {
    return this.snapsService.getSnapHistory(
      req.user.id,
      parseInt(page, 10),
      parseInt(limit, 10),
    );
  }
}
