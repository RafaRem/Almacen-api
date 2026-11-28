import {
  Controller,
  Get,
  Param,
  NotFoundException,
  UseGuards,
} from '@nestjs/common';
import { RecepcionesService } from './recepciones.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { UserModule } from '../common/enums/user-module.enum';

@Controller('recepciones')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequirePermission(UserModule.RECEPTION)
export class RecepcionesController {
  constructor(private readonly recepcionesService: RecepcionesService) {}

  @Get()
  findAll() {
    return this.recepcionesService.findAll();
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    const recepcion = await this.recepcionesService.findOne(id);
    if (!recepcion) throw new NotFoundException(`Recepcion ${id} not found`);
    return recepcion;
  }

  @Get(':id/lotes')
  async findLotes(@Param('id') id: string) {
    const recepcion = await this.recepcionesService.findByIdWithLotes(id);
    if (!recepcion) throw new NotFoundException(`Recepcion ${id} not found`);
    return recepcion;
  }
}
