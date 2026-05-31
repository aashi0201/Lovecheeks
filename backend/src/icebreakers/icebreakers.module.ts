import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Icebreaker } from './entities';
import { IcebreakersService } from './icebreakers.service';
import { IcebreakersController } from './icebreakers.controller';

@Module({
  imports: [TypeOrmModule.forFeature([Icebreaker])],
  controllers: [IcebreakersController],
  providers: [IcebreakersService],
  exports: [IcebreakersService],
})
export class IcebreakersModule {}
