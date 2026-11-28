import { UnauthorizedException } from '@nestjs/common';
import { UserStatusId, UserTipo } from '../../users/entities/user.entity';
import { JwtStrategy } from './jwt.strategy';

describe('JwtStrategy', () => {
  const configService = {
    get: jest.fn().mockReturnValue('test-secret'),
  };
  const usersService = {
    findOne: jest.fn(),
  };

  const buildStrategy = () =>
    new JwtStrategy(configService as never, usersService as never);

  const activeUser = {
    id: 'user-1',
    name: 'Admin',
    email: 'admin@test.com',
    username: 'admin',
    password: 'hash',
    provisionalPassword: null,
    tipo: UserTipo.ADMIN,
    statusId: UserStatusId.ACTIVE,
    tokenVersion: 2,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('acepta un usuario activo con la versión correcta', async () => {
    usersService.findOne.mockResolvedValue(activeUser);

    await expect(
      buildStrategy().validate({
        sub: 'user-1',
        email: 'admin@test.com',
        tipo: 'admin',
        type: 'access',
        ver: 2,
      }),
    ).resolves.toMatchObject({ id: 'user-1' });
  });

  it('rechaza un usuario inactivo', async () => {
    usersService.findOne.mockResolvedValue({
      ...activeUser,
      statusId: UserStatusId.INACTIVE,
    });

    await expect(
      buildStrategy().validate({
        sub: 'user-1',
        email: 'admin@test.com',
        tipo: 'admin',
        type: 'access',
        ver: 2,
      }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('rechaza un token de una versión anterior', async () => {
    usersService.findOne.mockResolvedValue(activeUser);

    await expect(
      buildStrategy().validate({
        sub: 'user-1',
        email: 'admin@test.com',
        tipo: 'admin',
        type: 'access',
        ver: 1,
      }),
    ).rejects.toThrow('Session has been revoked');
  });

  it('rechaza un token que no es de acceso', async () => {
    await expect(
      buildStrategy().validate({
        sub: 'user-1',
        email: 'admin@test.com',
        tipo: 'admin',
        type: 'refresh',
        ver: 2,
      }),
    ).rejects.toThrow('Invalid token type');
  });
});
