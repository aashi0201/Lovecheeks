import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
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
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards';
import { CouplesService } from './couples.service';
import { EnterPairingCodeDto, UpdateCoupleDto } from './dto';

@ApiTags('couples')
@ApiBearerAuth('JWT')
@Controller('couples')
@UseGuards(JwtAuthGuard)
export class CouplesController {
  constructor(private readonly couplesService: CouplesService) {}

  // ──────────────────────────────────────────────────────────
  // Pairing Flow
  // ──────────────────────────────────────────────────────────

  /**
   * POST /couples/pair/generate — Generate a pairing code.
   * Rate limited: 5 per minute to prevent code spam.
   */
  @Post('pair/generate')
  @Throttle({ default: { ttl: 60000, limit: 5 } })
  @ApiOperation({ summary: 'Generate a 6-digit pairing code for your partner to enter' })
  @ApiResponse({ status: 201, description: 'Pairing code generated (valid for 5 minutes).' })
  @ApiResponse({ status: 401, description: 'Unauthorized.' })
  @ApiResponse({ status: 409, description: 'Already paired with someone.' })
  async generatePairingCode(@Req() req: any) {
    return this.couplesService.generatePairingCode(req.user.id);
  }

  /**
   * POST /couples/pair/enter — Enter your partner's pairing code.
   * Rate limited: 10 per minute to prevent brute-force.
   */
  @Post('pair/enter')
  @Throttle({ default: { ttl: 60000, limit: 10 } })
  @ApiOperation({ summary: 'Enter your partner\'s pairing code to create a couple' })
  @ApiResponse({ status: 201, description: 'Successfully paired! 🎉' })
  @ApiResponse({ status: 400, description: 'Invalid or expired pairing code.' })
  @ApiResponse({ status: 401, description: 'Unauthorized.' })
  @ApiResponse({ status: 409, description: 'Already paired.' })
  async enterPairingCode(@Req() req: any, @Body() dto: EnterPairingCodeDto) {
    return this.couplesService.enterPairingCode(req.user.id, dto.code);
  }

  // ──────────────────────────────────────────────────────────
  // Couple Management
  // ──────────────────────────────────────────────────────────

  /**
   * GET /couples/me — Get current couple info.
   */
  @Get('me')
  @ApiOperation({ summary: 'Get your current couple relationship details' })
  @ApiResponse({ status: 200, description: 'Couple details retrieved.' })
  @ApiResponse({ status: 401, description: 'Unauthorized.' })
  @ApiResponse({ status: 404, description: 'Not currently paired.' })
  async getMyCouple(@Req() req: any) {
    const couple = await this.couplesService.getActiveCouple(req.user.id);
    if (!couple) {
      return { paired: false, couple: null };
    }

    // Sanitize partner data (remove passwords)
    const isUserOne = couple.userOneId === req.user.id;
    const partner = isUserOne ? couple.userTwo : couple.userOne;
    const { passwordHash, ...safePartner } = partner as any;

    return {
      paired: true,
      couple: {
        id: couple.id,
        partnerId: partner.id,
        partner: safePartner,
        nicknameForPartner: isUserOne
          ? couple.nicknameForUserTwo
          : couple.nicknameForUserOne,
        partnerNicknameForYou: isUserOne
          ? couple.nicknameForUserOne
          : couple.nicknameForUserTwo,
        anniversaryDate: couple.anniversaryDate,
        theme: couple.theme,
        streakDays: couple.streakDays,
        pairedAt: couple.pairedAt,
      },
    };
  }

  /**
   * GET /couples/stats — Get relationship stats.
   */
  @Get('stats')
  @ApiOperation({ summary: 'Get relationship stats (days together, streak, milestones)' })
  @ApiResponse({ status: 200, description: 'Stats retrieved.' })
  @ApiResponse({ status: 401, description: 'Unauthorized.' })
  @ApiResponse({ status: 404, description: 'Not currently paired.' })
  async getCoupleStats(@Req() req: any) {
    return this.couplesService.getCoupleStats(req.user.id);
  }

  /**
   * PUT /couples/me — Update couple settings.
   */
  @Put('me')
  @ApiOperation({ summary: 'Update couple settings (nickname, anniversary, theme)' })
  @ApiResponse({ status: 200, description: 'Couple settings updated.' })
  @ApiResponse({ status: 401, description: 'Unauthorized.' })
  @ApiResponse({ status: 404, description: 'Not currently paired.' })
  async updateCouple(@Req() req: any, @Body() dto: UpdateCoupleDto) {
    return this.couplesService.updateCouple(req.user.id, dto);
  }

  /**
   * POST /couples/streak — Record daily streak activity.
   */
  @Post('streak')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Record daily streak activity (chat, snap, quiz, etc.)' })
  @ApiResponse({ status: 200, description: 'Streak recorded.' })
  @ApiResponse({ status: 401, description: 'Unauthorized.' })
  @ApiResponse({ status: 404, description: 'Not currently paired.' })
  async recordStreak(@Req() req: any) {
    return this.couplesService.recordStreakActivity(req.user.id);
  }

  /**
   * DELETE /couples/me — Unpair / end the relationship.
   */
  @Delete('me')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Unpair from your current partner' })
  @ApiResponse({ status: 200, description: 'Successfully unpaired.' })
  @ApiResponse({ status: 401, description: 'Unauthorized.' })
  @ApiResponse({ status: 404, description: 'Not currently paired.' })
  async unpair(@Req() req: any) {
    await this.couplesService.unpair(req.user.id);
    return { message: 'Successfully unpaired', paired: false };
  }
}
