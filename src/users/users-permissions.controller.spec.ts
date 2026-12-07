import { ForbiddenException } from '@nestjs/common';
import { UsersPermissionsController } from './users-permissions.controller';
import { UserModule } from '../common/enums/user-module.enum';
import { AdminGuard } from '../common/guards/admin.guard';

describe('UsersPermissionsController', () => {
  const userId = '11111111-1111-4111-8111-111111111111';
  const otherUserId = '22222222-2222-4222-8222-222222222222';
  const permissions = [
    { id: 'perm-1', userId, module: UserModule.PUNTO_VENTA, canView: true },
  ];

  function crearControlador() {
    const service = {
      getPermissionsForUser: jest.fn(async () => permissions),
      setPermissionsForUser: jest.fn(async () => undefined),
    };
    const controller = new UsersPermissionsController(service as any);
    return { controller, service };
  }

  it('permite que un usuario consulte sus propios permisos', async () => {
    const { controller, service } = crearControlador();

    const result = await controller.getPermissions(userId, {
      user: { id: userId, tipo: 'usuario' },
    });

    expect(result).toEqual(permissions);
    expect(service.getPermissionsForUser).toHaveBeenCalledWith(userId);
  });

  it('permite que un admin consulte permisos de otro usuario', async () => {
    const { controller, service } = crearControlador();

    await controller.getPermissions(otherUserId, {
      user: { id: userId, tipo: 'admin' },
    });

    expect(service.getPermissionsForUser).toHaveBeenCalledWith(otherUserId);
  });

  it('rechaza que un usuario consulte permisos de otro usuario', async () => {
    const { controller } = crearControlador();

    await expect(
      controller.getPermissions(otherUserId, {
        user: { id: userId, tipo: 'usuario' },
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rechaza cuando no hay usuario autenticado', async () => {
    const { controller } = crearControlador();

    await expect(
      controller.getPermissions(userId, {}),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('mantiene AdminGuard en la actualización de permisos', () => {
    const guards = Reflect.getMetadata(
      '__guards__',
      UsersPermissionsController.prototype.setPermissions,
    ) as unknown[] | undefined;

    expect(guards).toContain(AdminGuard);
  });
});
