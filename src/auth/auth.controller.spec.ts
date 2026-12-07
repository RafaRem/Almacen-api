import { UnauthorizedException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { UserStatusId, UserTipo } from '../users/entities/user.entity';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { UsersService } from '../users/users.service';
import { AuthThrottleService } from './services/auth-throttle.service';

describe('AuthController', () => {
  let controller: AuthController;
  let authService: {
    validateUser: jest.Mock;
    login: jest.Mock;
    refreshToken: jest.Mock;
    logout: jest.Mock;
  };
  let authThrottle: {
    assertLoginAllowed: jest.Mock;
    recordLoginFailure: jest.Mock;
    clearLoginFailures: jest.Mock;
    assertRefreshAllowed: jest.Mock;
    recordRefreshFailure: jest.Mock;
  };

  const user = {
    id: 'user-1',
    name: 'Admin User',
    email: 'admin@example.com',
    username: 'admin',
    provisionalPassword: null,
    tipo: UserTipo.ADMIN,
    statusId: UserStatusId.ACTIVE,
    tokenVersion: 0,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-01T00:00:00Z'),
  };

  beforeEach(async () => {
    authService = {
      validateUser: jest.fn(),
      login: jest.fn(),
      refreshToken: jest.fn(),
      logout: jest.fn().mockResolvedValue(undefined),
    };
    authThrottle = {
      assertLoginAllowed: jest.fn().mockResolvedValue(undefined),
      recordLoginFailure: jest.fn().mockResolvedValue(undefined),
      clearLoginFailures: jest.fn().mockResolvedValue(undefined),
      assertRefreshAllowed: jest.fn().mockResolvedValue(undefined),
      recordRefreshFailure: jest.fn().mockResolvedValue(undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        { provide: AuthService, useValue: authService },
        { provide: UsersService, useValue: {} },
        { provide: AuthThrottleService, useValue: authThrottle },
      ],
    }).compile();

    controller = module.get(AuthController);
  });

  it('returns the login payload when credentials are valid', async () => {
    authService.validateUser.mockResolvedValue(user);
    authService.login.mockReturnValue({
      access_token: 'signed-token',
      user,
    });

    await expect(
      controller.login(
        {
          emailOrUsername: user.email,
          password: 'correct-password',
        },
        { ip: '127.0.0.1' },
      ),
    ).resolves.toEqual({
      access_token: 'signed-token',
      user,
    });
  });

  it('rejects invalid credentials', async () => {
    authService.validateUser.mockResolvedValue(null);

    await expect(
      controller.login(
        {
          emailOrUsername: user.email,
          password: 'wrong-password',
        },
        { ip: '127.0.0.1' },
      ),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('registra el fallo de login cuando las credenciales son inválidas', async () => {
    authService.validateUser.mockResolvedValue(null);

    await expect(
      controller.login(
        { emailOrUsername: user.email, password: 'wrong-password' },
        { ip: '127.0.0.1' },
      ),
    ).rejects.toThrow(UnauthorizedException);

    expect(authThrottle.recordLoginFailure).toHaveBeenCalledWith(
      user.email,
      '127.0.0.1',
    );
    expect(authThrottle.clearLoginFailures).not.toHaveBeenCalled();
  });

  it('revoca la sesión en logout', async () => {
    await controller.logout({ refresh_token: 'refresh-token' });

    expect(authService.logout).toHaveBeenCalledWith('refresh-token');
  });

  it('registra el fallo de refresh y conserva el error original', async () => {
    authService.refreshToken.mockRejectedValue(
      new UnauthorizedException('Invalid refresh token'),
    );

    await expect(
      controller.refresh(
        { refresh_token: 'invalid-token' },
        { ip: '127.0.0.1' },
      ),
    ).rejects.toThrow(UnauthorizedException);

    expect(authThrottle.recordRefreshFailure).toHaveBeenCalledWith('127.0.0.1');
  });
});
