import { Controller, Get, UseGuards, Request } from '@nestjs/common';
import { DashboardService } from './dashboard.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequireAnyPermission } from '../common/decorators/require-permission.decorator';
import { UserModule } from '../common/enums/user-module.enum';

@Controller('dashboard')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequireAnyPermission([UserModule.DASHBOARD, UserModule.PUNTO_VENTA])
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get()
  getSummary(@Request() req) {
    return this.dashboardService.getSummary(req.user);
  }
}
