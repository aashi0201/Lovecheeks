import { Injectable, Logger, NotFoundException, BadRequestException, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { DailyPrompt, PromptCategory, PromptResponse } from './entities';
import { CouplesService } from '../couples/couples.service';

/**
 * Daily Prompts Service.
 *
 * Manages the daily relationship questions & compatibility games:
 *   - One prompt is assigned per couple per day
 *   - Both partners answer independently (mutual reveal)
 *   - Compatibility scores are calculated over time
 *   - Seeds default prompts on first boot
 *
 * This is the backend for Kulfi-style relationship games,
 * compatibility quizzes, and "How well do you know me?" features.
 */
@Injectable()
export class DailyPromptsService implements OnModuleInit {
  private readonly logger = new Logger(DailyPromptsService.name);

  constructor(
    @InjectRepository(DailyPrompt)
    private readonly promptRepo: Repository<DailyPrompt>,
    @InjectRepository(PromptResponse)
    private readonly responseRepo: Repository<PromptResponse>,
    private readonly couplesService: CouplesService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async onModuleInit() {
    await this.seedIfEmpty();
  }

  // ──────────────────────────────────────────────────────────
  // Get Today's Prompt
  // ──────────────────────────────────────────────────────────

  /**
   * Get (or assign) today's prompt for the couple.
   * Uses a deterministic hash so both partners see the same prompt.
   */
  async getTodayPrompt(userId: string): Promise<{
    prompt: DailyPrompt;
    myResponse: PromptResponse | null;
    partnerResponse: PromptResponse | null;
    bothAnswered: boolean;
  }> {
    const couple = await this.couplesService.getActiveCouple(userId);
    if (!couple) {
      throw new NotFoundException('You are not currently paired');
    }

    const round = this.getCurrentRound();
    const partnerId =
      couple.userOneId === userId ? couple.userTwoId : couple.userOneId;

    // Check if there's already a response for today (which means a prompt was assigned)
    let myResponse = await this.responseRepo.findOne({
      where: { coupleId: couple.id, responderId: userId, round },
      relations: { prompt: true },
    });

    let partnerResponse = await this.responseRepo.findOne({
      where: { coupleId: couple.id, responderId: partnerId, round },
      relations: { prompt: true },
    });

    // Determine the prompt for today
    let prompt: DailyPrompt;
    if (myResponse) {
      prompt = myResponse.prompt;
    } else if (partnerResponse) {
      prompt = partnerResponse.prompt;
    } else {
      // No one has answered yet — pick a deterministic daily prompt
      prompt = await this.getDeterministicPrompt(couple.id, round);
    }

    const bothAnswered = !!(myResponse && partnerResponse);

    return {
      prompt,
      myResponse: myResponse || null,
      // Only show partner's response if both answered
      partnerResponse: bothAnswered ? partnerResponse : null,
      bothAnswered,
    };
  }

  // ──────────────────────────────────────────────────────────
  // Answer a Prompt
  // ──────────────────────────────────────────────────────────

  /**
   * Submit an answer to today's prompt.
   */
  async answerPrompt(
    userId: string,
    data: { promptId: string; answer: string; selectedOption?: 'A' | 'B' },
  ): Promise<{
    response: PromptResponse;
    revealed: boolean;
    partnerResponse?: PromptResponse;
    compatible?: boolean;
  }> {
    const couple = await this.couplesService.getActiveCouple(userId);
    if (!couple) {
      throw new NotFoundException('You are not currently paired');
    }

    const round = this.getCurrentRound();
    const partnerId =
      couple.userOneId === userId ? couple.userTwoId : couple.userOneId;

    // Check if already answered
    const existing = await this.responseRepo.findOne({
      where: { coupleId: couple.id, responderId: userId, round },
    });
    if (existing) {
      throw new BadRequestException('You already answered today\'s prompt');
    }

    // Verify prompt exists
    const prompt = await this.promptRepo.findOne({
      where: { id: data.promptId },
    });
    if (!prompt) {
      throw new NotFoundException('Prompt not found');
    }

    // Save response
    const response = this.responseRepo.create({
      coupleId: couple.id,
      promptId: data.promptId,
      responderId: userId,
      answer: data.answer.trim(),
      selectedOption: data.selectedOption || null,
      round,
    });
    const savedResponse = await this.responseRepo.save(response);

    // Increment prompt use count
    await this.promptRepo.increment({ id: data.promptId }, 'useCount', 1);

    // Check if partner already answered
    const partnerResponse = await this.responseRepo.findOne({
      where: { coupleId: couple.id, responderId: partnerId, round },
    });

    if (partnerResponse) {
      // Both answered — reveal!
      const now = new Date();
      savedResponse.isRevealed = true;
      savedResponse.revealedAt = now;
      partnerResponse.isRevealed = true;
      partnerResponse.revealedAt = now;

      await this.responseRepo.save([savedResponse, partnerResponse]);

      // Record streak
      await this.couplesService.recordStreakActivity(userId);

      // Check compatibility for A/B prompts
      const compatible =
        prompt.optionA && prompt.optionB
          ? savedResponse.selectedOption === partnerResponse.selectedOption
          : undefined;

      this.eventEmitter.emit('prompt.answered', {
        coupleId: couple.id,
        round,
        compatible,
      });

      return {
        response: savedResponse,
        revealed: true,
        partnerResponse,
        compatible,
      };
    }

    return {
      response: savedResponse,
      revealed: false,
    };
  }

  // ──────────────────────────────────────────────────────────
  // Compatibility Score
  // ──────────────────────────────────────────────────────────

  /**
   * Calculate compatibility score based on matching answers.
   */
  async getCompatibilityScore(userId: string): Promise<{
    totalPrompts: number;
    matchingAnswers: number;
    compatibilityPercent: number;
  }> {
    const couple = await this.couplesService.getActiveCouple(userId);
    if (!couple) {
      throw new NotFoundException('You are not currently paired');
    }

    const partnerId =
      couple.userOneId === userId ? couple.userTwoId : couple.userOneId;

    // Get all revealed responses where both have a selectedOption
    const myResponses = await this.responseRepo.find({
      where: {
        coupleId: couple.id,
        responderId: userId,
        isRevealed: true,
      },
      order: { round: 'DESC' },
    });

    let totalPrompts = 0;
    let matchingAnswers = 0;

    for (const myResp of myResponses) {
      if (!myResp.selectedOption) continue;

      const partnerResp = await this.responseRepo.findOne({
        where: {
          coupleId: couple.id,
          responderId: partnerId,
          round: myResp.round,
          isRevealed: true,
        },
      });

      if (partnerResp?.selectedOption) {
        totalPrompts++;
        if (myResp.selectedOption === partnerResp.selectedOption) {
          matchingAnswers++;
        }
      }
    }

    const compatibilityPercent =
      totalPrompts > 0 ? Math.round((matchingAnswers / totalPrompts) * 100) : 0;

    return { totalPrompts, matchingAnswers, compatibilityPercent };
  }

  /**
   * Get prompt answer history.
   */
  async getPromptHistory(
    userId: string,
    page: number = 1,
    limit: number = 20,
  ): Promise<{
    responses: Array<{
      round: string;
      prompt: DailyPrompt;
      myAnswer: string;
      partnerAnswer: string;
      compatible?: boolean;
    }>;
    total: number;
  }> {
    const couple = await this.couplesService.getActiveCouple(userId);
    if (!couple) {
      throw new NotFoundException('You are not currently paired');
    }

    const partnerId =
      couple.userOneId === userId ? couple.userTwoId : couple.userOneId;

    const [myResponses, total] = await this.responseRepo.findAndCount({
      where: {
        coupleId: couple.id,
        responderId: userId,
        isRevealed: true,
      },
      relations: { prompt: true },
      order: { round: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    const responses = await Promise.all(
      myResponses.map(async (myResp) => {
        const partnerResp = await this.responseRepo.findOne({
          where: {
            coupleId: couple.id,
            responderId: partnerId,
            round: myResp.round,
            isRevealed: true,
          },
        });

        return {
          round: myResp.round,
          prompt: myResp.prompt,
          myAnswer: myResp.answer,
          partnerAnswer: partnerResp?.answer || '',
          compatible:
            myResp.selectedOption && partnerResp?.selectedOption
              ? myResp.selectedOption === partnerResp.selectedOption
              : undefined,
        };
      }),
    );

    return { responses, total };
  }

  // ──────────────────────────────────────────────────────────
  // Private Helpers
  // ──────────────────────────────────────────────────────────

  /**
   * Deterministic daily prompt selection using couple ID + date hash.
   */
  private async getDeterministicPrompt(
    coupleId: string,
    round: string,
  ): Promise<DailyPrompt> {
    const prompts = await this.promptRepo.find({
      where: { isActive: true },
      order: { id: 'ASC' },
    });

    if (prompts.length === 0) {
      throw new NotFoundException('No prompts available');
    }

    // Simple deterministic hash: combine coupleId + round
    const hashInput = `${coupleId}:${round}`;
    let hash = 0;
    for (let i = 0; i < hashInput.length; i++) {
      hash = (hash << 5) - hash + hashInput.charCodeAt(i);
      hash |= 0;
    }

    const index = Math.abs(hash) % prompts.length;
    return prompts[index];
  }

  private getCurrentRound(): string {
    return new Date().toISOString().split('T')[0];
  }

  /**
   * Seed default prompts on first boot.
   */
  private async seedIfEmpty(): Promise<void> {
    const count = await this.promptRepo.count();
    if (count > 0) return;

    this.logger.log('Seeding daily prompts...');

    const seeds: Array<{
      text: string;
      category: PromptCategory;
      optionA?: string;
      optionB?: string;
    }> = [
      // Questions
      { text: "What's your favorite memory of us?", category: PromptCategory.QUESTION },
      { text: "What's one thing I do that always makes you smile?", category: PromptCategory.QUESTION },
      { text: "What did you first notice about me?", category: PromptCategory.QUESTION },
      { text: "What's something you've never told me?", category: PromptCategory.QUESTION },
      { text: "What's your dream date with me?", category: PromptCategory.QUESTION },
      { text: "What song reminds you of us?", category: PromptCategory.QUESTION },
      { text: "What's the funniest thing that happened to us?", category: PromptCategory.QUESTION },
      { text: "If we could travel anywhere tomorrow, where?", category: PromptCategory.QUESTION },
      { text: "What's something new you'd like us to try together?", category: PromptCategory.QUESTION },
      { text: "What's one thing you appreciate about me that I might not know?", category: PromptCategory.QUESTION },

      // Would You Rather
      { text: "Would you rather...", category: PromptCategory.WOULD_YOU_RATHER, optionA: "Cook dinner together every night", optionB: "Go out to eat every night" },
      { text: "Would you rather...", category: PromptCategory.WOULD_YOU_RATHER, optionA: "Live in a big city together", optionB: "Live in a small town together" },
      { text: "Would you rather...", category: PromptCategory.WOULD_YOU_RATHER, optionA: "Have a movie marathon", optionB: "Have a game night" },
      { text: "Would you rather...", category: PromptCategory.WOULD_YOU_RATHER, optionA: "Take a road trip", optionB: "Fly to a destination" },
      { text: "Would you rather...", category: PromptCategory.WOULD_YOU_RATHER, optionA: "Get matching tattoos", optionB: "Get matching piercings" },
      { text: "Would you rather...", category: PromptCategory.WOULD_YOU_RATHER, optionA: "Morning coffee dates", optionB: "Late-night ice cream runs" },

      // This or That
      { text: "Pick one:", category: PromptCategory.THIS_OR_THAT, optionA: "Beach vacation 🏖️", optionB: "Mountain cabin 🏔️" },
      { text: "Pick one:", category: PromptCategory.THIS_OR_THAT, optionA: "Sunrise together 🌅", optionB: "Sunset together 🌇" },
      { text: "Pick one:", category: PromptCategory.THIS_OR_THAT, optionA: "Texting all day 💬", optionB: "One long phone call 📞" },
      { text: "Pick one:", category: PromptCategory.THIS_OR_THAT, optionA: "Surprise dates 🎁", optionB: "Planned dates 📅" },
      { text: "Pick one:", category: PromptCategory.THIS_OR_THAT, optionA: "Cooking together 👨‍🍳", optionB: "Ordering takeout 🍕" },
      { text: "Pick one:", category: PromptCategory.THIS_OR_THAT, optionA: "Rainy day indoors 🌧️", optionB: "Sunny day outdoors ☀️" },

      // Challenges
      { text: "Send your partner their favorite emoji right now!", category: PromptCategory.CHALLENGE },
      { text: "Share a photo of something that reminded you of them today", category: PromptCategory.CHALLENGE },
      { text: "Write 3 things you love about your partner", category: PromptCategory.CHALLENGE },
      { text: "Share the last photo you took of/with your partner", category: PromptCategory.CHALLENGE },
      { text: "Describe your partner in exactly 3 words", category: PromptCategory.CHALLENGE },
      { text: "Send a song you want to listen to together", category: PromptCategory.CHALLENGE },

      // Quiz (how well do you know me)
      { text: "What's my favorite food?", category: PromptCategory.QUIZ },
      { text: "What's my biggest fear?", category: PromptCategory.QUIZ },
      { text: "What's my comfort movie?", category: PromptCategory.QUIZ },
      { text: "What was my childhood dream job?", category: PromptCategory.QUIZ },
      { text: "What's my order at our favorite restaurant?", category: PromptCategory.QUIZ },
      { text: "What's my guilty pleasure?", category: PromptCategory.QUIZ },
    ];

    const entities = seeds.map((s) => this.promptRepo.create(s));
    await this.promptRepo.save(entities);
    this.logger.log(`Seeded ${entities.length} daily prompts`);
  }
}
