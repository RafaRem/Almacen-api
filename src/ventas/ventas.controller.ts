import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Query,
  UseGuards,
  Request,
  ForbiddenException,
} from '@nestjs/common';
import { VentasService } from './ventas.service';
import { CreateVentaDto } from './dto/create-venta.dto';
import { CancelarVentaAutorizadaDto } from './dto/cancelar-venta-autorizada.dto';
import { CancelarVentaDto } from './dto/cancelar-venta.dto';
import { PreviewDescuentoDto } from './dto/preview-descuento.dto';
import { UpdatePagosVentaDto } from './dto/update-pagos-venta.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AdminGuard } from '../common/guards/admin.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { UserModule } from '../common/enums/user-module.enum';

@Controller('ventas')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequirePermission(UserModule.PUNTO_VENTA)
export class VentasController {
  constructor(private readonly ventasService: VentasService) {}

  @Post()
  create(@Body() createVentaDto: CreateVentaDto, @Request() req: any) {
    return this.ventasService.create(createVentaDto, req.user.id);
  }

  @Get()
  findAll(
    @Query('skip') skip?: string,
    @Query('take') take?: string,
    @Query('fechaFrom') fechaFrom?: string,
    @Query('fechaTo') fechaTo?: string,
    @Query('clienteId') clienteId?: string,
    @Query('statusId') statusId?: string,
    @Query('usuarioId') usuarioId?: string,
    @Query('metodoPago') metodoPago?: string,
    @Query('folio') folio?: string,
    @Query('facturaStatusId') facturaStatusId?: string,
    @Request() req?: any,
  ) {
    const skipNum = skip ? parseInt(skip, 10) : 0;
    const takeNum = take ? parseInt(take, 10) : undefined;
    return this.ventasService.findAll(
      skipNum,
      takeNum,
      {
        fechaFrom,
        fechaTo,
        clienteId,
        statusId,
        usuarioId,
        metodoPago,
        folio,
        facturaStatusId,
      },
      req?.user,
    );
  }

  @Post('preview-descuento')
  previewDescuento(@Body() dto: PreviewDescuentoDto) {
    return this.ventasService.previewDescuento(dto.productos, dto.clienteId);
  }

  @Get('folio/:folio')
  findByFolio(@Param('folio') folio: string, @Request() req: any) {
    return this.ventasService.findByFolio(parseInt(folio, 10), req.user);
  }

  @Get('folio/:folio/user/:userId')
  findByFolioAndUserId(
    @Param('folio') folio: string,
    @Param('userId') userId: string,
    @Query('fechaFrom') fechaFrom?: string,
    @Query('fechaTo') fechaTo?: string,
    @Request() req?: any,
  ) {
    return this.ventasService.findByFolioAndUserId(
      parseInt(folio, 10),
      userId,
      fechaFrom,
      fechaTo,
      req?.user,
    );
  }

  @Get('resumen')
  resumen(
    @Query('fechaFrom') fechaFrom?: string,
    @Query('fechaTo') fechaTo?: string,
    @Query('clienteId') clienteId?: string,
    @Query('statusId') statusId?: string,
    @Query('usuarioId') usuarioId?: string,
    @Query('metodoPago') metodoPago?: string,
    @Request() req?: any,
  ) {
    return this.ventasService.findResumen(
      {
        fechaFrom,
        fechaTo,
        clienteId,
        statusId,
        usuarioId,
        metodoPago,
      },
      req?.user,
    );
  }

  @Get(':id/ticket-data')
  getTicketData(@Param('id') id: string, @Request() req: any) {
    return this.ventasService.getTicketData(id, req.user);
  }

  @Get(':id/pago-editable')
  getPagoEditable(@Param('id') id: string, @Request() req) {
    if (req.user?.tipo !== 'admin') {
      throw new ForbiddenException(
        'Solo un administrador puede corregir el pago de una venta',
      );
    }
    return this.ventasService.getPagoEditable(id, req.user);
  }

  @Get(':id')
  findOne(@Param('id') id: string, @Request() req: any) {
    return this.ventasService.findOne(id, req.user);
  }

  @Patch(':id/metodo-pago')
  updateMetodoPago(
    @Param('id') id: string,
    @Body() dto: UpdatePagosVentaDto,
    @Request() req,
  ) {
    if (req.user?.tipo !== 'admin') {
      throw new ForbiddenException(
        'Solo un administrador puede corregir el pago de una venta',
      );
    }
    return this.ventasService.updatePagosVenta(id, dto, req.user);
  }

  @Patch(':id/cancelar')
  @UseGuards(JwtAuthGuard, AdminGuard)
  cancel(
    @Param('id') id: string,
    @Body() dto: CancelarVentaDto = {},
    @Request() req,
  ) {
    return this.ventasService.cancel(
      id,
      req.user,
      dto.motivo || 'Cancelación manual',
    );
  }

  @Patch(':id/cancelar-autorizado')
  cancelarAutorizado(
    @Param('id') id: string,
    @Body() dto: CancelarVentaAutorizadaDto,
    @Request() req,
  ) {
    return this.ventasService.cancelarConAutorizacion(
      id,
      dto,
      req.user,
      req.ip,
    );
  }
}
