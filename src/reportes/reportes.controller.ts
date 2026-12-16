import {
  Controller,
  Get,
  Query,
  Param,
  Request,
  UseGuards,
} from '@nestjs/common';
import {
  ReportesService,
  VentasPorClienteFilters,
  VentasMensualesFilters,
  KardexInventarioFilters,
  ResumenClientesFilters,
} from './reportes.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { UserModule } from '../common/enums/user-module.enum';

@Controller('reportes')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequirePermission(UserModule.REPORTS)
export class ReportesController {
  constructor(private readonly reportesService: ReportesService) {}

  private getUsuarioId(req: any): string | undefined {
    return req?.user?.tipo === 'admin' ? undefined : req?.user?.id;
  }

  private puedeVerUtilidad(req: any): boolean {
    return req?.user?.tipo === 'admin';
  }

  @Get('ventas-por-cliente')
  async getVentasPorCliente(
    @Query('clienteNombre') clienteNombre: string,
    @Query('fechaFrom') fechaFrom: string,
    @Query('fechaTo') fechaTo: string,
    @Query('productoNombre') productoNombre: string,
    @Request() req: any,
  ) {
    const data = await this.reportesService.getVentasPorCliente({
      clienteNombre,
      fechaFrom,
      fechaTo,
      productoNombre,
      usuarioId: this.getUsuarioId(req),
    });
    return this.puedeVerUtilidad(req)
      ? data
      : data.map(({ utilidad, utilidadBruta, ...rest }) => rest);
  }

  @Get('ventas-mensuales')
  getVentasMensuales(
    @Query('year') year: string | undefined,
    @Request() req: any,
  ) {
    return this.reportesService.getVentasMensuales({
      year: year ? parseInt(year, 10) : undefined,
      usuarioId: this.getUsuarioId(req),
    });
  }

  @Get('resumen-clientes')
  getResumenClientes(
    @Query('fechaFrom') fechaFrom: string,
    @Query('fechaTo') fechaTo: string,
    @Query('clienteNombre') clienteNombre: string,
    @Query('categoriaClienteId') categoriaClienteId: string,
    @Query('rfc') rfc: string,
    @Query('diasInactividad') diasInactividad: string,
    @Request() req: any,
  ) {
    return this.reportesService.getResumenClientes({
      fechaFrom,
      fechaTo,
      clienteNombre,
      categoriaClienteId,
      rfc,
      diasInactividad: diasInactividad ? parseInt(diasInactividad, 10) : 90,
      usuarioId: this.getUsuarioId(req),
    } as ResumenClientesFilters);
  }

  @Get('kardex-inventario')
  getKardexInventario(
    @Query('productoNombre') productoNombre: string,
    @Query('folioVenta') folioVenta: string,
    @Query('fechaFrom') fechaFrom: string,
    @Query('fechaTo') fechaTo: string,
    @Request() req: any,
  ) {
    return this.reportesService.getKardexInventario({
      productoNombre,
      folioVenta,
      fechaFrom,
      fechaTo,
      usuarioId: this.getUsuarioId(req),
    });
  }

  @Get('kardex-inventario/detalle/:productoId')
  async getKardexDetalleProducto(
    @Param('productoId') productoId: string,
    @Query('fechaFrom') fechaFrom: string,
    @Query('fechaTo') fechaTo: string,
    @Request() req: any,
  ) {
    const data = await this.reportesService.getKardexDetalleProducto(
      productoId,
      fechaFrom,
      fechaTo,
      this.getUsuarioId(req),
    );
    if (!data || this.puedeVerUtilidad(req)) return data;
    return {
      ...data,
      trazabilidad: (data.trazabilidad || []).map(
        ({ utilidad, utilidadBruta, ...rest }: any) => rest,
      ),
    };
  }

  @Get('proximos-caducar')
  getProductosProximosCaducar(@Query('meses') meses: string) {
    return this.reportesService.getProductosProximosCaducar(
      meses ? parseInt(meses, 10) : 6,
    );
  }

  @Get('alertas-vigencia')
  @RequirePermission(UserModule.DOCUMENTS)
  getAlertasVigencia(@Query('dias') dias: string) {
    return this.reportesService.getAlertasVigencia(
      dias ? parseInt(dias, 10) : 60,
    );
  }

  @Get('stock-minimo')
  getStockMinimo() {
    return this.reportesService.getStockMinimo();
  }

  @Get('caducados')
  getProductosCaducados() {
    return this.reportesService.getProductosCaducados();
  }
}
