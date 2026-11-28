import { SetMetadata } from '@nestjs/common';
import { UserModule } from '../enums/user-module.enum';

export const REQUIRED_PERMISSION_KEY = 'requiredPermission';
export const REQUIRED_ANY_PERMISSIONS_KEY = 'requiredAnyPermissions';

export const RequirePermission = (module: UserModule) =>
  SetMetadata(REQUIRED_PERMISSION_KEY, module);

export const RequireAnyPermission = (modules: UserModule[]) =>
  SetMetadata(REQUIRED_ANY_PERMISSIONS_KEY, modules);
