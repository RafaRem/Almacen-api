import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Query,
  Body,
  UseGuards,
  BadRequestException,
  Req,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import {
  RequireAnyPermission,
  RequirePermission,
} from '../common/decorators/require-permission.decorator';
import { UserModule } from '../common/enums/user-module.enum';
import { InventarioAlmacenService } from './inventario-almacen.service';
import { AlmacenTipo } from '../common/enums/almacen-tipo.enum';
import { UpdateInventarioAlmacenDto } from './dto/update-inventario-almacen.dto';
import { TransferirLoteDto } from './dto/transferir-lote.dto';

@Controller('inventario-almacen')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class InventarioAlmacenController {
  constructor(private readonly inventarioService: InventarioAlmacenService) {}

  @Get()
  @RequireAnyPermission([
    UserModule.INVENTORY,
    UserModule.WAREHOUSE,
    UserModule.PUNTO_VENTA,
  ])
  findAll() {
    return this.inventarioService.findAll();
  }

  @Get('almacen/:tipo')
  @RequireAnyPermission([
    UserModule.INVENTORY,
    UserModule.WAREHOUSE,
    UserModule.PUNTO_VENTA,
  ])
  findByAlmacen(@Param('tipo') tipo: string) {
    const tipoMap: Record<string, AlmacenTipo> = {
      BODEGA: AlmacenTipo.RECEPCION,
      RECEPCION: AlmacenTipo.RECEPCION,
      VENTAS: AlmacenTipo.VENTAS,
      MERMAS: AlmacenTipo.MERMAS,
      CADUCADOS: AlmacenTipo.CADUCADOS,
      DONADOS: AlmacenTipo.DONADOS,
      DESTRUCCION: AlmacenTipo.DESTRUCCION,
    };
    const almacenTipo = tipoMap[tipo.toUpperCase()];
    if (almacenTipo === undefined) {
      throw new BadRequestException('Tipo de almacén inválido');
    }
    return this.inventarioService.findByAlmacen(almacenTipo);
  }

  @Get('stock/almacen/:tipo')
  @RequireAnyPermission([
    UserModule.INVENTORY,
    UserModule.WAREHOUSE,
    UserModule.PUNTO_VENTA,
  ])
  getStockPorAlmacen(
    @Param('tipo') tipo: string,
    @Query('soloConStock') soloConStock?: string,
  ) {
    const tipoMap: Record<string, AlmacenTipo> = {
      BODEGA: AlmacenTipo.RECEPCION,
      RECEPCION: AlmacenTipo.RECEPCION,
      VENTAS: AlmacenTipo.VENTAS,
      MERMAS: AlmacenTipo.MERMAS,
      CADUCADOS: AlmacenTipo.CADUCADOS,
      DONADOS: AlmacenTipo.DONADOS,
      DESTRUCCION: AlmacenTipo.DESTRUCCION,
    };
    const almacenTipo = tipoMap[tipo.toUpperCase()];
    if (almacenTipo === undefined) {
      throw new BadRequestException('Tipo de almacén inválido');
    }
    const conStock = soloConStock === '1' || soloConStock === 'true';
    return this.inventarioService.getStockPorAlmacen(almacenTipo, conStock);
  }

  @Get('producto/:productoId')
  @RequireAnyPermission([
    UserModule.INVENTORY,
    UserModule.WAREHOUSE,
    UserModule.PUNTO_VENTA,
  ])
  findByProducto(@Param('productoId') productoId: string) {
    return this.inventarioService.findByProducto(productoId);
  }

  @Get('lote/:loteId')
  @RequireAnyPermission([
    UserModule.INVENTORY,
    UserModule.WAREHOUSE,
    UserModule.PUNTO_VENTA,
  ])
  findByLote(@Param('loteId') loteId: string) {
    return this.inventarioService.findByLote(loteId);
  }

  @Get('producto/:productoId/stock')
  @RequireAnyPermission([
    UserModule.INVENTORY,
    UserModule.WAREHOUSE,
    UserModule.PUNTO_VENTA,
  ])
  getStockProducto(
    @Param('productoId') productoId: string,
    @Query('almacen') almacen?: string,
  ) {
    const almacenTipo = almacen
      ? (parseInt(almacen) as AlmacenTipo)
      : undefined;
    return this.inventarioService.getStockTotal(productoId, almacenTipo);
  }

  @Post('mover')
  @RequireAnyPermission([UserModule.INVENTORY, UserModule.WAREHOUSE])
  moverStock(
    @Body()
    body: {
      productoId: string;
      loteId: string;
      cantidad: number;
      almacenOrigen: number;
      almacenDestino: number;
      observaciones?: string;
      metadata?: {
        turno?: string;
        caja?: string;
        terminalId?: string;
        sessionId?: string;
        origenOperacion?: string;
        referenciaExterna?: string;
      };
    },
    @Req() req: any,
  ) {
    const userId = req.user?.id || req.user?.sub || 'SYSTEM';
    const metadata = body.metadata
      ? {
          turno: body.metadata.turno,
          caja: body.metadata.caja,
          terminalId: body.metadata.terminalId,
          sessionId: body.metadata.sessionId,
          origenOperacion: body.metadata.origenOperacion as any,
          referenciaExterna: body.metadata.referenciaExterna,
        }
      : undefined;
    return this.inventarioService.moverStock(
      body.productoId,
      body.loteId,
      body.cantidad,
      body.almacenOrigen as AlmacenTipo,
      body.almacenDestino as AlmacenTipo,
      userId,
      body.observaciones,
      metadata,
    );
  }

  @Post('mover-batch')
  @RequireAnyPermission([UserModule.INVENTORY, UserModule.WAREHOUSE])
  moverStockBatch(
    @Body()
    body: {
      items: {
        productoId: string;
        loteId: string;
        cantidad: number;
      }[];
      almacenOrigen: number;
      almacenDestino: number;
      observaciones?: string;
      metadata?: {
        turno?: string;
        caja?: string;
        terminalId?: string;
        sessionId?: string;
        origenOperacion?: string;
        referenciaExterna?: string;
        observaciones?: string;
      };
    },
    @Req() req: any,
  ) {
    const userId = req.user?.id || req.user?.sub || 'SYSTEM';
    const metadata = body.metadata
      ? {
          ...body.metadata,
          origenOperacion: body.metadata.origenOperacion as any,
        }
      : undefined;

    return this.inventarioService.moverStockBatch(
      body.items,
      body.almacenOrigen as AlmacenTipo,
      body.almacenDestino as AlmacenTipo,
      userId,
      {
        ...(metadata || {}),
        observaciones: metadata?.observaciones || body.observaciones,
      },
    );
  }

  @Get('capas/:productoId')
  @RequireAnyPermission([
    UserModule.INVENTORY,
    UserModule.WAREHOUSE,
    UserModule.PUNTO_VENTA,
  ])
  getCapasPorProducto(@Param('productoId') productoId: string) {
    return this.inventarioService.getCapasPorProducto(productoId);
  }

  @Get('proximos-a-vencer')
  @RequireAnyPermission([
    UserModule.INVENTORY,
    UserModule.WAREHOUSE,
    UserModule.PUNTO_VENTA,
  ])
  getProximosAVencer(
    @Query('dias') dias?: string,
    @Query('almacenTipo') almacenTipo?: string,
  ) {
    const diasNum = dias ? parseInt(dias, 10) : 60;
    const almacenTipoNum = almacenTipo
      ? (parseInt(almacenTipo, 10) as AlmacenTipo)
      : undefined;
    return this.inventarioService.getProximosAVencer(diasNum, almacenTipoNum);
  }

  @Post('transferir-lote')
  @RequireAnyPermission([UserModule.INVENTORY, UserModule.WAREHOUSE])
  transferirLote(@Body() dto: TransferirLoteDto, @Req() req: any) {
    const userId = req.user?.id || req.user?.sub || 'SYSTEM';
    return this.inventarioService.transferirLote(
      dto.productoId,
      dto.loteOrigenId,
      dto.cantidad,
      dto.almacenTipo,
      dto.tipoDestino,
      userId,
      dto.loteDestinoId,
      dto.nuevoNumeroLote,
      dto.nuevaFechaCaducidad,
    );
  }

  @Post('agregar')
  @RequireAnyPermission([
    UserModule.INVENTORY,
    UserModule.WAREHOUSE,
    UserModule.RECEPTION,
  ])
  agregarStock(
    @Body()
    body: {
      productoId: string;
      loteId: string;
      almacenTipo: number;
      cantidad: number;
      precioUnitarioLote?: number;
    },
  ) {
    return this.inventarioService.agregarStock(
      body.productoId,
      body.loteId,
      body.almacenTipo as AlmacenTipo,
      body.cantidad,
      undefined,
      body.precioUnitarioLote,
    );
  }

  @Patch(':id')
  @RequirePermission(UserModule.INVENTORY)
  async update(
    @Param('id') id: string,
    @Body() updateDto: UpdateInventarioAlmacenDto,
  ) {
    if (
      updateDto.ivaPersonalizado === undefined &&
      updateDto.precioVenta === undefined &&
      updateDto.precioVentaCaja === undefined
    ) {
      throw new BadRequestException(
        'Al menos un campo (ivaPersonalizado, precioVenta o precioVentaCaja) es requerido',
      );
    }
    if (updateDto.ivaPersonalizado !== undefined) {
      await this.inventarioService.updateIvaPersonalizado(
        id,
        updateDto.ivaPersonalizado,
      );
    }
    if (
      updateDto.precioVenta !== undefined ||
      updateDto.precioVentaCaja !== undefined
    ) {
      return this.inventarioService.updatePrecioVenta(
        id,
        updateDto.precioVenta,
        updateDto.precioVentaCaja,
      );
    }
    return { success: true };
  }
}
