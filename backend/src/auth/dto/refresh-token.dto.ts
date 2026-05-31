import { IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class RefreshTokenDto {
  @ApiProperty({
    description: 'Opaque rotation refresh token issued during login/registration',
    example: 'd3b07384-d113-4ec2-a5d6-c0c2a5d6c0c2',
  })
  @IsString({ message: 'Refresh token is required' })
  refreshToken: string;
}
