import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { OrdenesCompraService } from './ordenes-compra.service';
import {
  CreateOrdenCompraDto,
  RecibirOrdenCompraDto,
} from './dto/create-orden-compra.dto';
import { UpdateOrdenCompraDto } from './dto/update-orden-compra.dto';
import { ReabastecerDto } from './dto/reabastecer.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequireAnyPermission } from '../common/decorators/require-permission.decorator';
import { UserModule } from '../common/enums/user-module.enum';

@Controller('ordenes-compra')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class OrdenesCompraController {
  constructor(private readonly ordenesCompraService: OrdenesCompraService) {}

  @Post()
  @RequireAnyPermission([UserModule.PURCHASE_ORDERS, UserModule.RECEPTION])
  create(@Body() createDto: CreateOrdenCompraDto) {
    return this.ordenesCompraService.create(createDto);
  }

  @Post('reabastecer')
  @RequireAnyPermission([UserModule.PURCHASE_ORDERS, UserModule.INVENTORY])
  reabastecer(@Body() dto: ReabastecerDto) {
    return this.ordenesCompraService.reabastecer(dto);
  }

  @Get()
  @RequireAnyPermission([
    UserModule.PURCHASE_ORDERS,
    UserModule.RECEPTION,
    UserModule.INVENTORY,
  ])
  findAll(
    @Query('status') status?: string,
    @Query('proveedorId') proveedorId?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.ordenesCompraService.findAll({
      status,
      proveedorId,
      page,
      limit,
    });
  }

  @Get('borradores')
  @RequireAnyPermission([
    UserModule.PURCHASE_ORDERS,
    UserModule.RECEPTION,
    UserModule.INVENTORY,
  ])
  findBorradores() {
    return this.ordenesCompraService.findBorradores();
  }

  @Get('vinculables')
  @RequireAnyPermission([
    UserModule.PURCHASE_ORDERS,
    UserModule.RECEPTION,
    UserModule.INVENTORY,
  ])
  findVinculables() {
    return this.ordenesCompraService.findVinculables();
  }

  @Get(':id')
  @RequireAnyPermission([
    UserModule.PURCHASE_ORDERS,
    UserModule.RECEPTION,
    UserModule.INVENTORY,
  ])
  findOne(@Param('id') id: string) {
    return this.ordenesCompraService.findOne(id);
  }

  @Patch(':id')
  @RequireAnyPermission([UserModule.PURCHASE_ORDERS, UserModule.RECEPTION])
  update(@Param('id') id: string, @Body() updateDto: UpdateOrdenCompraDto) {
    return this.ordenesCompraService.update(id, updateDto);
  }

  @Post(':id/detalles')
  @RequireAnyPermission([UserModule.PURCHASE_ORDERS, UserModule.RECEPTION])
  addDetalle(
    @Param('id') id: string,
    @Body()
    detalleData: {
      productoId: string;
      cantidad: number;
      presentacionTipo?: 'PIEZA' | 'CAJA';
    },
  ) {
    return this.ordenesCompraService.addDetalle(id, detalleData);
  }

  @Delete(':id/detalles/:detalleId')
  @RequireAnyPermission([UserModule.PURCHASE_ORDERS, UserModule.RECEPTION])
  removeDetalle(
    @Param('id') id: string,
    @Param('detalleId') detalleId: string,
  ) {
    return this.ordenesCompraService.removeDetalle(id, detalleId);
  }

  @Post(':id/recibir')
  @RequireAnyPermission([UserModule.PURCHASE_ORDERS, UserModule.RECEPTION])
  recibir(
    @Param('id') id: string,
    @Body() recibirDto: RecibirOrdenCompraDto,
    @Req() req: any,
  ) {
    return this.ordenesCompraService.recibir(
      id,
      recibirDto,
      req.user?.id || req.user?.sub,
    );
  }

  @Post(':id/cerrar-parcial')
  @RequireAnyPermission([UserModule.PURCHASE_ORDERS, UserModule.RECEPTION])
  cerrarParcial(@Param('id') id: string) {
    return this.ordenesCompraService.cerrarParcial(id);
  }

  @Patch(':id/status')
  @RequireAnyPermission([UserModule.PURCHASE_ORDERS, UserModule.RECEPTION])
  cambiarStatus(@Param('id') id: string, @Body() body: { status: string }) {
    return this.ordenesCompraService.cambiarStatus(id, body.status);
  }

  @Delete(':id')
  @RequireAnyPermission([UserModule.PURCHASE_ORDERS, UserModule.RECEPTION])
  remove(@Param('id') id: string) {
    return this.ordenesCompraService.remove(id);
  }
}
