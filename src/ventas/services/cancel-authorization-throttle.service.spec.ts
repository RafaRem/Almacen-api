import { HttpException } from '@nestjs/common';
import { CancelAuthorizationThrottleService } from './cancel-authorization-throttle.service';

const mockConfigService = {
  get: jest.fn((_key: string, defaultValue: unknown) => defaultValue),
};

describe('CancelAuthorizationThrottleService', () => {
  let service: CancelAuthorizationThrottleService;

  beforeEach(() => {
    service = new CancelAuthorizationThrottleService(
      mockConfigService as never,
    );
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

  it('permite intentos antes del límite del usuario', async () => {
    for (let i = 0; i < 4; i += 1) {
      await service.recordFailure('seller-1', '127.0.0.1');
    }

    await expect(
      service.assertAllowed('seller-1', '127.0.0.1'),
    ).resolves.toBeUndefined();
  });

  it('bloquea al quinto fallo del mismo usuario', async () => {
    for (let i = 0; i < 5; i += 1) {
      await service.recordFailure('seller-1', '127.0.0.1');
    }

    await expectTooManyRequests(service.assertAllowed('seller-1', '127.0.0.1'));
  });

  it('limpia los fallos del usuario tras una autorización exitosa', async () => {
    for (let i = 0; i < 5; i += 1) {
      await service.recordFailure('seller-1', '127.0.0.1');
    }

    await service.clearFailures('seller-1');

    await expect(
      service.assertAllowed('seller-1', '127.0.0.1'),
    ).resolves.toBeUndefined();
  });

  it('bloquea por IP después de 20 fallos distribuidos', async () => {
    for (let i = 0; i < 20; i += 1) {
      await service.recordFailure(`seller-${i}`, '10.0.0.5');
    }

    await expectTooManyRequests(
      service.assertAllowed('otro-seller', '10.0.0.5'),
    );
  });
});
