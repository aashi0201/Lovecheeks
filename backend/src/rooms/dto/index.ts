import {
  IsString,
  IsOptional,
  IsEnum,
  IsBoolean,
  IsInt,
  Min,
  Max,
  MaxLength,
  MinLength,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { VibeTheme, RoomType } from '../enums';

export class CreateRoomDto {
  @ApiProperty({
    description: 'Human-readable name of the room',
    minLength: 2,
    maxLength: 100,
    example: 'Chilled Vibrations',
  })
  @IsString()
  @MinLength(2, { message: 'Room name must be at least 2 characters' })
  @MaxLength(100, { message: 'Room name must be at most 100 characters' })
  name: string;

  @ApiProperty({
    description: 'A brief description of what the room is for',
    required: false,
    maxLength: 500,
    example: 'A cozy corner for studying, coding, or just sharing music.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiProperty({
    description: 'Room persistence type: permanent or temporary (auto-deleted)',
    enum: RoomType,
    default: RoomType.PERMANENT,
    required: false,
  })
  @IsOptional()
  @IsEnum(RoomType)
  type?: RoomType;

  @ApiProperty({
    description: 'Visual ambiance preset theme mapped to frontend CSS properties',
    enum: VibeTheme,
    default: VibeTheme.MIDNIGHT,
    required: false,
  })
  @IsOptional()
  @IsEnum(VibeTheme)
  vibeTheme?: VibeTheme;

  @ApiProperty({
    description: 'Public rooms appear on the discovery list; private rooms require invite links',
    default: false,
    required: false,
  })
  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;

  @ApiProperty({
    description: 'Maximum user capacity limit for the room',
    minimum: 2,
    maximum: 500,
    default: 50,
    required: false,
  })
  @IsOptional()
  @IsInt()
  @Min(2)
  @Max(500)
  maxMembers?: number;

  @ApiProperty({
    description: 'Whether background icebreakers should trigger automatically when the room gets quiet',
    default: true,
    required: false,
  })
  @IsOptional()
  @IsBoolean()
  icebreakersEnabled?: boolean;

  @ApiProperty({
    description: 'Duration in hours before temporary rooms are purged (max 1 week)',
    minimum: 1,
    maximum: 168,
    required: false,
    example: 24,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(168)
  expiresInHours?: number;
}

export class UpdateRoomDto {
  @ApiProperty({
    description: 'Updated name of the room',
    minLength: 2,
    maxLength: 100,
    required: false,
    example: 'Midnight Study Session',
  })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name?: string;

  @ApiProperty({
    description: 'Updated description of the room',
    maxLength: 500,
    required: false,
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiProperty({
    description: 'Updated visual ambiance theme',
    enum: VibeTheme,
    required: false,
  })
  @IsOptional()
  @IsEnum(VibeTheme)
  vibeTheme?: VibeTheme;

  @ApiProperty({
    description: 'Updated discovery visibility state',
    required: false,
  })
  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;

  @ApiProperty({
    description: 'Updated capacity limit',
    minimum: 2,
    maximum: 500,
    required: false,
  })
  @IsOptional()
  @IsInt()
  @Min(2)
  @Max(500)
  maxMembers?: number;

  @ApiProperty({
    description: 'Updated icebreaker triggering setting',
    required: false,
  })
  @IsOptional()
  @IsBoolean()
  icebreakersEnabled?: boolean;
}

export class CreateInviteLinkDto {
  @ApiProperty({
    description: 'Maximum number of times this invite code can be used to join the room',
    minimum: 1,
    maximum: 10000,
    required: false,
    example: 10,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10000)
  maxUses?: number;

  @ApiProperty({
    description: 'Expiry time in hours (max 30 days, default 24 hours)',
    minimum: 1,
    maximum: 720,
    required: false,
    example: 48,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(720)
  expiresInHours?: number;
}
