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
import { DailyPromptsService } from './daily-prompts.service';

@ApiTags('daily-prompts')
@ApiBearerAuth('JWT')
@Controller('daily-prompts')
@UseGuards(JwtAuthGuard)
export class DailyPromptsController {
  constructor(private readonly promptsService: DailyPromptsService) {}

  /**
   * GET /daily-prompts/today — Get today's prompt and response status.
   */
  @Get('today')
  @ApiOperation({ summary: 'Get today\'s daily prompt for the couple' })
  @ApiResponse({ status: 200, description: 'Today\'s prompt and response status.' })
  @ApiResponse({ status: 401, description: 'Unauthorized.' })
  @ApiResponse({ status: 404, description: 'Not currently paired.' })
  async getTodayPrompt(@Req() req: any) {
    return this.promptsService.getTodayPrompt(req.user.id);
  }

  /**
   * POST /daily-prompts/answer — Answer today's prompt.
   */
  @Post('answer')
  @Throttle({ default: { ttl: 60000, limit: 5 } })
  @ApiOperation({ summary: 'Submit your answer to today\'s prompt' })
  @ApiResponse({ status: 201, description: 'Answer submitted. Revealed if partner also answered.' })
  @ApiResponse({ status: 400, description: 'Already answered today.' })
  @ApiResponse({ status: 401, description: 'Unauthorized.' })
  @ApiResponse({ status: 404, description: 'Not currently paired or prompt not found.' })
  async answerPrompt(
    @Req() req: any,
    @Body() body: { promptId: string; answer: string; selectedOption?: 'A' | 'B' },
  ) {
    return this.promptsService.answerPrompt(req.user.id, body);
  }

  /**
   * GET /daily-prompts/compatibility — Get couple compatibility score.
   */
  @Get('compatibility')
  @ApiOperation({ summary: 'Get couple compatibility score based on matching answers' })
  @ApiResponse({ status: 200, description: 'Compatibility score calculated.' })
  @ApiResponse({ status: 401, description: 'Unauthorized.' })
  @ApiResponse({ status: 404, description: 'Not currently paired.' })
  async getCompatibility(@Req() req: any) {
    return this.promptsService.getCompatibilityScore(req.user.id);
  }

  /**
   * GET /daily-prompts/history — Get prompt answer history.
   */
  @Get('history')
  @ApiOperation({ summary: 'Get history of answered daily prompts' })
  @ApiQuery({ name: 'page', required: false, schema: { default: 1 } })
  @ApiQuery({ name: 'limit', required: false, schema: { default: 20 } })
  @ApiResponse({ status: 200, description: 'Prompt answer history.' })
  @ApiResponse({ status: 401, description: 'Unauthorized.' })
  @ApiResponse({ status: 404, description: 'Not currently paired.' })
  async getHistory(
    @Req() req: any,
    @Query('page') page: string = '1',
    @Query('limit') limit: string = '20',
  ) {
    return this.promptsService.getPromptHistory(
      req.user.id,
      parseInt(page, 10),
      parseInt(limit, 10),
    );
  }
}
