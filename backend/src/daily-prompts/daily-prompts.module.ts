import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DailyPrompt, PromptResponse } from './entities';
import { DailyPromptsService } from './daily-prompts.service';
import { DailyPromptsController } from './daily-prompts.controller';
import { CouplesModule } from '../couples';

@Module({
  imports: [
    TypeOrmModule.forFeature([DailyPrompt, PromptResponse]),
    CouplesModule,
  ],
  controllers: [DailyPromptsController],
  providers: [DailyPromptsService],
  exports: [DailyPromptsService],
})
export class DailyPromptsModule {}
