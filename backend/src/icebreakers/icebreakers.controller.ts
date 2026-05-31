import { Controller, Get, Post, Delete, Body, Param, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards';
import { IcebreakersService } from './icebreakers.service';
import { IcebreakerCategory } from './entities';

@Controller('icebreakers')
@UseGuards(JwtAuthGuard)
export class IcebreakersController {
  constructor(private readonly icebreakersService: IcebreakersService) {}

  /**
   * Get random icebreaker prompts.
   */
  @Get('random')
  async getRandomPrompts(
    @Query('count') count?: number,
    @Query('category') category?: IcebreakerCategory,
  ) {
    return this.icebreakersService.getRandomPrompts(count || 3, category);
  }

  /**
   * Add a new icebreaker prompt (could be admin-only in future).
   */
  @Post()
  async addPrompt(
    @Body() body: { prompt: string; category?: IcebreakerCategory },
  ) {
    return this.icebreakersService.addPrompt(body.prompt, body.category);
  }

  /**
   * Get all prompts (for admin dashboard).
   */
  @Get()
  async getAllPrompts() {
    return this.icebreakersService.getAllPrompts();
  }

  /**
   * Deactivate a prompt.
   */
  @Delete(':id')
  async deactivatePrompt(@Param('id') id: string) {
    await this.icebreakersService.deactivatePrompt(id);
    return { deactivated: true };
  }
}
