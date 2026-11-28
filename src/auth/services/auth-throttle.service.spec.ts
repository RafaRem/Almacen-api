import { HttpException } from '@nestjs/common';
import { AuthThrottleService } from './auth-throttle.service';

const configService = {
  get: jest.fn((_key: string, defaultValue: unknown) => defaultValue),
};

describe('AuthThrottleService', () => {
  let service: AuthThrottleService;

  beforeEach(() => {
    service = new AuthThrottleService(configService as never);
  });

  afterEach(() => {
    service.onModuleDestroy();
  });

  const expectTooManyRequests = async (promise: Promise<void>) => {
    try {
      await promise;
      throw new Error('Se esperaba HttpException 429');
    } catch (error) {
      expect(error).toBeInstanceOf(HttpException);
      expect((error as HttpException).getStatus()).toBe(429);
    }
  };

  it('bloquea el login después de 5 fallos del mismo identificador', async () => {
    for (let i = 0; i < 4; i += 1) {
      await service.recordLoginFailure('admin@test.com', '127.0.0.1');
    }
    await expect(
      service.assertLoginAllowed('admin@test.com', '127.0.0.1'),
    ).resolves.toBeUndefined();

    await service.recordLoginFailure('admin@test.com', '127.0.0.1');
    await expectTooManyRequests(
      service.assertLoginAllowed('admin@test.com', '10.0.0.2'),
    );
  });

  it('limpia los fallos del identificador tras login exitoso', async () => {
    for (let i = 0; i < 5; i += 1) {
      await service.recordLoginFailure('admin@test.com', '127.0.0.1');
    }
    await service.clearLoginFailures('admin@test.com');

    await expect(
      service.assertLoginAllowed('admin@test.com', '127.0.0.1'),
    ).resolves.toBeUndefined();
  });

  it('bloquea por IP después de 20 fallos distribuidos', async () => {
    for (let i = 0; i < 20; i += 1) {
      await service.recordLoginFailure(`user-${i}@test.com`, '10.0.0.5');
    }

    await expectTooManyRequests(
      service.assertLoginAllowed('otro@test.com', '10.0.0.5'),
    );
  });

  it('bloquea refresh por IP después de 20 fallos', async () => {
    for (let i = 0; i < 20; i += 1) {
      await service.recordRefreshFailure('10.0.0.9');
    }

    await expectTooManyRequests(service.assertRefreshAllowed('10.0.0.9'));
  });
});
