import {
  IsEmail,
  IsString,
  MinLength,
  MaxLength,
  Matches,
  IsOptional,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class RegisterDto {
  @ApiProperty({
    description: 'The email address of the user',
    example: 'user@example.com',
  })
  @IsEmail({}, { message: 'Please provide a valid email address' })
  email: string;

  @ApiProperty({
    description: 'Unique alphanumeric username',
    minLength: 3,
    maxLength: 30,
    example: 'cyber_viber',
  })
  @IsString()
  @MinLength(3, { message: 'Username must be at least 3 characters' })
  @MaxLength(30, { message: 'Username must be at most 30 characters' })
  @Matches(/^[a-zA-Z0-9_]+$/, {
    message: 'Username can only contain letters, numbers, and underscores',
  })
  username: string;

  @ApiProperty({
    description: 'Secret password (min 8 characters)',
    minLength: 8,
    maxLength: 128,
    example: 'SuperSecret123!',
  })
  @IsString()
  @MinLength(8, { message: 'Password must be at least 8 characters' })
  @MaxLength(128, { message: 'Password must be at most 128 characters' })
  password: string;

  @ApiProperty({
    description: 'User display name shown in chat and rooms',
    required: false,
    maxLength: 100,
    example: 'Cyber Viber',
  })
  @IsString()
  @IsOptional()
  @MaxLength(100)
  displayName?: string;
}
