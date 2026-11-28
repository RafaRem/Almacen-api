import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { UserModule } from '../enums/user-module.enum';
import {
  REQUIRED_ANY_PERMISSIONS_KEY,
  REQUIRED_PERMISSION_KEY,
} from '../decorators/require-permission.decorator';
import { UsersPermissionsService } from '../../users/users-permissions.service';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly usersPermissionsService: UsersPermissionsService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    const requiredAny = this.reflector.getAllAndOverride<UserModule[]>(
      REQUIRED_ANY_PERMISSIONS_KEY,
      targets,
    );
    const requiredModule = this.reflector.getAllAndOverride<UserModule>(
      REQUIRED_PERMISSION_KEY,
      targets,
    );

    const requiredModules = Array.isArray(requiredAny)
      ? requiredAny
      : requiredModule
        ? [requiredModule]
        : [];

    if (requiredModules.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const user = request.user;

    if (!user) {
      throw new ForbiddenException('Usuario no autenticado');
    }

    if (user.tipo === 'admin') {
      return true;
    }

    const permissions =
      await this.usersPermissionsService.getPermissionsForUser(user.id);

    const hasPermission = permissions.some(
      (permission) =>
        permission.canView && requiredModules.includes(permission.module),
    );

    if (!hasPermission) {
      throw new ForbiddenException(
        `Permiso requerido: ${requiredModules.join(' o ')}`,
      );
    }

    return true;
  }
}
