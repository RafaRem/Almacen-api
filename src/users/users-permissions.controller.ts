import {
  Controller,
  Get,
  Put,
  Param,
  Body,
  UseGuards,
  Req,
  ForbiddenException,
} from '@nestjs/common';
import { UsersPermissionsService } from './users-permissions.service';
import { UpdateUserPermissionsDto } from './dto/update-user-permissions.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { AdminGuard } from '../common/guards/admin.guard';

interface PermissionsRequest {
  user?: {
    id?: string;
    tipo?: string;
  };
}

@Controller('users')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class UsersPermissionsController {
  constructor(
    private readonly usersPermissionsService: UsersPermissionsService,
  ) {}

  @Get(':id/permissions')
  async getPermissions(
    @Param('id') id: string,
    @Req() req: PermissionsRequest,
  ) {
    const user = req.user;
    if (!user?.id) {
      throw new ForbiddenException('Usuario no autenticado');
    }
    if (user.tipo !== 'admin' && user.id !== id) {
      throw new ForbiddenException(
        'Solo puedes consultar tus propios permisos',
      );
    }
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
