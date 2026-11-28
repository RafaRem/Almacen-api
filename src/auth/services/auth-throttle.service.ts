import {
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash } from 'crypto';
import Redis from 'ioredis';

const LOGIN_MAX_IDENTIFIER_FAILURES = 5;
const LOGIN_MAX_IP_FAILURES = 20;
const REFRESH_MAX_IP_FAILURES = 20;
const WINDOW_SECONDS = 15 * 60;

type MemoryCounter = {
  count: number;
  expiresAt: number;
};

@Injectable()
export class AuthThrottleService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AuthThrottleService.name);
  private redis: Redis | null = null;
  private readonly memory = new Map<string, MemoryCounter>();
  private redisWarningLogged = false;

  constructor(private readonly configService: ConfigService) {}

  onModuleInit() {
    const host = this.configService.get<string>('REDIS_HOST', 'localhost');
    const port = this.configService.get<number>('REDIS_PORT', 6379);

    try {
      this.redis = new Redis({
        host,
        port,
        lazyConnect: true,
        enableOfflineQueue: false,
        maxRetriesPerRequest: 1,
        retryStrategy: (times: number) => (times > 2 ? null : 500),
      });

      this.redis.on('error', (err: Error) => {
        this.warnRedisFallback(err.message);
      });

      this.redis.connect().catch((err: Error) => {
        this.warnRedisFallback(err.message);
      });
    } catch (err) {
      this.warnRedisFallback((err as Error).message);
      this.redis = null;
    }
  }

  onModuleDestroy() {
    if (this.redis) {
      this.redis.disconnect();
      this.redis = null;
    }
    this.memory.clear();
  }

  async assertLoginAllowed(identifier: string, ip?: string): Promise<void> {
    const identifierFailures = await this.getCount(
      this.loginIdentifierKey(identifier),
    );
    const ipFailures = ip ? await this.getCount(this.loginIpKey(ip)) : 0;

    if (
      identifierFailures >= LOGIN_MAX_IDENTIFIER_FAILURES ||
      ipFailures >= LOGIN_MAX_IP_FAILURES
    ) {
      throw this.tooManyRequests();
    }
  }

  async recordLoginFailure(identifier: string, ip?: string): Promise<void> {
    await this.increment(this.loginIdentifierKey(identifier));
    if (ip) {
      await this.increment(this.loginIpKey(ip));
    }
  }

  async clearLoginFailures(identifier: string): Promise<void> {
    await this.remove(this.loginIdentifierKey(identifier));
  }

  async assertRefreshAllowed(ip?: string): Promise<void> {
    if (!ip) return;
    const failures = await this.getCount(this.refreshIpKey(ip));
    if (failures >= REFRESH_MAX_IP_FAILURES) {
      throw this.tooManyRequests();
    }
  }

  async recordRefreshFailure(ip?: string): Promise<void> {
    if (!ip) return;
    await this.increment(this.refreshIpKey(ip));
  }

  private tooManyRequests(): HttpException {
    return new HttpException(
      {
        statusCode: HttpStatus.TOO_MANY_REQUESTS,
        message:
          'Demasiados intentos. Espera 15 minutos antes de volver a intentarlo.',
      },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }

  private hashIdentifier(identifier: string): string {
    return createHash('sha256')
      .update(identifier.trim().toLowerCase())
      .digest('hex');
  }

  private loginIdentifierKey(identifier: string): string {
    return `auth:login:identifier:${this.hashIdentifier(identifier)}`;
  }

  private loginIpKey(ip: string): string {
    return `auth:login:ip:${ip}`;
  }

  private refreshIpKey(ip: string): string {
    return `auth:refresh:ip:${ip}`;
  }

  private isRedisReady(): boolean {
    return this.redis?.status === 'ready';
  }

  private warnRedisFallback(message: string) {
    if (this.redisWarningLogged) return;
    this.redisWarningLogged = true;
    this.logger.warn(
      `Redis no disponible para rate limit de autenticación; usando memoria local: ${message}`,
    );
  }

  private async getCount(key: string): Promise<number> {
    if (this.isRedisReady()) {
      try {
        return Number(await this.redis!.get(key)) || 0;
      } catch (err) {
        this.warnRedisFallback((err as Error).message);
      }
    }

    const record = this.memory.get(key);
    if (!record) return 0;
    if (record.expiresAt <= Date.now()) {
      this.memory.delete(key);
      return 0;
    }
    return record.count;
  }

  private async increment(key: string): Promise<number> {
    if (this.isRedisReady()) {
      try {
        const count = await this.redis!.incr(key);
        if (count === 1) {
          await this.redis!.expire(key, WINDOW_SECONDS);
        }
        return count;
      } catch (err) {
        this.warnRedisFallback((err as Error).message);
      }
    }

    const now = Date.now();
    const record = this.memory.get(key);
    if (!record || record.expiresAt <= now) {
      this.memory.set(key, {
        count: 1,
        expiresAt: now + WINDOW_SECONDS * 1000,
      });
      return 1;
    }

    record.count += 1;
    return record.count;
  }

  private async remove(key: string): Promise<void> {
    this.memory.delete(key);
    if (this.isRedisReady()) {
      try {
        await this.redis!.del(key);
      } catch (err) {
        this.warnRedisFallback((err as Error).message);
      }
    }
  }
}
