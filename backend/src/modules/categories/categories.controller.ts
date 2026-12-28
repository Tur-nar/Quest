import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { VerifiedEmailGuard } from '../../common/guards/verified-email.guard';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { uuidParamSchema } from '../../common/schemas/uuid.schema';
import { CategoriesService } from './categories.service';
import {
  createCategorySchema,
  updateCategorySchema,
  type CreateCategoryInput,
  type UpdateCategoryInput,
} from './dto/categories.schemas';

@Controller('categories')
@UseGuards(VerifiedEmailGuard)
export class CategoriesController {
  constructor(private readonly categoriesService: CategoriesService) {}

  @Get()
  list(@Session() session: UserSession) {
    return this.categoriesService.list(session.user.id);
  }

  @Post()
  create(
    @Session() session: UserSession,
    @Body(new ZodValidationPipe(createCategorySchema))
    body: CreateCategoryInput,
  ) {
    return this.categoriesService.create(session.user.id, body);
  }

  @Patch(':id')
  update(
    @Session() session: UserSession,
    @Param('id', new ZodValidationPipe(uuidParamSchema)) id: string,
    @Body(new ZodValidationPipe(updateCategorySchema))
    body: UpdateCategoryInput,
  ) {
    return this.categoriesService.update(session.user.id, id, body);
  }

  @Delete(':id')
  remove(
    @Session() session: UserSession,
    @Param('id', new ZodValidationPipe(uuidParamSchema)) id: string,
  ) {
    return this.categoriesService.remove(session.user.id, id);
  }
}
