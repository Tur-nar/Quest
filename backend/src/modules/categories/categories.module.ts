import { Module } from '@nestjs/common';
import { VerifiedEmailGuard } from '../../common/guards/verified-email.guard';
import { CategoriesController } from './categories.controller';
import { CategoriesService } from './categories.service';

@Module({
  controllers: [CategoriesController],
  providers: [CategoriesService, VerifiedEmailGuard],
  exports: [CategoriesService],
})
export class CategoriesModule {}
