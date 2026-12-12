import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { VentasService } from './ventas.service';
import { VentasController } from './ventas.controller';
import { Venta } from './entities/venta.entity';
import { DetalleVenta } from './entities/detalle-venta.entity';
import { DetalleVentaLote } from './entities/detalle-venta-lote.entity';
import { PagoVenta } from './entities/pago-venta.entity';
import { DescuentoVentaDetalle } from '../descuentos/entities/descuento-venta-detalle.entity';
import { ProductosModule } from '../productos/productos.module';
import { LotesModule } from '../lotes/lotes.module';
import { DescuentosModule } from '../descuentos/descuentos.module';
import { InventarioAlmacenModule } from '../inventario-almacen/inventario-almacen.module';
import { InventarioAlmacen } from '../inventario-almacen/entities/inventario-almacen.entity';
import { MovimientosAlmacenModule } from '../movimientos-almacen/movimientos-almacen.module';
import { ConfiguracionesModule } from '../configuraciones/configuraciones.module';
import { ConfiguracionModule } from '../configuracion/configuracion.module';
import { ClientesModule } from '../clientes/clientes.module';
import { EmpresaModule } from '../empresa/empresa.module';
import { CuentasCobrarModule } from '../cuentas-cobrar/cuentas-cobrar.module';
import { CreditosModule } from '../creditos/creditos.module';
import { CuentaPorCobrar } from '../cuentas-cobrar/entities/cuenta-cobrar.entity';
import { CorteCajaModule } from '../corte-caja/corte-caja.module';
import { PreciosLoteModule } from '../precios-lote/precios-lote.module';
import { AuthModule } from '../auth/auth.module';
import { CancelAuthorizationThrottleService } from './services/cancel-authorization-throttle.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Venta,
      DetalleVenta,
      DetalleVentaLote,
      PagoVenta,
      DescuentoVentaDetalle,
      InventarioAlmacen,
      CuentaPorCobrar,
    ]),
    ProductosModule,
    LotesModule,
    DescuentosModule,
    InventarioAlmacenModule,
    MovimientosAlmacenModule,
    ConfiguracionesModule,
    ConfiguracionModule,
    ClientesModule,
    EmpresaModule,
    CuentasCobrarModule,
    CreditosModule,
    CorteCajaModule,
    PreciosLoteModule,
    AuthModule,
  ],
  controllers: [VentasController],
  providers: [VentasService, CancelAuthorizationThrottleService],
  exports: [VentasService],
})
export class VentasModule {}
