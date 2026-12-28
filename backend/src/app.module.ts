import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_INTERCEPTOR } from '@nestjs/core';
import { AuthModule } from '@thallesp/nestjs-better-auth';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { ResponseInterceptor } from './common/interceptors/response.interceptor';
import { createAuth } from './lib/auth';
import { type AppEnv, validateEnv } from './lib/env';
import { MailModule } from './lib/mail/mail.module';
import { MailService } from './lib/mail/mail.service';
import { PrismaModule } from './lib/prisma/prisma.module';
import { PrismaService } from './lib/prisma/prisma.service';
import { RedisModule } from './lib/redis/redis.module';
import { RedisService } from './lib/redis/redis.service';
import { AuthConfigModule } from './modules/auth-config/auth-config.module';
import { CategoriesModule } from './modules/categories/categories.module';
import { HealthModule } from './modules/health/health.module';
import { QuestsModule } from './modules/quests/quests.module';
import { UsersModule } from './modules/users/users.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env.local', '.env'],
      validate: validateEnv,
    }),
    PrismaModule,
    RedisModule,
    MailModule,
    AuthModule.forRootAsync({
      inject: [PrismaService, RedisService, MailService, ConfigService],
      useFactory: (
        prisma: PrismaService,
        redis: RedisService,
        mail: MailService,
        config: ConfigService<AppEnv, true>,
      ) => ({
        auth: createAuth(prisma, redis, mail, config),
      }),
    }),
    AuthConfigModule,
    CategoriesModule,
    HealthModule,
    QuestsModule,
    UsersModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    { provide: APP_INTERCEPTOR, useClass: ResponseInterceptor },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
export class AppModule {}
