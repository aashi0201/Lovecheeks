import { Injectable, ConflictException, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, ILike } from 'typeorm';
import { User, StatusMood } from './entities/user.entity';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
  ) {}

  /**
   * Create a new user. Throws ConflictException if email or username already exists.
   */
  async create(data: {
    email: string;
    username: string;
    passwordHash: string;
    displayName?: string;
  }): Promise<User> {
    // Check for existing email
    const existingEmail = await this.usersRepository.findOne({
      where: { email: data.email },
    });
    if (existingEmail) {
      throw new ConflictException('Email already registered');
    }

    // Check for existing username
    const existingUsername = await this.usersRepository.findOne({
      where: { username: data.username },
    });
    if (existingUsername) {
      throw new ConflictException('Username already taken');
    }

    const user = this.usersRepository.create(data);
    return this.usersRepository.save(user);
  }

  /**
   * Find user by ID.
   */
  async findById(id: string): Promise<User | null> {
    return this.usersRepository.findOne({ where: { id } });
  }

  /**
   * Find user by email (used in auth).
   */
  async findByEmail(email: string): Promise<User | null> {
    return this.usersRepository.findOne({ where: { email } });
  }

  /**
   * Find user by username.
   */
  async findByUsername(username: string): Promise<User | null> {
    return this.usersRepository.findOne({ where: { username } });
  }

  /**
   * Update user's status mood.
   */
  async updateStatusMood(userId: string, mood: StatusMood): Promise<User> {
    const user = await this.findById(userId);
    if (!user) {
      throw new NotFoundException('User not found');
    }
    user.statusMood = mood;
    return this.usersRepository.save(user);
  }

  /**
   * Update user profile fields.
   */
  async updateProfile(
    userId: string,
    data: { displayName?: string; avatarUrl?: string; bio?: string },
  ): Promise<User> {
    const user = await this.findById(userId);
    if (!user) {
      throw new NotFoundException('User not found');
    }
    if (data.displayName !== undefined) user.displayName = data.displayName;
    if (data.avatarUrl !== undefined) user.avatarUrl = data.avatarUrl;
    if (data.bio !== undefined) user.bio = data.bio;
    return this.usersRepository.save(user);
  }

  /**
   * Search users by username prefix (for pairing & invite flows).
   */
  async searchByUsername(
    query: string,
    limit: number = 10,
  ): Promise<Partial<User>[]> {
    if (!query || query.trim().length < 2) return [];

    const users = await this.usersRepository.find({
      where: { username: ILike(`${query.trim()}%`) },
      take: limit,
      order: { username: 'ASC' },
    });

    // Return only public fields
    return users.map(({ id, username, displayName, avatarUrl, statusMood, bio }) => ({
      id,
      username,
      displayName,
      avatarUrl,
      statusMood,
      bio,
    }));
  }
}
