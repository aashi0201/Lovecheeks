import { Module } from '@nestjs/common';
import { TasksService } from './tasks.service';
import { RoomsModule } from '../rooms';
import { NotificationsModule } from '../notifications';

@Module({
  imports: [RoomsModule, NotificationsModule],
  providers: [TasksService],
})
export class TasksModule {}
