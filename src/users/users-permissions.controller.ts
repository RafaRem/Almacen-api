import { Controller, Get, Put, Param, Body, UseGuards } from '@nestjs/common';
import { UsersPermissionsService } from './users-permissions.service';
import { UpdateUserPermissionsDto } from './dto/update-user-permissions.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { UserModule } from '../common/enums/user-module.enum';
import { AdminGuard } from '../common/guards/admin.guard';

@Controller('users')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequirePermission(UserModule.SETTINGS)
export class UsersPermissionsController {
  constructor(
    private readonly usersPermissionsService: UsersPermissionsService,
  ) {}

  @Get(':id/permissions')
  async getPermissions(@Param('id') id: string) {
    return this.usersPermissionsService.getPermissionsForUser(id);
  }

  @Put(':id/permissions')
  @UseGuards(AdminGuard)
  async setPermissions(
    @Param('id') id: string,
    @Body() updatePermissionsDto: UpdateUserPermissionsDto,
  ) {
    await this.usersPermissionsService.setPermissionsForUser(
      id,
      updatePermissionsDto.modules || [],
    );
    return this.usersPermissionsService.getPermissionsForUser(id);
  }
}
