import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { VerifiedEmailGuard } from '../../common/guards/verified-email.guard';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { uuidParamSchema } from '../../common/schemas/uuid.schema';
import {
  createQuestSchema,
  moveQuestSchema,
  updateQuestSchema,
  type CreateQuestInput,
  type MoveQuestInput,
  type UpdateQuestInput,
} from './dto/quests.schemas';
import { QuestsService } from './quests.service';

@Controller('quests')
@UseGuards(VerifiedEmailGuard)
export class QuestsController {
  constructor(private readonly questsService: QuestsService) {}

  @Get()
  list(@Session() session: UserSession) {
    return this.questsService.list(session.user.id);
  }

  // Must remain declared above @Get(':id') so "trash" is never parsed as a UUID.
  @Get('trash')
  listTrash(@Session() session: UserSession) {
    return this.questsService.listTrash(session.user.id);
  }

  @Post()
  create(
    @Session() session: UserSession,
    @Body(new ZodValidationPipe(createQuestSchema)) body: CreateQuestInput,
  ) {
    return this.questsService.create(session.user.id, body);
  }

  @Get(':id')
  getById(
    @Session() session: UserSession,
    @Param('id', new ZodValidationPipe(uuidParamSchema)) id: string,
  ) {
    return this.questsService.getById(session.user.id, id);
  }

  @Patch(':id')
  update(
    @Session() session: UserSession,
    @Param('id', new ZodValidationPipe(uuidParamSchema)) id: string,
    @Body(new ZodValidationPipe(updateQuestSchema)) body: UpdateQuestInput,
  ) {
    return this.questsService.update(session.user.id, id, body);
  }

  @Post(':id/move')
  @HttpCode(200)
  move(
    @Session() session: UserSession,
    @Param('id', new ZodValidationPipe(uuidParamSchema)) id: string,
    @Body(new ZodValidationPipe(moveQuestSchema)) body: MoveQuestInput,
  ) {
    return this.questsService.move(session.user.id, id, body);
  }

  @Delete(':id')
  softDelete(
    @Session() session: UserSession,
    @Param('id', new ZodValidationPipe(uuidParamSchema)) id: string,
  ) {
    return this.questsService.softDelete(session.user.id, id);
  }

  @Post(':id/restore')
  @HttpCode(200)
  restore(
    @Session() session: UserSession,
    @Param('id', new ZodValidationPipe(uuidParamSchema)) id: string,
  ) {
    return this.questsService.restore(session.user.id, id);
  }

  @Delete(':id/permanent')
  permanentDelete(
    @Session() session: UserSession,
    @Param('id', new ZodValidationPipe(uuidParamSchema)) id: string,
  ) {
    return this.questsService.permanentDelete(session.user.id, id);
  }
}
