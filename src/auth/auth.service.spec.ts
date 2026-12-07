import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import * as bcrypt from 'bcrypt';
import { User, UserStatusId, UserTipo } from '../users/entities/user.entity';
import { UsersService } from '../users/users.service';
import { AuthService } from './auth.service';
import { RefreshTokensService } from './services/refresh-tokens.service';

describe('AuthService', () => {
  let service: AuthService;
  let usersService: {
    findByEmail: jest.Mock;
    findByUsername: jest.Mock;
    findOne: jest.Mock;
  };
  let jwtService: {
    signAsync: jest.Mock;
    verify: jest.Mock;
  };
  let refreshTokensService: {
    createSession: jest.Mock;
    rotate: jest.Mock;
    revokeSession: jest.Mock;
  };
  let configService: {
    get: jest.Mock;
  };

  const baseUser: User = {
    id: 'user-1',
    name: 'Admin User',
    email: 'admin@example.com',
    username: 'admin',
    password: '',
    provisionalPassword: null,
    tipo: UserTipo.ADMIN,
    statusId: UserStatusId.ACTIVE,
    tokenVersion: 0,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-01T00:00:00Z'),
  };

  beforeEach(async () => {
    usersService = {
      findByEmail: jest.fn(),
      findByUsername: jest.fn(),
      findOne: jest.fn(),
    };
    jwtService = {
      signAsync: jest.fn().mockResolvedValue('signed-access-token'),
      verify: jest.fn(),
    };
    refreshTokensService = {
      createSession: jest.fn().mockResolvedValue({
        refreshToken: 'opaque-refresh-token',
        familyId: 'family-1',
      }),
      rotate: jest.fn(),
      revokeSession: jest.fn().mockResolvedValue(undefined),
    };
    configService = {
      get: jest.fn((key: string, fallback?: unknown) =>
        key === 'JWT_ACCESS_EXPIRES_IN' ? '15m' : fallback,
      ),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: UsersService, useValue: usersService },
        { provide: JwtService, useValue: jwtService },
        { provide: RefreshTokensService, useValue: refreshTokensService },
        { provide: ConfigService, useValue: configService },
      ],
    }).compile();

    service = module.get(AuthService);
  });

  it('validates a user by email and removes the password from the result', async () => {
    const password = await bcrypt.hash('correct-password', 10);
    usersService.findByEmail.mockResolvedValue({ ...baseUser, password });
    usersService.findByUsername.mockResolvedValue(null);

    const result = await service.validateUser(
      baseUser.email,
      'correct-password',
    );

    expect(result).toEqual(
      expect.objectContaining({
        id: baseUser.id,
        email: baseUser.email,
        username: baseUser.username,
      }),
    );
    expect(result).not.toHaveProperty('password');
  });

  it('rechaza usuarios inactivos aunque la contraseña sea correcta', async () => {
    const password = await bcrypt.hash('correct-password', 10);
    usersService.findByEmail.mockResolvedValue({
      ...baseUser,
      password,
      statusId: UserStatusId.INACTIVE,
    });
    usersService.findByUsername.mockResolvedValue(null);

    await expect(
      service.validateUser(baseUser.email, 'correct-password'),
    ).resolves.toBeNull();
  });

  it('rechaza identificadores vacíos sin consultar usuarios', async () => {
    await expect(service.validateUser('   ', 'password')).resolves.toBeNull();
    await expect(
      service.validateUser(undefined as any, 'password'),
    ).resolves.toBeNull();

    expect(usersService.findByEmail).not.toHaveBeenCalled();
    expect(usersService.findByUsername).not.toHaveBeenCalled();
  });

  it('returns null for invalid credentials', async () => {
    const password = await bcrypt.hash('correct-password', 10);
    usersService.findByEmail.mockResolvedValue({ ...baseUser, password });
    usersService.findByUsername.mockResolvedValue(null);

    await expect(
      service.validateUser(baseUser.email, 'wrong-password'),
    ).resolves.toBeNull();
  });

  it('creates a session and signs a 15-minute access token', async () => {
    const user = {
      id: baseUser.id,
      name: baseUser.name,
      email: baseUser.email,
      username: baseUser.username,
      provisionalPassword: baseUser.provisionalPassword,
      tipo: baseUser.tipo,
      statusId: baseUser.statusId,
      tokenVersion: 3,
      createdAt: baseUser.createdAt,
      updatedAt: baseUser.updatedAt,
    };

    await expect(
      service.login(user, { ip: '127.0.0.1', userAgent: 'test-agent' }),
    ).resolves.toEqual({
      access_token: 'signed-access-token',
      refresh_token: 'opaque-refresh-token',
      user: {
        id: baseUser.id,
        name: baseUser.name,
        email: baseUser.email,
        username: baseUser.username,
        tipo: baseUser.tipo,
      },
    });

    expect(refreshTokensService.createSession).toHaveBeenCalledWith(user, {
      ip: '127.0.0.1',
      userAgent: 'test-agent',
    });
    expect(jwtService.signAsync).toHaveBeenCalledWith(
      {
        email: baseUser.email,
        sub: baseUser.id,
        tipo: baseUser.tipo,
        ver: 3,
        type: 'access',
      },
      { expiresIn: '15m' },
    );
  });

  it('rota el refresh token y firma un nuevo access', async () => {
    refreshTokensService.rotate.mockResolvedValue({
      user: { ...baseUser, tokenVersion: 2 },
      refreshToken: 'new-opaque-refresh-token',
      familyId: 'family-1',
    });

    await expect(
      service.refreshToken('old-refresh-token', { ip: '10.0.0.2' }),
    ).resolves.toEqual({
      access_token: 'signed-access-token',
      refresh_token: 'new-opaque-refresh-token',
    });

    expect(refreshTokensService.rotate).toHaveBeenCalledWith(
      'old-refresh-token',
      { ip: '10.0.0.2' },
    );
    expect(jwtService.signAsync).toHaveBeenCalledWith(
      {
        email: baseUser.email,
        sub: baseUser.id,
        tipo: baseUser.tipo,
        ver: 2,
        type: 'access',
      },
      { expiresIn: '15m' },
    );
  });

  it('convierte errores inesperados de rotación en 401', async () => {
    refreshTokensService.rotate.mockRejectedValue(new Error('database down'));

    await expect(service.refreshToken('refresh-token')).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('conserva el error de autenticación de la rotación', async () => {
    refreshTokensService.rotate.mockRejectedValue(
      new UnauthorizedException('Session has been revoked'),
    );

    await expect(service.refreshToken('refresh-token')).rejects.toThrow(
      'Session has been revoked',
    );
  });

  it('revoca la sesión al hacer logout', async () => {
    await service.logout('refresh-token');

    expect(refreshTokensService.revokeSession).toHaveBeenCalledWith(
      'refresh-token',
      'logout',
    );
  });
});
