import { Injectable, ExecutionContext } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

/**
 * Standard JWT auth guard.
 * Apply to any route/controller that requires authentication.
 */
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {}
