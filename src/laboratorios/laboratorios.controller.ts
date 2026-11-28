import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
} from '@nestjs/common';
import { LaboratoriosService } from './laboratorios.service';
import { CreateLaboratorioDto } from './dto/create-laboratorio.dto';
import { UpdateLaboratorioDto } from './dto/update-laboratorio.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import {
  RequireAnyPermission,
  RequirePermission,
} from '../common/decorators/require-permission.decorator';
import { UserModule } from '../common/enums/user-module.enum';

@Controller('laboratorios')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class LaboratoriosController {
  constructor(private readonly laboratoriosService: LaboratoriosService) {}

  @Post()
  @RequirePermission(UserModule.LABORATORIES)
  create(@Body() createLaboratorioDto: CreateLaboratorioDto) {
    return this.laboratoriosService.create(createLaboratorioDto);
  }

  @Get()
  @RequireAnyPermission([
    UserModule.LABORATORIES,
    UserModule.INVENTORY,
    UserModule.RECEPTION,
    UserModule.PURCHASE_ORDERS,
    UserModule.DISCOUNTS,
  ])
  findAll() {
    return this.laboratoriosService.findAll();
  }

  @Get(':id')
  @RequireAnyPermission([
    UserModule.LABORATORIES,
    UserModule.INVENTORY,
    UserModule.RECEPTION,
    UserModule.PURCHASE_ORDERS,
    UserModule.DISCOUNTS,
  ])
  findOne(@Param('id') id: string) {
    return this.laboratoriosService.findOne(id);
  }

  @Patch(':id')
  @RequirePermission(UserModule.LABORATORIES)
  update(
    @Param('id') id: string,
    @Body() updateLaboratorioDto: UpdateLaboratorioDto,
  ) {
    return this.laboratoriosService.update(id, updateLaboratorioDto);
  }

  @Delete(':id')
  @RequirePermission(UserModule.LABORATORIES)
  remove(@Param('id') id: string) {
    return this.laboratoriosService.remove(id);
  }
}
