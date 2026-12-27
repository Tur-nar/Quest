import { Module } from '@nestjs/common';
import { AuthConfigController } from './auth-config.controller';

@Module({
  controllers: [AuthConfigController],
})
export class AuthConfigModule {}
