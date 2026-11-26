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
import { PreviewDescuentoDto } from './dto/preview-descuento.dto';
import { UpdatePagosVentaDto } from './dto/update-pagos-venta.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AdminGuard } from '../common/guards/admin.guard';

@Controller('ventas')
export class VentasController {
  constructor(private readonly ventasService: VentasService) {}

  @Post()
  @UseGuards(JwtAuthGuard)
  create(@Body() createVentaDto: CreateVentaDto, @Request() req: any) {
    return this.ventasService.create(createVentaDto, req.user.id);
  }

  @Get()
  @UseGuards(JwtAuthGuard)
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
  ) {
    const skipNum = skip ? parseInt(skip, 10) : 0;
    const takeNum = take ? parseInt(take, 10) : undefined;
    return this.ventasService.findAll(skipNum, takeNum, {
      fechaFrom,
      fechaTo,
      clienteId,
      statusId,
      usuarioId,
      metodoPago,
      folio,
      facturaStatusId,
    });
  }

  @Post('preview-descuento')
  @UseGuards(JwtAuthGuard)
  previewDescuento(@Body() dto: PreviewDescuentoDto) {
    return this.ventasService.previewDescuento(dto.productos, dto.clienteId);
  }

  @Get('folio/:folio')
  @UseGuards(JwtAuthGuard)
  findByFolio(@Param('folio') folio: string) {
    return this.ventasService.findByFolio(parseInt(folio, 10));
  }

  @Get('folio/:folio/user/:userId')
  @UseGuards(JwtAuthGuard)
  findByFolioAndUserId(
    @Param('folio') folio: string,
    @Param('userId') userId: string,
    @Query('fechaFrom') fechaFrom?: string,
    @Query('fechaTo') fechaTo?: string,
  ) {
    return this.ventasService.findByFolioAndUserId(
      parseInt(folio, 10),
      userId,
      fechaFrom,
      fechaTo,
    );
  }

  @Get('resumen')
  @UseGuards(JwtAuthGuard)
  resumen(
    @Query('fechaFrom') fechaFrom?: string,
    @Query('fechaTo') fechaTo?: string,
    @Query('clienteId') clienteId?: string,
    @Query('statusId') statusId?: string,
    @Query('usuarioId') usuarioId?: string,
    @Query('metodoPago') metodoPago?: string,
  ) {
    return this.ventasService.findResumen({
      fechaFrom,
      fechaTo,
      clienteId,
      statusId,
      usuarioId,
      metodoPago,
    });
  }

  @Get(':id/ticket-data')
  @UseGuards(JwtAuthGuard)
  getTicketData(@Param('id') id: string) {
    return this.ventasService.getTicketData(id);
  }

  @Get(':id/pago-editable')
  @UseGuards(JwtAuthGuard)
  getPagoEditable(@Param('id') id: string, @Request() req) {
    if (req.user?.tipo !== 'admin') {
      throw new ForbiddenException(
        'Solo un administrador puede corregir el pago de una venta',
      );
    }
    return this.ventasService.getPagoEditable(id, req.user);
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard)
  findOne(@Param('id') id: string) {
    return this.ventasService.findOne(id);
  }

  @Patch(':id/metodo-pago')
  @UseGuards(JwtAuthGuard)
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
  cancel(@Param('id') id: string, @Request() req) {
    return this.ventasService.cancel(id, req.user, 'Cancelación manual');
  }
}
