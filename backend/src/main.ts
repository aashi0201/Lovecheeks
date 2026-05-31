import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';

async function bootstrap() {
  const logger = new Logger('Bootstrap');

  const app = await NestFactory.create(AppModule);

  const configService = app.get(ConfigService);
  const port = configService.get<number>('APP_PORT', 3001);
  const env = configService.get<string>('APP_ENV', 'development');

  // Global prefix for API routes
  app.setGlobalPrefix('api');

  // Global validation pipe
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,          // Strip unknown properties
      forbidNonWhitelisted: true, // Throw on unknown properties
      transform: true,          // Auto-transform payloads to DTO instances
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );

  // CORS
  app.enableCors({
    origin: env === 'development' ? '*' : ['https://cuple.app'],
    credentials: true,
  });

  // ── Swagger API Documentation ──────────────────────────────
  if (env !== 'production') {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('Cuple API')
      .setDescription(
        'Backend API for the Cuple social platform. ' +
        'Covers auth, rooms, chat, presence, media, icebreakers, ' +
        'notifications, and watch-together sync.',
      )
      .setVersion('1.0.0')
      .addBearerAuth(
        {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          description: 'Enter your JWT access token',
        },
        'JWT',
      )
      .addTag('auth', 'Authentication & token management')
      .addTag('users', 'User profiles & status moods')
      .addTag('couples', 'Partner pairing, streaks & relationship management')
      .addTag('rooms', 'Room CRUD, memberships, invites')
      .addTag('chat', 'Message history & real-time chat')
      .addTag('media', 'File uploads via presigned URLs')
      .addTag('icebreakers', 'Conversation starter prompts')
      .addTag('notifications', 'In-app notification system')
      .addTag('secret-snaps', 'Mutual-reveal photo sharing')
      .addTag('daily-prompts', 'Relationship questions & compatibility quizzes')
      .addTag('health', 'Service health & readiness')
      .build();

    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('docs', app, document, {
      swaggerOptions: {
        persistAuthorization: true,
        tagsSorter: 'alpha',
        operationsSorter: 'alpha',
      },
    });

    logger.log(`📖 Swagger docs: http://localhost:${port}/docs`);
  }

  await app.listen(port);

  logger.log(`🚀 Cuple API running on http://localhost:${port}/api`);
  logger.log(`📡 Environment: ${env}`);
  logger.log(`🔌 WebSocket namespaces: /chat, /presence, /watch`);
}

bootstrap();
