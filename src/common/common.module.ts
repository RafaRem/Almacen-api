import { Global, Module } from '@nestjs/common';
import { AdminGuard } from './guards/admin.guard';
import { PermissionsGuard } from './guards/permissions.guard';

@Global()
@Module({
  providers: [PermissionsGuard, AdminGuard],
  exports: [PermissionsGuard, AdminGuard],
})
export class CommonModule {}
