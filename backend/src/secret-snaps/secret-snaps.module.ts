import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SecretSnap } from './entities';
import { SecretSnapsService } from './secret-snaps.service';
import { SecretSnapsController } from './secret-snaps.controller';
import { CouplesModule } from '../couples';

@Module({
  imports: [
    TypeOrmModule.forFeature([SecretSnap]),
    CouplesModule,
  ],
  controllers: [SecretSnapsController],
  providers: [SecretSnapsService],
  exports: [SecretSnapsService],
})
export class SecretSnapsModule {}
