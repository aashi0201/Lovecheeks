import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres' as const,
        host: config.get<string>('DB_HOST'),
        port: config.get<number>('DB_PORT'),
        username: config.get<string>('DB_USERNAME'),
        password: config.get<string>('DB_PASSWORD'),
        database: config.get<string>('DB_NAME'),
        autoLoadEntities: true,

        // Migrations instead of synchronize
        synchronize: false,
        migrationsRun: true, // Auto-run pending migrations on startup
        migrations: [__dirname + '/migrations/*{.ts,.js}'],

        logging: config.get<string>('APP_ENV') === 'development',
      }),
    }),
  ],
})
export class DatabaseModule {}
