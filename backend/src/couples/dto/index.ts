import {
  IsString,
  IsOptional,
  IsDateString,
  MaxLength,
  MinLength,
  Length,
  Matches,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class GeneratePairingCodeDto {
  // No body needed — the code is generated server-side
}

export class EnterPairingCodeDto {
  @ApiProperty({
    description: 'The 6-digit alphanumeric pairing code from your partner',
    example: 'A7B3K9',
    minLength: 6,
    maxLength: 6,
  })
  @IsString()
  @Length(6, 6, { message: 'Pairing code must be exactly 6 characters' })
  @Matches(/^[A-Z0-9]{6}$/, {
    message: 'Pairing code must be 6 uppercase alphanumeric characters',
  })
  code: string;
}

export class UpdateCoupleDto {
  @ApiProperty({
    description: 'Pet name / nickname for your partner',
    maxLength: 50,
    required: false,
    example: 'Babe',
  })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  nicknameForPartner?: string;

  @ApiProperty({
    description: 'Anniversary date to track relationship duration (ISO date format)',
    required: false,
    example: '2025-02-14',
  })
  @IsOptional()
  @IsDateString()
  anniversaryDate?: string;

  @ApiProperty({
    description: 'Couple theme preset for the shared space',
    required: false,
    example: 'sunset',
  })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  theme?: string;
}
