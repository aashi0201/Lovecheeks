import {
  Injectable,
  UnauthorizedException,
  ConflictException,
  Inject,
  Logger,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import { v4 as uuidv4 } from 'uuid';
import Redis from 'ioredis';
import { REDIS_CLIENT } from '../redis';
import { UsersService } from '../users/users.service';
import { User } from '../users/entities/user.entity';
import { RegisterDto, LoginDto } from './dto';
import { JwtPayload } from './strategies/jwt.strategy';

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface AuthResponse {
  user: Partial<User>;
  tokens: AuthTokens;
}

/**
 * Redis key schema for refresh tokens:
 *   refresh:{token}  → JSON { userId }   TTL = refresh expiry
 *   user:sessions:{userId} → SET of active refresh tokens
 *
 * This enables:
 *   - Multi-instance safety (any server can validate any token)
 *   - Survive restarts (tokens persist in Redis)
 *   - Per-user session listing (revoke all sessions)
 *   - Automatic expiry via Redis TTL (no cleanup cron needed)
 */
@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly SALT_ROUNDS = 12;
  private readonly REFRESH_PREFIX = 'refresh:';
  private readonly SESSIONS_PREFIX = 'user:sessions:';

  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
  ) {}

  /**
   * Register a new user and return tokens.
   */
  async register(dto: RegisterDto): Promise<AuthResponse> {
    // Hash password
    const passwordHash = await bcrypt.hash(dto.password, this.SALT_ROUNDS);

    // Create user (UsersService handles duplicate checks)
    const user = await this.usersService.create({
      email: dto.email.toLowerCase().trim(),
      username: dto.username.toLowerCase().trim(),
      passwordHash,
      displayName: dto.displayName || dto.username,
    });

    // Generate tokens
    const tokens = await this.generateTokens(user);

    this.logger.log(`New user registered: ${user.username} (${user.id})`);

    return {
      user: this.sanitizeUser(user),
      tokens,
    };
  }

  /**
   * Login with email + password, return tokens.
   */
  async login(dto: LoginDto): Promise<AuthResponse> {
    const user = await this.usersService.findByEmail(
      dto.email.toLowerCase().trim(),
    );

    if (!user) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const isPasswordValid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const tokens = await this.generateTokens(user);

    this.logger.log(`User logged in: ${user.username} (${user.id})`);

    return {
      user: this.sanitizeUser(user),
      tokens,
    };
  }

  /**
   * Refresh access token using a valid refresh token.
   * Implements token rotation: old token is deleted, new pair issued.
   */
  async refreshTokens(refreshToken: string): Promise<AuthTokens> {
    const key = `${this.REFRESH_PREFIX}${refreshToken}`;
    const raw = await this.redis.get(key);

    if (!raw) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    let data: { userId: string };
    try {
      data = JSON.parse(raw);
    } catch {
      await this.redis.del(key);
      throw new UnauthorizedException('Corrupted refresh token');
    }

    const user = await this.usersService.findById(data.userId);
    if (!user) {
      await this.redis.del(key);
      throw new UnauthorizedException('User not found');
    }

    // Rotate: delete old refresh token, remove from user's session set
    await this.redis.del(key);
    await this.redis.srem(`${this.SESSIONS_PREFIX}${data.userId}`, refreshToken);

    return this.generateTokens(user);
  }

  /**
   * Logout: revoke a single refresh token.
   */
  async logout(refreshToken: string): Promise<void> {
    const key = `${this.REFRESH_PREFIX}${refreshToken}`;
    const raw = await this.redis.get(key);

    if (raw) {
      try {
        const data = JSON.parse(raw);
        await this.redis.srem(`${this.SESSIONS_PREFIX}${data.userId}`, refreshToken);
      } catch {
        // Best-effort cleanup
      }
    }

    await this.redis.del(key);
    this.logger.log('User logged out, refresh token revoked');
  }

  /**
   * Logout from all devices: revoke all refresh tokens for a user.
   */
  async logoutAll(userId: string): Promise<void> {
    const sessionKey = `${this.SESSIONS_PREFIX}${userId}`;
    const tokens = await this.redis.smembers(sessionKey);

    if (tokens.length > 0) {
      // Delete all refresh token keys
      const pipeline = this.redis.pipeline();
      for (const token of tokens) {
        pipeline.del(`${this.REFRESH_PREFIX}${token}`);
      }
      pipeline.del(sessionKey);
      await pipeline.exec();
    }

    this.logger.log(`All sessions revoked for user ${userId}`);
  }

  /**
   * Get active session count for a user.
   */
  async getActiveSessionCount(userId: string): Promise<number> {
    return this.redis.scard(`${this.SESSIONS_PREFIX}${userId}`);
  }

  /**
   * Get current user profile from JWT payload.
   */
  async getProfile(userId: string): Promise<Partial<User>> {
    const user = await this.usersService.findById(userId);
    if (!user) {
      throw new UnauthorizedException('User not found');
    }
    return this.sanitizeUser(user);
  }

  // ──────────────────────────────────────────────────────────
  // Private helpers
  // ──────────────────────────────────────────────────────────

  /**
   * Generate access + refresh token pair.
   * Refresh token stored in Redis with TTL matching expiry.
   */
  private async generateTokens(user: User): Promise<AuthTokens> {
    const payload: JwtPayload = {
      sub: user.id,
      email: user.email,
      username: user.username,
    };

    const accessToken = this.jwtService.sign(
      payload as unknown as Record<string, unknown>,
      {
        secret: this.configService.get<string>('JWT_ACCESS_SECRET'),
        expiresIn: this.configService.get<string>('JWT_ACCESS_EXPIRY') as any,
      },
    );

    // Refresh token: opaque UUID stored in Redis
    const refreshToken = uuidv4();
    const refreshExpiryMs = this.parseExpiry(
      this.configService.get<string>('JWT_REFRESH_EXPIRY', '7d'),
    );
    const refreshExpirySec = Math.floor(refreshExpiryMs / 1000);

    // Store in Redis with TTL (auto-expires, no cleanup needed)
    await this.redis.setex(
      `${this.REFRESH_PREFIX}${refreshToken}`,
      refreshExpirySec,
      JSON.stringify({ userId: user.id }),
    );

    // Track in user's session set (for "logout all" and session listing)
    await this.redis.sadd(
      `${this.SESSIONS_PREFIX}${user.id}`,
      refreshToken,
    );

    return { accessToken, refreshToken };
  }

  /**
   * Remove sensitive fields before returning user data.
   */
  private sanitizeUser(user: User): Partial<User> {
    const { passwordHash, ...sanitized } = user;
    return sanitized;
  }

  /**
   * Parse expiry string like "7d", "15m", "1h" to milliseconds.
   */
  private parseExpiry(expiry: string): number {
    const match = expiry.match(/^(\d+)([smhd])$/);
    if (!match) return 7 * 24 * 60 * 60 * 1000; // default 7 days

    const value = parseInt(match[1], 10);
    const unit = match[2];

    switch (unit) {
      case 's':
        return value * 1000;
      case 'm':
        return value * 60 * 1000;
      case 'h':
        return value * 60 * 60 * 1000;
      case 'd':
        return value * 24 * 60 * 60 * 1000;
      default:
        return 7 * 24 * 60 * 60 * 1000;
    }
  }
}
