import * as Joi from 'joi';
import { Module } from '@nestjs/common';
import { ConfigModule as NestConfigModule } from '@nestjs/config';

@Module({
  imports: [
    NestConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
      validationSchema: Joi.object({
        // App
        APP_PORT: Joi.number().default(3001),
        APP_ENV: Joi.string()
          .valid('development', 'production', 'test')
          .default('development'),

        // Database
        DB_HOST: Joi.string().required(),
        DB_PORT: Joi.number().default(5432),
        DB_USERNAME: Joi.string().required(),
        DB_PASSWORD: Joi.string().required(),
        DB_NAME: Joi.string().required(),

        // Redis
        REDIS_HOST: Joi.string().default('localhost'),
        REDIS_PORT: Joi.number().default(6379),

        // JWT
        JWT_ACCESS_SECRET: Joi.string().required(),
        JWT_REFRESH_SECRET: Joi.string().required(),
        JWT_ACCESS_EXPIRY: Joi.string().default('15m'),
        JWT_REFRESH_EXPIRY: Joi.string().default('7d'),

        // Rate Limiting
        THROTTLE_TTL: Joi.number().default(60000),
        THROTTLE_LIMIT: Joi.number().default(100),

        // S3-compatible storage (optional in dev — required in prod)
        S3_ENDPOINT: Joi.string().default(''),
        S3_REGION: Joi.string().default('auto'),
        S3_BUCKET: Joi.string().default('cuple-media'),
        S3_ACCESS_KEY: Joi.string().default(''),
        S3_SECRET_KEY: Joi.string().default(''),
        CDN_URL: Joi.string().default(''),
      }),
    }),
  ],
})
export class AppConfigModule {}
