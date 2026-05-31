import { Module } from '@nestjs/common';
import { WatchTogetherService } from './watch-together.service';
import { WatchTogetherGateway } from './watch-together.gateway';

@Module({
  providers: [WatchTogetherService, WatchTogetherGateway],
  exports: [WatchTogetherService],
})
export class WatchTogetherModule {}
