import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Couple } from './entities';
import { CouplesService } from './couples.service';
import { CouplesController } from './couples.controller';

@Module({
  imports: [TypeOrmModule.forFeature([Couple])],
  controllers: [CouplesController],
  providers: [CouplesService],
  exports: [CouplesService],
})
export class CouplesModule {}
