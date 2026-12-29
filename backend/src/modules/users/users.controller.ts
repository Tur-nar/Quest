import {
  Body,
  Controller,
  Get,
  HttpCode,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { VerifiedEmailGuard } from '../../common/guards/verified-email.guard';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import {
  type OnboardingInput,
  onboardingSchema,
  type UpdateSettingsInput,
  updateSettingsSchema,
} from './dto/users.schemas';
import { UsersService } from './users.service';

@Controller('me')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  getMe(@Session() session: UserSession) {
    return this.usersService.getMe(session.user.id);
  }

  @Post('onboarding')
  @HttpCode(200)
  @UseGuards(VerifiedEmailGuard)
  completeOnboarding(
    @Session() session: UserSession,
    @Body(new ZodValidationPipe(onboardingSchema)) body: OnboardingInput,
  ) {
    return this.usersService.completeOnboarding(
      session.user.id,
      body,
      session.session.token,
    );
  }

  @Patch('settings')
  @UseGuards(VerifiedEmailGuard)
  updateSettings(
    @Session() session: UserSession,
    @Body(new ZodValidationPipe(updateSettingsSchema))
    body: UpdateSettingsInput,
  ) {
    return this.usersService.updateSettings(session.user.id, body);
  }
}
