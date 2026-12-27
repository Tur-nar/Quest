import { Controller, Get } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AllowAnonymous } from '@thallesp/nestjs-better-auth';
import { isGoogleAuthConfigured } from '../../lib/auth';
import type { AppEnv } from '../../lib/env';

@Controller('config')
export class AuthConfigController {
  constructor(private readonly config: ConfigService<AppEnv, true>) {}

  // Unauthenticated /sign-in needs this flag to decide whether to render the Google button.
  @AllowAnonymous()
  @Get('auth')
  getAuthConfig(): { googleEnabled: boolean } {
    return {
      googleEnabled: isGoogleAuthConfigured(this.config),
    };
  }
}
