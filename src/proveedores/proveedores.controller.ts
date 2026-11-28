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
import { ProveedoresService } from './proveedores.service';
import { CreateProveedorDto } from './dto/create-proveedor.dto';
import { UpdateProveedorDto } from './dto/update-proveedor.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import {
  RequireAnyPermission,
  RequirePermission,
} from '../common/decorators/require-permission.decorator';
import { UserModule } from '../common/enums/user-module.enum';

@Controller('proveedores')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class ProveedoresController {
  constructor(private readonly proveedoresService: ProveedoresService) {}

  @Post()
  @RequirePermission(UserModule.SUPPLIERS)
  create(@Body() createProveedorDto: CreateProveedorDto) {
    return this.proveedoresService.create(createProveedorDto);
  }

  @Get()
  @RequireAnyPermission([
    UserModule.SUPPLIERS,
    UserModule.PURCHASE_ORDERS,
    UserModule.RECEPTION,
    UserModule.INVENTORY,
  ])
  findAll() {
    return this.proveedoresService.findAll();
  }

  @Get(':id')
  @RequireAnyPermission([
    UserModule.SUPPLIERS,
    UserModule.PURCHASE_ORDERS,
    UserModule.RECEPTION,
    UserModule.INVENTORY,
  ])
  findOne(@Param('id') id: string) {
    return this.proveedoresService.findOne(id);
  }

  @Patch(':id')
  @RequirePermission(UserModule.SUPPLIERS)
  update(
    @Param('id') id: string,
    @Body() updateProveedorDto: UpdateProveedorDto,
  ) {
    return this.proveedoresService.update(id, updateProveedorDto);
  }

  @Delete(':id')
  @RequirePermission(UserModule.SUPPLIERS)
  remove(@Param('id') id: string) {
    return this.proveedoresService.remove(id);
  }
}
