import { DataSource, DataSourceOptions } from 'typeorm';
import * as dotenv from 'dotenv';

// Load env vars for CLI usage (outside NestJS context)
dotenv.config();

/**
 * Standalone DataSource for TypeORM CLI.
 *
 * Used by:
 *   - `typeorm migration:generate` — snapshot schema changes
 *   - `typeorm migration:run`      — apply pending migrations
 *   - `typeorm migration:revert`   — roll back last migration
 *
 * This mirrors the config in database.module.ts but is decoupled
 * from NestJS so the CLI can use it directly.
 */
export const dataSourceOptions: DataSourceOptions = {
  type: 'postgres',
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432', 10),
  username: process.env.DB_USERNAME || 'cuple',
  password: process.env.DB_PASSWORD || 'cuple_dev',
  database: process.env.DB_NAME || 'cuple_db',

  // Entity discovery — glob all entity files
  entities: ['src/**/entities/*.entity.ts'],

  // Migration files
  migrations: ['src/database/migrations/*.ts'],

  // NEVER synchronize — use migrations only
  synchronize: false,

  logging: process.env.APP_ENV === 'development',
};

const dataSource = new DataSource(dataSourceOptions);
export default dataSource;
