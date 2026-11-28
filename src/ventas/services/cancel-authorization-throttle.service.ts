import {
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

const MAX_USER_FAILURES = 5;
const MAX_IP_FAILURES = 20;
const WINDOW_SECONDS = 15 * 60;

type MemoryCounter = {
  count: number;
  expiresAt: number;
};

@Injectable()
export class CancelAuthorizationThrottleService
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(CancelAuthorizationThrottleService.name);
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

  async assertAllowed(userId: string, ip?: string): Promise<void> {
    const userFailures = await this.getCount(this.userKey(userId));
    const ipFailures = ip ? await this.getCount(this.ipKey(ip)) : 0;

    if (userFailures >= MAX_USER_FAILURES || ipFailures >= MAX_IP_FAILURES) {
      throw new HttpException(
        'Demasiados intentos de autorización. Espera 15 minutos e intenta de nuevo.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  async recordFailure(userId: string, ip?: string): Promise<void> {
    await this.increment(this.userKey(userId));
    if (ip) {
      await this.increment(this.ipKey(ip));
    }
  }

  async clearFailures(userId: string): Promise<void> {
    await this.remove(this.userKey(userId));
  }

  private userKey(userId: string): string {
    return `ventas:cancel-auth:user:${userId}`;
  }

  private ipKey(ip: string): string {
    return `ventas:cancel-auth:ip:${ip}`;
  }

  private isRedisReady(): boolean {
    return this.redis?.status === 'ready';
  }

  private warnRedisFallback(message: string) {
    if (this.redisWarningLogged) return;
    this.redisWarningLogged = true;
    this.logger.warn(
      `Redis no disponible para rate limit de cancelación; usando memoria local: ${message}`,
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
