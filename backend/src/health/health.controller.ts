import { Controller, Get } from '@nestjs/common';
import {
  HealthCheck,
  HealthCheckService,
  TypeOrmHealthIndicator,
  MemoryHealthIndicator,
  DiskHealthIndicator,
} from '@nestjs/terminus';

/**
 * Health Check Controller.
 *
 * Provides liveness and readiness probes for deployment platforms.
 * Railway, Kubernetes, and Supabase Edge all support health endpoints.
 */
@Controller('health')
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly db: TypeOrmHealthIndicator,
    private readonly memory: MemoryHealthIndicator,
    private readonly disk: DiskHealthIndicator,
  ) {}

  /**
   * Liveness probe — is the process alive?
   */
  @Get()
  @HealthCheck()
  check() {
    return this.health.check([
      () => this.db.pingCheck('database'),
      () => this.memory.checkHeap('memory_heap', 200 * 1024 * 1024), // 200 MB
      () => this.memory.checkRSS('memory_rss', 300 * 1024 * 1024),   // 300 MB
    ]);
  }

  /**
   * Simple readiness probe.
   */
  @Get('ready')
  readiness() {
    return { status: 'ok', timestamp: new Date().toISOString() };
  }
}
