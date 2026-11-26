import { Module } from '@nestjs/common';
import { AdminGuard } from './guards/admin.guard';
import { PermissionsGuard } from './guards/permissions.guard';

@Module({
  providers: [PermissionsGuard, AdminGuard],
  exports: [PermissionsGuard, AdminGuard],
})
export class CommonModule {}
