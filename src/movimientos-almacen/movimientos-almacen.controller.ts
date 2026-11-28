import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  UseGuards,
  Request,
} from '@nestjs/common';
import { MovimientosAlmacenService } from './movimientos-almacen.service';
import { CreateMovimientoAlmacenDto } from './dto/create-movimiento-almacen.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequireAnyPermission } from '../common/decorators/require-permission.decorator';
import { UserModule } from '../common/enums/user-module.enum';

@Controller('movimientos-almacen')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class MovimientosAlmacenController {
  constructor(private readonly movimientosService: MovimientosAlmacenService) {}

  @Post()
  @RequireAnyPermission([UserModule.MOVEMENTS, UserModule.WAREHOUSE])
  create(
    @Body() createMovimientoDto: CreateMovimientoAlmacenDto,
    @Request() req: any,
  ) {
    return this.movimientosService.create(createMovimientoDto, req.user.id);
  }

  @Get()
  @RequireAnyPermission([
    UserModule.MOVEMENTS,
    UserModule.WAREHOUSE,
    UserModule.INVENTORY,
  ])
  findAll() {
    return this.movimientosService.findAll();
  }

  @Get('producto/:productoId')
  @RequireAnyPermission([
    UserModule.MOVEMENTS,
    UserModule.WAREHOUSE,
    UserModule.INVENTORY,
  ])
  findByProducto(@Param('productoId') productoId: string) {
    return this.movimientosService.findByProducto(productoId);
  }

  @Get('almacen/:tipo')
  @RequireAnyPermission([
    UserModule.MOVEMENTS,
    UserModule.WAREHOUSE,
    UserModule.INVENTORY,
  ])
  findByAlmacen(@Param('tipo') tipo: string) {
    return this.movimientosService.findByAlmacen(parseInt(tipo, 10));
  }

  @Get('lote/:loteId')
  @RequireAnyPermission([
    UserModule.MOVEMENTS,
    UserModule.WAREHOUSE,
    UserModule.INVENTORY,
  ])
  findByLote(@Param('loteId') loteId: string) {
    return this.movimientosService.findByLote(loteId);
  }

  @Get(':id')
  @RequireAnyPermission([
    UserModule.MOVEMENTS,
    UserModule.WAREHOUSE,
    UserModule.INVENTORY,
  ])
  findOne(@Param('id') id: string) {
    return this.movimientosService.findOne(id);
  }
}
