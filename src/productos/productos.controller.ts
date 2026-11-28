import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Query,
  UseGuards,
  Req,
} from '@nestjs/common';
import { ProductosService } from './productos.service';
import { CreateProductoDto } from './dto/create-producto.dto';
import { CreateProductoConStockDto } from './dto/create-producto-con-stock.dto';
import { UpdateProductoDto } from './dto/update-producto.dto';
import {
  EmpaqueConvertirDto,
  EmpaqueFactorDto,
  EmpaqueLoteFactorDto,
  EmpaquePreviewDto,
} from './dto/empaque.dto';
import { UpdatePresentacionAliasDto } from './dto/update-presentacion-alias.dto';
import { PresentacionesService } from './presentaciones.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import {
  RequireAnyPermission,
  RequirePermission,
} from '../common/decorators/require-permission.decorator';
import { UserModule } from '../common/enums/user-module.enum';

@Controller('productos')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class ProductosController {
  constructor(
    private readonly productosService: ProductosService,
    private readonly presentacionesService: PresentacionesService,
  ) {}

  @Post()
  @RequirePermission(UserModule.INVENTORY)
  create(@Body() createProductoDto: CreateProductoDto) {
    return this.productosService.create(createProductoDto);
  }

  @Post('con-stock')
  @RequirePermission(UserModule.INVENTORY)
  createConStock(@Body() dto: CreateProductoConStockDto, @Req() req) {
    return this.productosService.createConStock(dto, req.user?.id);
  }

  @Post('check-existence')
  @RequireAnyPermission([
    UserModule.INVENTORY,
    UserModule.PUNTO_VENTA,
    UserModule.PURCHASE_ORDERS,
    UserModule.RECEPTION,
    UserModule.DISCOUNTS,
    UserModule.BATCHES,
    UserModule.LABORATORIES,
  ])
  checkExistence(@Body() body: { codigosBarras: string[] }) {
    return this.productosService.checkExistence(body.codigosBarras);
  }

  @Get()
  @RequireAnyPermission([
    UserModule.INVENTORY,
    UserModule.PUNTO_VENTA,
    UserModule.PURCHASE_ORDERS,
    UserModule.RECEPTION,
    UserModule.DISCOUNTS,
    UserModule.BATCHES,
    UserModule.LABORATORIES,
  ])
  findAll() {
    return this.productosService.findAll();
  }

  @Get('empaques/pendientes')
  @RequireAnyPermission([UserModule.INVENTORY, UserModule.BATCHES])
  findEmpaquesPendientes(
    @Query('search') search?: string,
    @Query('estado') estado?: string,
  ) {
    return this.presentacionesService.findPendientes(search, estado);
  }

  @Patch(':id/empaque/factor')
  @RequirePermission(UserModule.INVENTORY)
  saveEmpaqueFactor(@Param('id') id: string, @Body() dto: EmpaqueFactorDto) {
    return this.presentacionesService.saveFactor(id, dto.piezasPorCaja);
  }

  @Patch(':id/empaque/lotes/:loteId/factor')
  @RequirePermission(UserModule.INVENTORY)
  saveLoteFactor(
    @Param('id') id: string,
    @Param('loteId') loteId: string,
    @Body() dto: EmpaqueLoteFactorDto,
  ) {
    return this.presentacionesService.updateLoteFactor(
      id,
      loteId,
      dto.piezasPorCaja,
      dto.precioVentaCaja,
      dto.precioVentaPieza,
    );
  }

  @Post(':id/empaque/preview')
  @RequireAnyPermission([UserModule.INVENTORY, UserModule.BATCHES])
  previewEmpaque(@Param('id') id: string, @Body() dto: EmpaquePreviewDto) {
    return this.presentacionesService.preview(id, dto);
  }

  @Post(':id/empaque/convertir')
  @RequirePermission(UserModule.INVENTORY)
  convertirEmpaque(
    @Param('id') id: string,
    @Body() dto: EmpaqueConvertirDto,
    @Req() req: any,
  ) {
    return this.presentacionesService.convertir(
      id,
      dto,
      req.user?.id || req.user?.sub || 'SYSTEM',
    );
  }

  @Get('buscar')
  @RequireAnyPermission([
    UserModule.INVENTORY,
    UserModule.PUNTO_VENTA,
    UserModule.PURCHASE_ORDERS,
    UserModule.RECEPTION,
    UserModule.DISCOUNTS,
    UserModule.BATCHES,
    UserModule.LABORATORIES,
  ])
  findByNombre(@Query('q') nombre: string) {
    return this.productosService.findByNombre(nombre);
  }

  @Get('presentacion-codigo/:codigo')
  @RequireAnyPermission([
    UserModule.INVENTORY,
    UserModule.PUNTO_VENTA,
    UserModule.PURCHASE_ORDERS,
    UserModule.RECEPTION,
    UserModule.DISCOUNTS,
    UserModule.BATCHES,
    UserModule.LABORATORIES,
  ])
  findByPresentacionCodigo(@Param('codigo') codigo: string) {
    return this.presentacionesService.findByCodigoBarras(codigo);
  }

  @Get('codigo/:codigo')
  @RequireAnyPermission([
    UserModule.INVENTORY,
    UserModule.PUNTO_VENTA,
    UserModule.PURCHASE_ORDERS,
    UserModule.RECEPTION,
    UserModule.DISCOUNTS,
    UserModule.BATCHES,
    UserModule.LABORATORIES,
  ])
  findByCodigoBarras(@Param('codigo') codigo: string) {
    return this.productosService.findByCodigoBarras(codigo);
  }

  @Get(':id')
  @RequireAnyPermission([
    UserModule.INVENTORY,
    UserModule.PUNTO_VENTA,
    UserModule.PURCHASE_ORDERS,
    UserModule.RECEPTION,
    UserModule.DISCOUNTS,
    UserModule.BATCHES,
    UserModule.LABORATORIES,
  ])
  findOne(@Param('id') id: string) {
    return this.productosService.findOne(id);
  }

  @Patch(':id/presentaciones/alias')
  @RequirePermission(UserModule.INVENTORY)
  updatePresentationAliases(
    @Param('id') id: string,
    @Body() dto: UpdatePresentacionAliasDto,
  ) {
    return this.presentacionesService.updateAliases(id, dto.presentaciones);
  }

  @Patch(':id')
  @RequirePermission(UserModule.INVENTORY)
  update(
    @Param('id') id: string,
    @Body() updateProductoDto: UpdateProductoDto,
  ) {
    return this.productosService.update(id, updateProductoDto);
  }

  @Delete(':id')
  @RequirePermission(UserModule.INVENTORY)
  remove(@Param('id') id: string) {
    return this.productosService.remove(id);
  }
}
