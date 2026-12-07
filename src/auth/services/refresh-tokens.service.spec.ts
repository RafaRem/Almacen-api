import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash } from 'crypto';
import { DataSource } from 'typeorm';
import { User, UserStatusId, UserTipo } from '../../users/entities/user.entity';
import { UsersService } from '../../users/users.service';
import { RefreshToken } from '../entities/refresh-token.entity';
import { RefreshTokensService } from './refresh-tokens.service';

describe('RefreshTokensService', () => {
  let service: RefreshTokensService;
  let repository: {
    create: jest.Mock;
    save: jest.Mock;
  };
  let manager: {
    findOne: jest.Mock;
    create: jest.Mock;
    save: jest.Mock;
    update: jest.Mock;
  };
  let dataSource: {
    transaction: jest.Mock;
  };
  let usersService: {
    findOne: jest.Mock;
  };

  const activeUser: User = {
    id: 'user-1',
    name: 'Admin',
    email: 'admin@example.com',
    username: 'admin',
    password: '',
    provisionalPassword: null,
    tipo: UserTipo.ADMIN,
    statusId: UserStatusId.ACTIVE,
    tokenVersion: 2,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  beforeEach(() => {
    repository = {
      create: jest.fn((data) => data),
      save: jest.fn((data) => Promise.resolve({ ...data, id: 'token-1' })),
    };
    manager = {
      findOne: jest.fn(),
      create: jest.fn((_entity, data) => data),
      save: jest.fn((_entity, data) =>
        Promise.resolve({ ...data, id: data.id || 'token-2' }),
      ),
      update: jest.fn().mockResolvedValue(undefined),
    };
    dataSource = {
      transaction: jest.fn((callback) => callback(manager)),
    };
    usersService = {
      findOne: jest.fn().mockResolvedValue(activeUser),
    };

    service = new RefreshTokensService(
      repository as any,
      dataSource as unknown as DataSource,
      usersService as unknown as UsersService,
      {
        get: jest.fn((key: string, fallback?: unknown) =>
          key === 'REFRESH_TOKEN_TTL_DAYS' ? '7' : fallback,
        ),
      } as unknown as ConfigService,
    );
  });

  it('guarda solo el hash del refresh token al crear una sesión', async () => {
    const result = await service.createSession(activeUser, {
      ip: '127.0.0.1',
      userAgent: 'test-agent',
    });

    expect(result.refreshToken).toBeTruthy();
    expect(result.familyId).toBeTruthy();
    const saved = repository.save.mock.calls[0][0];
    expect(saved.tokenHash).toHaveLength(64);
    expect(saved.tokenHash).not.toBe(result.refreshToken);
    expect(saved.tokenHash).toBe(
      createHash('sha256').update(result.refreshToken).digest('hex'),
    );
    expect(saved.userId).toBe(activeUser.id);
    expect(saved.tokenVersion).toBe(2);
    expect(saved.expiresAt.getTime()).toBeGreaterThan(Date.now());
  });

  it('rota un refresh válido y revoca el anterior', async () => {
    const stored = {
      id: 'token-1',
      userId: activeUser.id,
      familyId: 'family-1',
      tokenHash: 'hash',
      tokenVersion: 2,
      expiresAt: new Date(Date.now() + 60_000),
      revokedAt: null,
      revokedReason: null,
      replacedByTokenId: null,
      lastUsedAt: null,
    };
    manager.findOne.mockResolvedValue(stored);

    const result = await service.rotate('old-token');

    expect(result.user).toBe(activeUser);
    expect(result.refreshToken).toBeTruthy();
    expect(result.familyId).toBe('family-1');
    expect(stored.revokedReason).toBe('rotated');
    expect(stored.replacedByTokenId).toBe('token-2');
    expect(manager.save).toHaveBeenCalledWith(
      RefreshToken,
      expect.objectContaining({
        familyId: 'family-1',
        tokenVersion: 2,
      }),
    );
  });

  it('revoca la familia si se reutiliza un token rotado', async () => {
    manager.findOne.mockResolvedValue({
      id: 'token-1',
      userId: activeUser.id,
      familyId: 'family-1',
      tokenHash: 'hash',
      tokenVersion: 2,
      expiresAt: new Date(Date.now() + 60_000),
      revokedAt: new Date(),
      revokedReason: 'rotated',
      replacedByTokenId: 'token-2',
      lastUsedAt: null,
    });

    await expect(service.rotate('stolen-token')).rejects.toThrow(
      UnauthorizedException,
    );

    expect(manager.update).toHaveBeenCalledWith(
      RefreshToken,
      expect.objectContaining({ familyId: 'family-1' }),
      expect.objectContaining({ revokedReason: 'reuse_detected' }),
    );
  });

  it('rechaza tokens expirados', async () => {
    manager.findOne.mockResolvedValue({
      id: 'token-1',
      userId: activeUser.id,
      familyId: 'family-1',
      tokenHash: 'hash',
      tokenVersion: 2,
      expiresAt: new Date(Date.now() - 1_000),
      revokedAt: null,
      revokedReason: null,
    });

    await expect(service.rotate('old-token')).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('rechaza tokens cuya versión ya no coincide con el usuario', async () => {
    manager.findOne.mockResolvedValue({
      id: 'token-1',
      userId: activeUser.id,
      familyId: 'family-1',
      tokenHash: 'hash',
      tokenVersion: 1,
      expiresAt: new Date(Date.now() + 60_000),
      revokedAt: null,
      revokedReason: null,
    });

    await expect(service.rotate('old-token')).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('revoca toda la familia al cerrar sesión', async () => {
    manager.findOne.mockResolvedValue({
      id: 'token-1',
      userId: activeUser.id,
      familyId: 'family-1',
      tokenHash: 'hash',
      tokenVersion: 2,
      expiresAt: new Date(Date.now() + 60_000),
      revokedAt: null,
      revokedReason: null,
    });

    await service.revokeSession('current-token');

    expect(manager.update).toHaveBeenCalledWith(
      RefreshToken,
      expect.objectContaining({ familyId: 'family-1' }),
      expect.objectContaining({ revokedReason: 'logout' }),
    );
  });

  it('logout es idempotente si el token no existe', async () => {
    manager.findOne.mockResolvedValue(null);

    await expect(service.revokeSession('missing-token')).resolves.toBeUndefined();
    expect(manager.update).not.toHaveBeenCalled();
  });
});
