import { Module } from '@nestjs/common';
import { VerifiedEmailGuard } from '../../common/guards/verified-email.guard';
import { QuestsController } from './quests.controller';
import { QuestsService } from './quests.service';

@Module({
  controllers: [QuestsController],
  providers: [QuestsService, VerifiedEmailGuard],
  exports: [QuestsService],
})
export class QuestsModule {}
