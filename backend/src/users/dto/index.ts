import {
  IsString,
  IsOptional,
  IsEnum,
  MaxLength,
  MinLength,
  IsUrl,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { StatusMood } from '../entities/user.entity';

export class UpdateProfileDto {
  @ApiProperty({
    description: 'Display name shown to other users',
    minLength: 1,
    maxLength: 50,
    required: false,
    example: 'Alex',
  })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(50)
  displayName?: string;

  @ApiProperty({
    description: 'URL of the user avatar image',
    required: false,
    example: 'https://cdn.cuple.app/avatars/user123.webp',
  })
  @IsOptional()
  @IsString()
  @IsUrl()
  avatarUrl?: string;

  @ApiProperty({
    description: 'Short bio or status text',
    maxLength: 160,
    required: false,
    example: 'Coffee lover ☕ & night owl 🦉',
  })
  @IsOptional()
  @IsString()
  @MaxLength(160)
  bio?: string;
}

export class UpdateMoodDto {
  @ApiProperty({
    description: 'Status mood badge shown next to username',
    enum: StatusMood,
    example: StatusMood.VIBING,
  })
  @IsEnum(StatusMood)
  mood: StatusMood;
}
