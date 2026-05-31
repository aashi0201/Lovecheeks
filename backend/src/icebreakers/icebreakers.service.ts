import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Icebreaker, IcebreakerCategory } from './entities';

/**
 * Icebreaker Service.
 *
 * Provides random prompts to break the silence in quiet rooms.
 * Seeds initial prompts on first boot if the table is empty.
 *
 * The gateway/cron checks room activity and triggers icebreakers
 * when a room has been quiet for a configurable threshold.
 */
@Injectable()
export class IcebreakersService implements OnModuleInit {
  private readonly logger = new Logger(IcebreakersService.name);

  constructor(
    @InjectRepository(Icebreaker)
    private readonly icebreakerRepo: Repository<Icebreaker>,
  ) {}

  async onModuleInit() {
    await this.seedIfEmpty();
  }

  /**
   * Get a random icebreaker prompt, optionally filtered by category.
   */
  async getRandomPrompt(category?: IcebreakerCategory): Promise<Icebreaker | null> {
    const queryBuilder = this.icebreakerRepo
      .createQueryBuilder('icebreaker')
      .where('icebreaker.isActive = :active', { active: true });

    if (category) {
      queryBuilder.andWhere('icebreaker.category = :category', { category });
    }

    // Random selection using PostgreSQL's RANDOM()
    queryBuilder.orderBy('RANDOM()').limit(1);

    const prompt = await queryBuilder.getOne();

    if (prompt) {
      // Increment use count
      await this.icebreakerRepo.increment({ id: prompt.id }, 'useCount', 1);
    }

    return prompt;
  }

  /**
   * Get multiple random prompts (for client-side selection).
   */
  async getRandomPrompts(
    count: number = 3,
    category?: IcebreakerCategory,
  ): Promise<Icebreaker[]> {
    const queryBuilder = this.icebreakerRepo
      .createQueryBuilder('icebreaker')
      .where('icebreaker.isActive = :active', { active: true });

    if (category) {
      queryBuilder.andWhere('icebreaker.category = :category', { category });
    }

    return queryBuilder.orderBy('RANDOM()').limit(count).getMany();
  }

  /**
   * Add a custom icebreaker prompt.
   */
  async addPrompt(
    prompt: string,
    category: IcebreakerCategory = IcebreakerCategory.GENERAL,
  ): Promise<Icebreaker> {
    const icebreaker = this.icebreakerRepo.create({ prompt, category });
    return this.icebreakerRepo.save(icebreaker);
  }

  /**
   * Deactivate a prompt (soft delete).
   */
  async deactivatePrompt(id: string): Promise<void> {
    await this.icebreakerRepo.update(id, { isActive: false });
  }

  /**
   * Get all prompts (admin).
   */
  async getAllPrompts(): Promise<Icebreaker[]> {
    return this.icebreakerRepo.find({ order: { category: 'ASC', useCount: 'DESC' } });
  }

  /**
   * Seed default prompts on first boot.
   */
  private async seedIfEmpty(): Promise<void> {
    const count = await this.icebreakerRepo.count();
    if (count > 0) return;

    this.logger.log('Seeding icebreaker prompts...');

    const seeds: { prompt: string; category: IcebreakerCategory }[] = [
      // General
      { prompt: "What's something you're excited about right now?", category: IcebreakerCategory.GENERAL },
      { prompt: "If you could master any skill overnight, what would it be?", category: IcebreakerCategory.GENERAL },
      { prompt: "What's the best thing that happened to you this week?", category: IcebreakerCategory.GENERAL },
      { prompt: "If you could have dinner with anyone (alive or dead), who?", category: IcebreakerCategory.GENERAL },
      { prompt: "What's a hill you're willing to die on?", category: IcebreakerCategory.GENERAL },
      { prompt: "What's a random fact you know that most people don't?", category: IcebreakerCategory.GENERAL },

      // Fun
      { prompt: "What's the weirdest food combo you secretly love?", category: IcebreakerCategory.FUN },
      { prompt: "If you were a video game character, what would your power be?", category: IcebreakerCategory.FUN },
      { prompt: "What's your most unpopular opinion?", category: IcebreakerCategory.FUN },
      { prompt: "If you had to eat one cuisine for the rest of your life?", category: IcebreakerCategory.FUN },
      { prompt: "What's the last thing you laughed really hard at?", category: IcebreakerCategory.FUN },
      { prompt: "If your life had a theme song, what would it be?", category: IcebreakerCategory.FUN },

      // Deep
      { prompt: "What's something you changed your mind about recently?", category: IcebreakerCategory.DEEP },
      { prompt: "What would you do if you knew you couldn't fail?", category: IcebreakerCategory.DEEP },
      { prompt: "What's a lesson you learned the hard way?", category: IcebreakerCategory.DEEP },
      { prompt: "What's something you wish you could tell your younger self?", category: IcebreakerCategory.DEEP },

      // Gaming
      { prompt: "What game are you playing right now?", category: IcebreakerCategory.GAMING },
      { prompt: "What's your all-time favorite game and why?", category: IcebreakerCategory.GAMING },
      { prompt: "Worst gaming rage moment?", category: IcebreakerCategory.GAMING },
      { prompt: "What's a game you think is overhyped?", category: IcebreakerCategory.GAMING },

      // Music
      { prompt: "What song is stuck in your head right now?", category: IcebreakerCategory.MUSIC },
      { prompt: "What's the first concert you ever went to?", category: IcebreakerCategory.MUSIC },
      { prompt: "Share a song that always puts you in a good mood!", category: IcebreakerCategory.MUSIC },
      { prompt: "What genre of music can you NOT stand?", category: IcebreakerCategory.MUSIC },

      // Tech
      { prompt: "What's a piece of tech you can't live without?", category: IcebreakerCategory.TECH },
      { prompt: "What programming language do you wish didn't exist?", category: IcebreakerCategory.TECH },
      { prompt: "What tech trend are you most excited about?", category: IcebreakerCategory.TECH },
      { prompt: "Tabs or spaces? (Choose wisely 😄)", category: IcebreakerCategory.TECH },

      // Study
      { prompt: "What are you studying or learning right now?", category: IcebreakerCategory.STUDY },
      { prompt: "What's your go-to study method?", category: IcebreakerCategory.STUDY },
      { prompt: "What subject do you wish school taught better?", category: IcebreakerCategory.STUDY },

      // Creative
      { prompt: "What's something creative you've made recently?", category: IcebreakerCategory.CREATIVE },
      { prompt: "If you could create any app, what would it do?", category: IcebreakerCategory.CREATIVE },
      { prompt: "What's the most creative use of technology you've seen?", category: IcebreakerCategory.CREATIVE },
    ];

    const entities = seeds.map((s) =>
      this.icebreakerRepo.create(s),
    );

    await this.icebreakerRepo.save(entities);
    this.logger.log(`Seeded ${entities.length} icebreaker prompts`);
  }
}
