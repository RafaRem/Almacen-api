import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, DataSource, EntityManager } from 'typeorm';
import { Venta } from './entities/venta.entity';
import { DetalleVenta } from './entities/detalle-venta.entity';
import { PagoVenta } from './entities/pago-venta.entity';
import { DescuentoVentaDetalle } from '../descuentos/entities/descuento-venta-detalle.entity';
import { DetalleVentaLote } from './entities/detalle-venta-lote.entity';
import { CreateVentaDto } from './dto/create-venta.dto';
import { CancelarVentaAutorizadaDto } from './dto/cancelar-venta-autorizada.dto';
import { resolverFactorLinea, validarFactorLotes } from './utils/venta-factor';
import { UpdatePagosVentaDto } from './dto/update-pagos-venta.dto';
import { Factura, FacturaStatus } from '../facturas/entities/factura.entity';
import { ProductosService } from '../productos/productos.service';
import { PresentacionesService } from '../productos/presentaciones.service';
import { PreciosLoteService } from '../precios-lote/precios-lote.service';
import { LotesService } from '../lotes/lotes.service';
import { DescuentosService } from '../descuentos/descuentos.service';
import { InventarioAlmacenService } from '../inventario-almacen/inventario-almacen.service';
import { InventarioAlmacen } from '../inventario-almacen/entities/inventario-almacen.entity';
import { MovimientosAlmacenService } from '../movimientos-almacen/movimientos-almacen.service';
import { AlmacenTipo } from '../common/enums/almacen-tipo.enum';
import { MetodoPago } from '../common/enums/metodo-pago.enum';
import { CuentasCobrarService } from '../cuentas-cobrar/cuentas-cobrar.service';
import { CreditosService } from '../creditos/creditos.service';
import { FormaPago } from '../common/enums/forma-pago.enum';
import { ConfiguracionesService } from '../configuraciones/configuraciones.service';
import { ConfiguracionService } from '../configuracion/configuracion.service';
import { ClientesService } from '../clientes/clientes.service';
import { EmpresaService } from '../empresa/empresa.service';
import { MovimientoAlmacen } from '../movimientos-almacen/entities/movimiento-almacen.entity';
import {
  CuentaPorCobrar,
  StatusCuentaCobrar,
} from '../cuentas-cobrar/entities/cuenta-cobrar.entity';
import { TipoMovimiento, OrigenOperacion } from '../common/constants';
import { parseDate } from '../common/utils/date-utils';
import { CorteCajaService } from '../corte-caja/corte-caja.service';
import { AuthService } from '../auth/auth.service';
import { UserStatusId, UserTipo } from '../users/entities/user.entity';
import { CancelAuthorizationThrottleService } from './services/cancel-authorization-throttle.service';
import {
  DescuentoInfoEntry,
  PreviewDescuentoResult,
  PreviewProductoDescuento,
} from '../descuentos/types/descuento.types';

type CancelacionActor = {
  id?: string;
  tipo?: string;
  name?: string;
  email?: string;
};

type CancelacionOptions = {
  solicitante: CancelacionActor;
  autorizador: CancelacionActor;
  motivo: string;
  validarPropietario: boolean;
};

@Injectable()
export class VentasService {
  constructor(
    @InjectRepository(Venta)
    private ventasRepository: Repository<Venta>,
    @InjectRepository(DetalleVenta)
    private detallesRepository: Repository<DetalleVenta>,
    @InjectRepository(PagoVenta)
    private pagosRepository: Repository<PagoVenta>,
    @InjectRepository(DescuentoVentaDetalle)
    private descuentosVentaDetalleRepository: Repository<DescuentoVentaDetalle>,
    @InjectRepository(InventarioAlmacen)
    private inventarioAlmacenRepository: Repository<InventarioAlmacen>,
    private productosService: ProductosService,
    private presentacionesService: PresentacionesService,
    private preciosLoteService: PreciosLoteService,
    private lotesService: LotesService,
    private descuentosService: DescuentosService,
    private inventarioAlmacenService: InventarioAlmacenService,
    private movimientosAlmacenService: MovimientosAlmacenService,
    private configuracionesService: ConfiguracionesService,
    private configuracionService: ConfiguracionService,
    private clientesService: ClientesService,
    private empresaService: EmpresaService,
    private cuentasCobrarService: CuentasCobrarService,
    private creditosService: CreditosService,
    private corteCajaService: CorteCajaService,
    private authService: AuthService,
    private cancelAuthThrottle: CancelAuthorizationThrottleService,
    private dataSource: DataSource,
  ) {
    this.logger = new Logger(VentasService.name);
  }

  private readonly logger: Logger;

  private async getIvaRate(): Promise<number> {
    return (await this.configuracionesService.getIvaGlobal()) / 100;
  }

  private resolverIvaTasa(
    inventario:
      | {
          ivaPersonalizado?: number | string | null;
          ivaCfdi?: number | string | null;
        }
      | null
      | undefined,
    ivaGlobalRate: number,
  ): number {
    const tasaConfigurada =
      inventario?.ivaPersonalizado ?? inventario?.ivaCfdi ?? null;
    if (tasaConfigurada === null || tasaConfigurada === undefined) {
      return this.round2(ivaGlobalRate * 100);
    }
    const tasa = Number(tasaConfigurada);
    return Number.isFinite(tasa) ? this.round2(tasa) : 0;
  }

  private async getNextFolio(): Promise<number> {
    try {
      const result = await this.ventasRepository.query(
        `SELECT nextval('ventas_folio_seq') AS folio`,
      );
      return Number(result[0].folio);
    } catch {
      const result = await this.ventasRepository.query(
        `SELECT COALESCE(MAX(folio), 0) + 1 AS folio FROM ventas`,
      );
      return Number(result[0].folio);
    }
  }

  async create(
    createVentaDto: CreateVentaDto,
    usuarioId: string,
  ): Promise<any> {
    if (!createVentaDto.productos || createVentaDto.productos.length === 0) {
      throw new Error('La venta debe tener al menos un producto');
    }

    return this.dataSource.transaction(async (manager) => {
      this.logger.log(
        `Venta create: ${createVentaDto.productos.length} producto(s)`,
      );

      let subtotal = 0;
      let descuentoTotal = 0;
      let ivaTotal = 0;
      const detalles: Partial<DetalleVenta>[] = [];
      const movimientosLotes: {
        productoId: string;
        loteId: string;
        numeroLote: string;
        cantidad: number;
        movimientoId: string;
        detalleIndex: number;
        precioUnitario?: number | null;
        costoUnitario?: number | null;
        factorUnidades?: number | null;
        ivaTasa?: number | null;
      }[] = [];
      const descuentosInfo: DescuentoInfoEntry[] = [];
      const lineasInfo: {
        presentacionId: string | null;
        presentacionAlias: string | null;
        tipoPresentacion: string | null;
        factorUnidades: number;
        cantidadBase: number;
      }[] = [];
      const cantidadTotalPorProducto = new Map<string, number>();
      for (const productoVenta of createVentaDto.productos) {
        const presentacion = productoVenta.presentacionId
          ? await this.presentacionesService.resolve(
              productoVenta.productoId,
              productoVenta.presentacionId,
            )
          : await this.presentacionesService.findDefault(
              productoVenta.productoId,
            );
        const tipoPresentacion = presentacion?.tipo || null;
        const factorUnidades = resolverFactorLinea({
          tipoPresentacion,
          factorPresentacion: presentacion?.factorUnidades,
          factorSolicitado: productoVenta.factorUnidades,
        });
        const cantidadBase =
          Number(productoVenta.cantidad || 0) * factorUnidades;
        lineasInfo.push({
          presentacionId: presentacion?.id || null,
          presentacionAlias: presentacion?.alias?.trim() || null,
          tipoPresentacion,
          factorUnidades,
          cantidadBase,
        });
        cantidadTotalPorProducto.set(
          productoVenta.productoId,
          (cantidadTotalPorProducto.get(productoVenta.productoId) || 0) +
            cantidadBase,
        );
      }
      const descuentosCalculadosPorProducto = new Map<string, any>();
      const ivaRate = await this.getIvaRate();

      let categoriaClienteId: string | undefined;
      let clienteClase: string | undefined;
      if (createVentaDto.clienteId) {
        try {
          const cliente = await this.clientesService.findOne(
            createVentaDto.clienteId,
          );
          categoriaClienteId = cliente?.categoriaClienteId;
          clienteClase = cliente?.clase;
        } catch {
          this.logger.error('Error fetching cliente en create');
        }
      }

      for (const [
        detalleIndex,
        productoVenta,
      ] of createVentaDto.productos.entries()) {
        if (productoVenta.cantidad == null || productoVenta.cantidad <= 0) {
          throw new BadRequestException(
            `Cantidad debe ser mayor a 0 para producto ${productoVenta.productoId}`,
          );
        }

        const lineaInfo = lineasInfo[detalleIndex];
        const factorUnidades = lineaInfo.factorUnidades;
        const cantidadBase = lineaInfo.cantidadBase;
        const presentacionId = lineaInfo.presentacionId;
        const presentacionAlias = lineaInfo.presentacionAlias;
        const tipoPresentacion = lineaInfo.tipoPresentacion;

        const producto = await this.productosService.findOne(
          productoVenta.productoId,
        );

        if (!producto) {
          throw new BadRequestException(
            `Producto ${productoVenta.productoId} no encontrado`,
          );
        }

        if (
          clienteClase === 'B' &&
          producto.clasesPermitidas &&
          producto.clasesPermitidas.length > 0
        ) {
          if (!producto.clasesPermitidas.includes('B')) {
            throw new BadRequestException(
              `Producto "${producto.nombre}" no disponible para clientes clase B`,
            );
          }
        }

        const inventarioProducto =
          await this.inventarioAlmacenService.findByProductoId(
            productoVenta.productoId,
          );
        const lotesSeleccionados = productoVenta.lotes?.length
          ? productoVenta.lotes
          : null;
        const tieneLotesSeleccionados = lotesSeleccionados !== null;

        let resultadoFEPU;
        if (lotesSeleccionados) {
          const totalLotes = lotesSeleccionados.reduce(
            (sum, lote) => sum + Number(lote.cantidad || 0),
            0,
          );
          if (totalLotes !== cantidadBase) {
            throw new BadRequestException(
              `La suma de lotes (${totalLotes}) no coincide con la cantidad base del producto (${cantidadBase})`,
            );
          }
          const loteIds = lotesSeleccionados.map((lote) => lote.loteId);
          if (new Set(loteIds).size !== loteIds.length) {
            throw new BadRequestException(
              `El producto ${productoVenta.productoId} tiene lotes duplicados en la misma línea`,
            );
          }
          resultadoFEPU =
            await this.inventarioAlmacenService.reducirStockLotesSeleccionados(
              productoVenta.productoId,
              lotesSeleccionados,
              AlmacenTipo.VENTAS,
              usuarioId,
              tipoPresentacion === 'CAJA' || factorUnidades > 1
                ? { factorRequerido: factorUnidades }
                : undefined,
              manager,
            );
        } else {
          resultadoFEPU = await this.inventarioAlmacenService.reducirStockFIFO(
            productoVenta.productoId,
            cantidadBase,
            AlmacenTipo.VENTAS,
            usuarioId,
            tipoPresentacion === 'CAJA' || factorUnidades > 1
              ? { factorRequerido: factorUnidades }
              : undefined,
            manager,
          );
        }

        if (!resultadoFEPU.success) {
          throw new BadRequestException(resultadoFEPU.message);
        }

        validarFactorLotes({
          tipoPresentacion,
          factorLinea: factorUnidades,
          lotes: resultadoFEPU.lotsUsed,
        });

        for (const loteInfo of resultadoFEPU.lotsUsed) {
          movimientosLotes.push({
            productoId: productoVenta.productoId,
            loteId: loteInfo.loteId,
            numeroLote: loteInfo.numeroLote,
            cantidad: loteInfo.cantidad,
            movimientoId: resultadoFEPU.movimientoId!,
            detalleIndex,
            costoUnitario: Number(loteInfo.costoUnitario) || 0,
          });
        }

        const preciosPorLote = await Promise.all(
          resultadoFEPU.lotsUsed.map(async (lote) => ({
            loteId: lote.loteId,
            cantidad: lote.cantidad,
            precio:
              (presentacionId
                ? await this.preciosLoteService.getPrecio(
                    lote.loteId,
                    presentacionId,
                  )
                : null) ??
              (tipoPresentacion === 'CAJA' || factorUnidades > 1
                ? (lote.precioVentaCaja ?? null)
                : (lote.precio ?? null)),
          })),
        );
        const preciosFaltantes = preciosPorLote.filter(
          (lote) => lote.precio == null || Number(lote.precio) <= 0,
        );
        if (preciosFaltantes.length > 0) {
          throw new BadRequestException(
            tipoPresentacion === 'CAJA' || factorUnidades > 1
              ? `Precio de caja pendiente de asignar para ${producto.nombre}`
              : `Precio individual pendiente de asignar para ${producto.nombre}`,
          );
        }
        const totalPrecioPresentacion = preciosPorLote.reduce(
          (sum, lote) =>
            sum +
            (tipoPresentacion === 'CAJA' || factorUnidades > 1
              ? Number(lote.precio) * (lote.cantidad / factorUnidades)
              : Number(lote.precio) * lote.cantidad),
          0,
        );
        const totalCosto = resultadoFEPU.lotsUsed.reduce(
          (sum, l) => sum + l.costoUnitario * l.cantidad,
          0,
        );
        const cantidades = resultadoFEPU.lotsUsed.reduce(
          (sum, l) => sum + l.cantidad,
          0,
        );
        const cantidadPresentacion = Number(productoVenta.cantidad) || 0;
        const precioVentaBase =
          cantidadBase > 0 ? totalPrecioPresentacion / cantidadBase : 0;
        const precioUnitario =
          cantidadPresentacion > 0
            ? totalPrecioPresentacion / cantidadPresentacion
            : 0;
        const costoUnitario =
          cantidadPresentacion > 0 ? totalCosto / cantidadPresentacion : 0;
        const importeBruto = totalPrecioPresentacion;

        const fechaCaducidad = parseDate(
          inventarioProducto?.lote?.fechaCaducidad,
        );

        let descuentoLinea = 0;

        if (createVentaDto.descuentosPreview) {
          const cantidadTotalProducto =
            cantidadTotalPorProducto.get(productoVenta.productoId) ||
            productoVenta.cantidad;
          const esPrimeraLinea = !descuentosCalculadosPorProducto.has(
            productoVenta.productoId,
          );

          if (esPrimeraLinea) {
            try {
              const calculo =
                await this.descuentosService.calcularDescuentosAcumulables(
                  productoVenta.productoId,
                  cantidadTotalProducto,
                  producto.laboratorioId,
                  categoriaClienteId,
                  fechaCaducidad,
                  precioVentaBase,
                );
              descuentosCalculadosPorProducto.set(
                productoVenta.productoId,
                calculo,
              );

              if (calculo.descuentoProducto) {
                const montoProducto = Number(
                  (calculo.descuentoProducto.monto || 0).toFixed(2),
                );
                if (calculo.descuentoProducto.descuentoId) {
                  descuentosInfo.push({
                    productoId: productoVenta.productoId,
                    descuentoId: calculo.descuentoProducto.descuentoId,
                    tipo: calculo.descuentoProducto.tipo,
                    porcentaje: calculo.descuentoProducto.porcentaje,
                    monto: montoProducto,
                    motivo: calculo.descuentoProducto.motivo,
                  });
                }
              }
              if (calculo.descuentoCategoria) {
                const montoCategoria = Number(
                  (calculo.descuentoCategoria.monto || 0).toFixed(2),
                );
                descuentosInfo.push({
                  productoId: productoVenta.productoId,
                  descuentoId: calculo.descuentoCategoria.descuentoId,
                  tipo: calculo.descuentoCategoria.tipo,
                  porcentaje: calculo.descuentoCategoria.porcentaje,
                  monto: montoCategoria,
                  motivo: calculo.descuentoCategoria.motivo,
                });
              }
            } catch (e) {
              this.logger.error(
                `Error calculando descuentos para producto ${productoVenta.productoId}: ${e.message}`,
              );
            }

            if (createVentaDto.descuentosPreview?.descuentoPorProducto) {
              const dp =
                createVentaDto.descuentosPreview.descuentoPorProducto.find(
                  (d) => d.productoId === productoVenta.productoId,
                );

              if (dp) {
                const calculado = descuentosCalculadosPorProducto.get(
                  productoVenta.productoId,
                ) || { descuentoTotal: 0 };
                const tolerancia = 0.01;
                const diferencia = Math.abs(
                  dp.descuento - Number(calculado.descuentoTotal || 0),
                );

                if (diferencia > tolerancia) {
                  this.logger.warn(
                    `Descuento no coincide, se actualiza por mejor descuento: calculado ${calculado.descuentoTotal} vs preview ${dp.descuento}`,
                  );
                } else {
                  for (let i = descuentosInfo.length - 1; i >= 0; i--) {
                    if (
                      descuentosInfo[i].productoId === productoVenta.productoId
                    ) {
                      descuentosInfo.splice(i, 1);
                    }
                  }

                  if (
                    dp.mejorDescuento?.descuentoId &&
                    dp.mejorDescuento.tipo !== 'NINGUNO'
                  ) {
                    descuentosInfo.push({
                      productoId: productoVenta.productoId,
                      descuentoId: dp.mejorDescuento.descuentoId,
                      tipo: dp.mejorDescuento.tipo,
                      porcentaje: dp.mejorDescuento.porcentaje,
                      monto: dp.descuentoProducto,
                      motivo: dp.mejorDescuento.motivo,
                    });
                  }

                  if (dp.descuentoCategoriaInfo) {
                    descuentosInfo.push({
                      productoId: productoVenta.productoId,
                      descuentoId:
                        dp.descuentoCategoriaInfo.descuentoId ?? null,
                      tipo: dp.descuentoCategoriaInfo.tipo,
                      porcentaje: dp.descuentoCategoriaInfo.porcentaje,
                      monto: dp.descuentoCategoria,
                      motivo: dp.descuentoCategoriaInfo.motivo,
                    });
                  }
                }
              }
            }
          }

          const calculo = descuentosCalculadosPorProducto.get(
            productoVenta.productoId,
          );
          if (calculo) {
            descuentoLinea = Number(
              (
                Number(calculo.descuentoTotal || 0) *
                (cantidadBase / Number(cantidadTotalProducto || 1))
              ).toFixed(2),
            );
          }
        }

        const subtotalLinea = importeBruto - descuentoLinea;

        subtotal += subtotalLinea;
        descuentoTotal += descuentoLinea;

        const ivaTasa = this.resolverIvaTasa(inventarioProducto, ivaRate);
        const ivaImporte =
          ivaTasa > 0 ? this.round2(subtotalLinea * (ivaTasa / 100)) : 0;
        ivaTotal += ivaImporte;

        const preciosPorLoteMap = new Map(
          preciosPorLote.map((lote) => [lote.loteId, lote.precio]),
        );
        for (const movimientoLote of movimientosLotes) {
          if (movimientoLote.detalleIndex !== detalleIndex) continue;
          const precioPresentacion = preciosPorLoteMap.get(
            movimientoLote.loteId,
          );
          movimientoLote.precioUnitario =
            precioPresentacion != null
              ? Math.round(
                  (Number(precioPresentacion) / factorUnidades) * 1000000,
                ) / 1000000
              : null;
          movimientoLote.factorUnidades = factorUnidades;
          movimientoLote.ivaTasa = ivaTasa;
        }

        const primerLoteId = resultadoFEPU.lotsUsed[0]?.loteId || '';
        const tipoSnapshot =
          tipoPresentacion || (factorUnidades > 1 ? 'CAJA' : 'PIEZA');
        const esCajaSnapshot = tipoSnapshot === 'CAJA';

        detalles.push({
          productoId: productoVenta.productoId,
          loteId: primerLoteId,
          presentacionId,
          presentacionAlias,
          tipoPresentacion: tipoSnapshot,
          claveUnidad: esCajaSnapshot ? 'XBX' : producto.claveUnidad || 'H87',
          unidad: esCajaSnapshot ? 'Caja' : 'Pieza',
          factorUnidades,
          cantidadBase,
          cantidad: productoVenta.cantidad,
          precioUnitario,
          descuentoLinea,
          subtotal: subtotalLinea,
          importeBruto,
          costoUnitario,
          ivaTasa,
          ivaImporte,
        });
      }

      const iva = this.round2(ivaTotal);
      const total = this.round2(subtotal + iva);

      let pagosData: {
        formaPago: FormaPago;
        monto: number;
        referencia?: string;
      }[] = [];

      if (createVentaDto.pagos && createVentaDto.pagos.length > 0) {
        const sumaPagos = createVentaDto.pagos.reduce(
          (sum, p) => sum + Number(p.monto),
          0,
        );
        if (sumaPagos < total - 0.01) {
          throw new BadRequestException(
            `La suma de pagos (${sumaPagos.toFixed(2)}) es menor al total (${total.toFixed(2)})`,
          );
        }
        pagosData = createVentaDto.pagos.map((p) => ({
          formaPago: p.formaPago,
          monto: Number(p.monto),
          referencia: p.referencia || undefined,
        }));
      } else if (createVentaDto.metodoPago) {
        pagosData = [
          {
            formaPago: this.convertirMetodoPago(createVentaDto.metodoPago),
            monto: total,
          },
        ];
      } else {
        throw new BadRequestException('Debe especificar método de pago');
      }

      const metodoPagoLegacy =
        pagosData.length === 1
          ? this.convertirFormaPagoAMetodoPago(pagosData[0].formaPago)
          : MetodoPago.EFECTIVO;

      const metodoPagoFinal = createVentaDto.metodoPago || metodoPagoLegacy;

      const nextFolio = await this.getNextFolio();

      const venta = this.ventasRepository.create({
        folio: nextFolio,
        clienteId: createVentaDto.clienteId,
        usuarioId,
        subtotal,
        descuentoAplicado: descuentoTotal,
        iva,
        total,
        metodoPago: metodoPagoFinal,
        observaciones: createVentaDto.observaciones,
      });

      const savedVenta = await manager.save(Venta, venta);

      // Vincular venta al corte de caja activo (dentro de la misma transacción)
      try {
        await this.corteCajaService.vincularVentaACorte(
          savedVenta.id,
          usuarioId,
          manager,
        );
      } catch (e) {
        this.logger.warn(
          `Error vinculando venta a corte de caja: ${e.message}`,
        );
      }

      let cuentaPorCobrarId: string | null = null;

      // Crear cuenta por cobrar si es venta a crédito
      if (metodoPagoFinal === MetodoPago.CREDITO && createVentaDto.clienteId) {
        try {
          const disponible = await this.creditosService.getDisponible(
            createVentaDto.clienteId,
          );
          this.logger.log(
            `[VentaCredito] Cliente: ${createVentaDto.clienteId}, Disponible: ${disponible}, Total: ${total}`,
          );
          const sobregiro = total - disponible;
          if (sobregiro > 500) {
            throw new BadRequestException(
              `La venta excede el crédito disponible por más de $500. Crédito disponible: $${disponible.toFixed(2)}, Total: $${total.toFixed(2)}. Requires autorización de administrador.`,
            );
          }
          if (sobregiro > 0) {
            this.logger.warn(
              `Venta a crédito excede crédito disponible en $${sobregiro.toFixed(2)}. Crédito disponible: $${disponible.toFixed(2)}, Total: $${total.toFixed(2)}`,
            );
          }
          const fechaVencimiento = new Date();
          fechaVencimiento.setDate(fechaVencimiento.getDate() + 30);
          this.logger.log(
            `[VentaCredito] Creando cuenta por cobrar para venta ${savedVenta.id}`,
          );
          const cuenta = manager.create(CuentaPorCobrar, {
            clienteId: createVentaDto.clienteId,
            ventaId: savedVenta.id,
            montoOriginal: total,
            montoPendiente: total,
            creditoAFavor: 0,
            idStatus: StatusCuentaCobrar.PENDIENTE,
            fechaVencimiento,
          });
          const savedCuenta = await manager.save(CuentaPorCobrar, cuenta);
          this.logger.log(
            `[VentaCredito] Cuenta por cobrar creada: ${savedCuenta.id}`,
          );
          cuentaPorCobrarId = savedCuenta.id;
          await this.creditosService.usarCredito(
            createVentaDto.clienteId,
            total,
            usuarioId,
            manager,
          );
          this.logger.log(
            `Cuenta por cobrar creada para venta ${savedVenta.id}: $${total.toFixed(2)}`,
          );
        } catch (error) {
          this.logger.error(
            `[VentaCredito] Error en venta a crédito: ${error.message}`,
            error.stack,
          );
          const errorMsg = error.message || 'Error desconocido';
          const errorStack = error.stack || '';
          throw new BadRequestException(
            `Error en venta a crédito: ${errorMsg}\nStack: ${errorStack}`,
          );
        }
      }

      for (const detalle of detalles) {
        detalle.ventaId = savedVenta.id;
      }
      const savedDetalles = await manager.save(DetalleVenta, detalles);

      for (const [detalleIndex, detalle] of savedDetalles.entries()) {
        const lotesDeProducto = movimientosLotes.filter(
          (ml) => ml.detalleIndex === detalleIndex,
        );
        for (const loteInfo of lotesDeProducto) {
          const detalleLote = this.detallesRepository.manager.create(
            DetalleVentaLote,
            {
              detalleVentaId: detalle.id,
              loteId: loteInfo.loteId,
              cantidad: loteInfo.cantidad,
              precioUnitario: loteInfo.precioUnitario ?? null,
              costoUnitario: loteInfo.costoUnitario ?? null,
              factorUnidades: loteInfo.factorUnidades ?? null,
              ivaTasa: loteInfo.ivaTasa ?? null,
              movimientoId: loteInfo.movimientoId,
            },
          );
          await manager.save(DetalleVentaLote, detalleLote);
        }
      }

      for (const pago of pagosData) {
        const pagoVenta = this.pagosRepository.create({
          ventaId: savedVenta.id,
          formaPago: pago.formaPago,
          monto: pago.monto,
          referencia: pago.referencia,
        });
        await manager.save(PagoVenta, pagoVenta);
      }

      for (const descuentoInfo of descuentosInfo) {
        const detalle = savedDetalles.find(
          (d) => d.productoId === descuentoInfo.productoId,
        );
        if (
          detalle &&
          (descuentoInfo.descuentoId || descuentoInfo.tipo === 'CATEGORIA')
        ) {
          this.logger.log(
            `Descuento aplicado por ${descuentoInfo.tipo}: ${descuentoInfo.monto}`,
          );
          const descuentoVentaDetalle =
            this.descuentosVentaDetalleRepository.create({
              detalleVentaId: detalle.id,
              descuentoId: descuentoInfo.descuentoId,
              productoId: descuentoInfo.productoId,
              tipo: descuentoInfo.tipo as any,
              porcentaje: descuentoInfo.porcentaje,
              monto: descuentoInfo.monto,
              motivoGenerado: descuentoInfo.motivo,
            });
          await manager.save(DescuentoVentaDetalle, descuentoVentaDetalle);
        } else {
          // Sin descuentoId o detalle, se omite
        }
      }

      const detallesConRelaciones = await manager.find(DetalleVenta, {
        where: { ventaId: savedVenta.id },
        relations: ['producto', 'lote'],
      });

      return {
        ...savedVenta,
        detalles: detallesConRelaciones,
        pagos: pagosData,
        descuentos: descuentosInfo,
        cuentaPorCobrarId,
      };
    });
  }

  async findAll(
    skip = 0,
    take?: number,
    filters?: {
      fechaFrom?: string;
      fechaTo?: string;
      clienteId?: string;
      statusId?: string;
      usuarioId?: string;
      metodoPago?: string;
      folio?: string;
      facturaStatusId?: string;
    },
    usuario?: CancelacionActor,
  ): Promise<{ data: Venta[]; total: number }> {
    if (usuario && usuario.tipo !== 'admin') {
      if (!usuario.id) {
        throw new ForbiddenException('Usuario no autenticado');
      }
      filters = { ...(filters || {}), usuarioId: usuario.id };
    }

    const filtrarPorFactura =
      filters?.facturaStatusId !== undefined &&
      filters?.facturaStatusId !== null &&
      String(filters.facturaStatusId).trim() !== '';
    const globalJoin = `LEFT JOIN (
        SELECT DISTINCT ON (d.venta_id)
               d.venta_id, g.id, g.estado, g.serie, g.folio
        FROM factura_global_detalle d
        JOIN factura_global g ON g.id = d.factura_global_id
        WHERE d.activo = true
          AND g.estado IN ('BORRADOR', 'TIMBRADA')
        ORDER BY d.venta_id, g.created_at DESC
      ) fg ON fg.venta_id = v.id`;
    const sinFacturaActiva = `NOT EXISTS (
      SELECT 1 FROM facturas f
      WHERE f.ventaid = v.id AND f."statusId" IN (1, 2)
    )`;
    const sinGlobalActiva = `NOT EXISTS (
      SELECT 1 FROM factura_global_detalle d
      JOIN factura_global g ON g.id = d.factura_global_id
      WHERE d.venta_id = v.id AND d.activo = true
        AND g.estado IN ('BORRADOR', 'TIMBRADA')
    )`;

    let countSql = `SELECT COUNT(*) as total FROM ventas v ${globalJoin} WHERE 1=1`;
    let sql = `
      SELECT v.id, v.folio, v.subtotal, v.descuentoaplicado, v.iva, v.total,
             v.metodopago, v.statusid, v.createdat, v.updatedat,
             v.clienteid, v.usuarioid,
             c.id as cuenta_id, c.monto_pendiente, c.id_status as cuenta_status,
             cl.id as cl_id, cl.nombre as cl_nombre, cl."apellidoPaterno" as cl_ap, cl."apellidoMaterno" as cl_am, cl.empresa as cl_empresa,
             u.id as u_id, u.name as u_name,
             fg.id as fg_id, fg.estado as fg_estado,
             fg.serie as fg_serie, fg.folio as fg_folio
      FROM ventas v
      ${globalJoin}
      LEFT JOIN cuenta_por_cobrar c ON c.venta_id = v.id
      LEFT JOIN clientes cl ON cl.id = v.clienteid
      LEFT JOIN users u ON u.id = v.usuarioid
      WHERE 1=1`;
    const params: any[] = [];
    let p = 1;

    if (filters?.fechaFrom) {
      sql += ` AND DATE(v.createdat) >= $${p++}`;
      countSql += ` AND DATE(v.createdat) >= $${p - 1}`;
      params.push(filters.fechaFrom);
    }
    if (filters?.fechaTo) {
      sql += ` AND DATE(v.createdat) <= $${p++}`;
      countSql += ` AND DATE(v.createdat) <= $${p - 1}`;
      params.push(filters.fechaTo);
    }
    if (filters?.clienteId) {
      sql += ` AND v.clienteid = $${p++}`;
      countSql += ` AND v.clienteid = $${p - 1}`;
      params.push(filters.clienteId);
    }
    if (filters?.statusId) {
      sql += ` AND v.statusid = $${p++}`;
      countSql += ` AND v.statusid = $${p - 1}`;
      params.push(parseInt(filters.statusId, 10));
    }
    if (filters?.usuarioId) {
      sql += ` AND v.usuarioid = $${p++}`;
      countSql += ` AND v.usuarioid = $${p - 1}`;
      params.push(filters.usuarioId);
    }
    if (filters?.metodoPago) {
      const metodos = filters.metodoPago.split(',');
      if (metodos.length === 1) {
        sql += ` AND v.metodopago = $${p}`;
        countSql += ` AND v.metodopago = $${p}`;
        params.push(metodos[0]);
        p++;
      } else {
        const placeholders = metodos.map(() => `$${p++}`).join(', ');
        sql += ` AND v.metodopago IN (${placeholders})`;
        const countOffset = params.length + 1;
        const countPlaceholders = metodos
          .map((_, i) => `$${countOffset + i}`)
          .join(', ');
        countSql += ` AND v.metodopago IN (${countPlaceholders})`;
        params.push(...metodos);
      }
    }

    if (filters?.folio) {
      const folioNum = parseInt(filters.folio, 10);
      if (!Number.isNaN(folioNum)) {
        sql += ` AND v.folio = $${p++}`;
        countSql += ` AND v.folio = $${p - 1}`;
        params.push(folioNum);
      }
    }

    if (filtrarPorFactura) {
      const facturaStatus = parseInt(String(filters!.facturaStatusId), 10);
      if (!Number.isNaN(facturaStatus)) {
        if (facturaStatus === 0) {
          sql += ` AND ${sinFacturaActiva} AND ${sinGlobalActiva}`;
          countSql += ` AND ${sinFacturaActiva} AND ${sinGlobalActiva}`;
        } else if (facturaStatus === 4) {
          const globalActiva = `EXISTS (
            SELECT 1 FROM factura_global_detalle d
            JOIN factura_global g ON g.id = d.factura_global_id
            WHERE d.venta_id = v.id AND d.activo = true
              AND g.estado IN ('BORRADOR', 'TIMBRADA')
          )`;
          sql += ` AND ${globalActiva}`;
          countSql += ` AND ${globalActiva}`;
        } else if (facturaStatus === 3) {
          const facturaCancelada = `EXISTS (
            SELECT 1 FROM facturas f
            WHERE f.ventaid = v.id AND f."statusId" = 3
          )`;
          sql += ` AND ${facturaCancelada} AND ${sinFacturaActiva} AND ${sinGlobalActiva}`;
          countSql += ` AND ${facturaCancelada} AND ${sinFacturaActiva} AND ${sinGlobalActiva}`;
        } else {
          const facturaActiva = `EXISTS (
            SELECT 1 FROM facturas f
            WHERE f.ventaid = v.id AND f."statusId" = $${p}
          )`;
          sql += ` AND ${facturaActiva}`;
          countSql += ` AND ${facturaActiva}`;
          params.push(facturaStatus);
          p++;
        }
      }
    }

    sql += ` ORDER BY v.createdat DESC`;
    if (take != null && take > 0) {
      sql += ` LIMIT ${take}`;
      if (skip > 0) sql += ` OFFSET ${skip}`;
    }

    const [rows, countResult] = await Promise.all([
      this.dataSource.query(sql, params),
      this.dataSource.query(countSql, params),
    ]);

    const total = parseInt(countResult[0]?.total || '0', 10);

    const ventaIds = rows.map((r: any) => r.id);
    const incluirUtilidad = !usuario || usuario.tipo === 'admin';
    let utilidadMap: Map<string, { utilidad: number; utilidadBruta: number }> =
      new Map();
    if (incluirUtilidad && ventaIds.length > 0) {
      const ventas = await this.ventasRepository
        .createQueryBuilder('venta')
        .leftJoinAndSelect('venta.detalles', 'detalle')
        .where('venta.id IN (:...ids)', { ids: ventaIds })
        .getMany();
      await this.computeUtilidadVentas(ventas);
      utilidadMap = new Map(
        ventas.map((v) => [
          v.id,
          {
            utilidad: (v as any).utilidad ?? 0,
            utilidadBruta: (v as any).utilidadBruta ?? 0,
          },
        ]),
      );
    }

    const data = rows.map((r: any) => ({
      id: r.id,
      folio: parseInt(r.folio, 10),
      subtotal: parseFloat(r.subtotal),
      descuentoAplicado: parseFloat(r.descuentoaplicado),
      iva: parseFloat(r.iva),
      total: parseFloat(r.total),
      metodoPago: r.metodopago,
      statusId: parseInt(r.statusid, 10),
      createdAt: r.createdat,
      updatedAt: r.updatedat,
      clienteId: r.clienteid,
      usuarioId: r.usuarioid,
      cliente: r.cl_id
        ? {
            id: r.cl_id,
            nombre: r.cl_nombre,
            apellidoPaterno: r.cl_ap,
            apellidoMaterno: r.cl_am,
            empresa: r.cl_empresa,
          }
        : null,
      usuario: r.u_id
        ? {
            id: r.u_id,
            name: r.u_name,
          }
        : null,
      facturaGlobalId: r.fg_id || null,
      facturaGlobalEstado: r.fg_estado || null,
      facturaGlobalSerie: r.fg_serie || null,
      facturaGlobalFolio: r.fg_folio ? parseInt(r.fg_folio, 10) : null,
      cuentaPorCobrarId: r.cuenta_id || null,
      montoPendiente: r.monto_pendiente ? parseFloat(r.monto_pendiente) : null,
      cuentaPorCobrarStatus: r.cuenta_status
        ? parseInt(r.cuenta_status, 10)
        : null,
      isLiquidated: r.cuenta_id
        ? parseInt(r.cuenta_status, 10) === StatusCuentaCobrar.PAGADA
        : r.metodopago !== MetodoPago.CREDITO,
      ...(incluirUtilidad
        ? {
            utilidad: utilidadMap.get(r.id)?.utilidad ?? null,
            utilidadBruta: utilidadMap.get(r.id)?.utilidadBruta ?? null,
          }
        : {}),
    }));

    return { data, total };
  }

  async findResumen(
    filters?: {
      fechaFrom?: string;
      fechaTo?: string;
      clienteId?: string;
      statusId?: string;
      usuarioId?: string;
      metodoPago?: string;
    },
    usuario?: CancelacionActor,
  ): Promise<{
    montoTotal: number;
    utilidadTotal: number;
    count: number;
    totalPendiente: number;
  }> {
    if (usuario && usuario.tipo !== 'admin') {
      if (!usuario.id) {
        throw new ForbiddenException('Usuario no autenticado');
      }
      filters = { ...(filters || {}), usuarioId: usuario.id };
    }

    let sql = `
      SELECT v.id, v.total, c.monto_pendiente, c.id_status as cuenta_status
      FROM ventas v
      LEFT JOIN cuenta_por_cobrar c ON c.venta_id = v.id
      WHERE 1=1`;
    const params: any[] = [];
    let p = 1;

    if (filters?.fechaFrom) {
      sql += ` AND DATE(v.createdat) >= $${p++}`;
      params.push(filters.fechaFrom);
    }
    if (filters?.fechaTo) {
      sql += ` AND DATE(v.createdat) <= $${p++}`;
      params.push(filters.fechaTo);
    }
    if (filters?.clienteId) {
      sql += ` AND v.clienteid = $${p++}`;
      params.push(filters.clienteId);
    }
    if (filters?.statusId) {
      sql += ` AND v.statusid = $${p++}`;
      params.push(parseInt(filters.statusId, 10));
    }
    if (filters?.usuarioId) {
      sql += ` AND v.usuarioid = $${p++}`;
      params.push(filters.usuarioId);
    }
    if (filters?.metodoPago) {
      const metodos = filters.metodoPago.split(',');
      if (metodos.length === 1) {
        sql += ` AND v.metodopago = $${p++}`;
        params.push(metodos[0]);
      } else {
        sql += ` AND v.metodopago IN (${metodos.map(() => `$${p++}`).join(', ')})`;
        params.push(...metodos);
      }
    }

    const rows = await this.dataSource.query(sql, params);

    const montoTotal = rows.reduce(
      (sum: number, r: any) => sum + parseFloat(r.total || 0),
      0,
    );
    const totalPendiente = rows.reduce((sum: number, r: any) => {
      if (
        r.cuenta_status &&
        [StatusCuentaCobrar.PENDIENTE, StatusCuentaCobrar.VENCIDA].includes(
          parseInt(r.cuenta_status, 10),
        )
      ) {
        return sum + parseFloat(r.monto_pendiente || 0);
      }
      return sum;
    }, 0);

    const incluirUtilidad = !usuario || usuario.tipo === 'admin';
    const utilidadVentas = incluirUtilidad
      ? await this.getUtilidadVentas(rows.map((r: any) => r.id))
      : 0;

    return {
      montoTotal: Math.round(montoTotal * 100) / 100,
      utilidadTotal: Math.round(utilidadVentas * 100) / 100,
      count: rows.length,
      totalPendiente: Math.round(totalPendiente * 100) / 100,
    };
  }

  private async getUtilidadVentas(ventaIds: string[]): Promise<number> {
    if (ventaIds.length === 0) return 0;

    const ventas = await this.ventasRepository
      .createQueryBuilder('venta')
      .leftJoinAndSelect('venta.detalles', 'detalle')
      .where('venta.id IN (:...ids)', { ids: ventaIds })
      .getMany();

    await this.computeUtilidadVentas(ventas);

    return ventas.reduce((sum, v) => sum + Number((v as any).utilidad || 0), 0);
  }

  private async computeUtilidadVentas(data: Venta[]): Promise<void> {
    if (data.length === 0) return;

    const ventaIds = data.map((v) => v.id);

    const detalles = await this.detallesRepository
      .createQueryBuilder('detalle')
      .select([
        'detalle.ventaId',
        'detalle.loteId',
        'detalle.productoId',
        'detalle.cantidad',
        'detalle.precioUnitario',
        'detalle.costoUnitario',
        'detalle.descuentoLinea',
        'detalle.subtotal',
      ])
      .where('detalle.ventaId IN (:...ids)', { ids: ventaIds })
      .getMany();

    const profitMap = new Map<
      string,
      { utilidad: number; utilidadBruta: number }
    >();
    for (const det of detalles) {
      const cantidad = Number(det.cantidad) || 0;
      const precioUnitario = Number(det.precioUnitario) || 0;
      const costoUnitario = Number(det.costoUnitario) || 0;
      const descuentoLinea = Number(det.descuentoLinea) || 0;

      const utilidadBrutaLinea = (precioUnitario - costoUnitario) * cantidad;
      const utilidadLinea = utilidadBrutaLinea - descuentoLinea;

      const prev = profitMap.get(det.ventaId) || {
        utilidad: 0,
        utilidadBruta: 0,
      };
      profitMap.set(det.ventaId, {
        utilidad: prev.utilidad + utilidadLinea,
        utilidadBruta: prev.utilidadBruta + utilidadBrutaLinea,
      });
    }

    for (const venta of data) {
      const profit = profitMap.get(venta.id) || {
        utilidad: 0,
        utilidadBruta: 0,
      };
      (venta as any).utilidad = Number(profit.utilidad.toFixed(2)) || 0;
      (venta as any).utilidadBruta =
        Number(profit.utilidadBruta.toFixed(2)) || 0;
    }
  }

  async findOne(
    id: string,
    usuario?: CancelacionActor,
  ): Promise<
    Venta & { detalles: DetalleVenta[]; pagos: any[]; descuentos: any[] }
  > {
    const venta = await this.ventasRepository.findOne({
      where: { id },
      relations: ['cliente', 'cliente.domicilio', 'usuario'],
    });

    if (!venta) {
      throw new NotFoundException(`Venta with ID ${id} not found`);
    }
    this.assertPuedeVerVenta(venta, usuario);

    const detalles = await this.detallesRepository.find({
      where: { ventaId: id },
      relations: ['producto', 'lote', 'presentacion'],
    });

    const pagos = await this.pagosRepository.find({
      where: { ventaId: id },
    });

    const detalleIds = detalles.map((d) => d.id);
    let descuentos: any[] = [];
    if (detalleIds.length > 0) {
      descuentos = await this.descuentosVentaDetalleRepository.find({
        where: { detalleVentaId: In(detalleIds) },
      });
    }

    const incluirUtilidad = !usuario || usuario.tipo === 'admin';
    let utilidadTotal = 0;
    let utilidadBrutaTotal = 0;

    const detallesConvertidos = detalles.map((d) => {
      const cantidad = Number(d.cantidad) || 0;
      const precioVentaRaw = Number(d.precioUnitario) || 0;
      const costoUnitario = Number(d.costoUnitario) || 0;
      const descuentoLinea = Number(d.descuentoLinea) || 0;

      const utilidadBruta = (precioVentaRaw - costoUnitario) * cantidad;
      const utilidadLinea = utilidadBruta - descuentoLinea;

      utilidadTotal += utilidadLinea;
      utilidadBrutaTotal += utilidadBruta;

      return {
        ...d,
        cantidad,
        precioUnitario: precioVentaRaw,
        precioVenta: precioVentaRaw,
        descuentoLinea,
        subtotal: Number(d.subtotal) || 0,
        importeBruto: Number(d.importeBruto) || 0,
        ...(incluirUtilidad
          ? {
              utilidadBruta: Number(utilidadBruta.toFixed(2)),
              utilidadLinea: Number(utilidadLinea.toFixed(2)),
            }
          : {}),
      };
    });

    const pagosConvertidos = pagos.map((p) => ({
      ...p,
      monto: Number(p.monto) || 0,
    }));

    const descuentosConvertidos = descuentos.map((d) => ({
      ...d,
      monto: Number(d.monto) || 0,
      porcentaje: Number(d.porcentaje) || 0,
    }));

    const result: any = {
      ...venta,
      subtotal: Number(venta.subtotal) || 0,
      descuentoAplicado: Number(venta.descuentoAplicado) || 0,
      iva: Number(venta.iva) || 0,
      total: Number(venta.total) || 0,
      detalles: detallesConvertidos,
      pagos: pagosConvertidos,
      descuentos: descuentosConvertidos,
    };
    if (incluirUtilidad) {
      result.utilidadTotal = Number(utilidadTotal.toFixed(2));
      result.utilidadBrutaTotal = Number(utilidadBrutaTotal.toFixed(2));
    }
    return result;
  }

  async getPagoEditable(
    id: string,
    usuario?: { id?: string; tipo?: string; name?: string; email?: string },
  ): Promise<{
    puedeEditar: boolean;
    motivoBloqueo: string | null;
    esCredito: boolean;
    facturaStatusId: number | null;
    facturaTimbrada: boolean;
    facturaGlobalTimbrada: boolean;
    corteEstado: string | null;
    corteCerrado: boolean;
  }> {
    this.assertAdmin(usuario);

    const venta = await this.ventasRepository.findOne({ where: { id } });
    if (!venta) {
      throw new NotFoundException(`Venta con ID ${id} no encontrada`);
    }

    const info = await this.evaluarEdicionPago(venta);
    return {
      puedeEditar: !info.motivoBloqueo,
      motivoBloqueo: info.motivoBloqueo,
      esCredito: info.esCredito,
      facturaStatusId: info.facturaStatusId,
      facturaTimbrada: info.facturaTimbrada,
      facturaGlobalTimbrada: info.facturaGlobalTimbrada,
      corteEstado: info.corteEstado,
      corteCerrado: info.corteCerrado,
    };
  }

  async updatePagosVenta(
    id: string,
    dto: UpdatePagosVentaDto,
    usuario?: { id?: string; tipo?: string; name?: string; email?: string },
  ): Promise<any> {
    this.assertAdmin(usuario);

    const venta = await this.ventasRepository.findOne({ where: { id } });
    if (!venta) {
      throw new NotFoundException(`Venta con ID ${id} no encontrada`);
    }

    const info = await this.evaluarEdicionPago(venta);
    if (info.motivoBloqueo) {
      throw new BadRequestException(info.motivoBloqueo);
    }

    const pagosActuales = info.pagos;
    if (dto.pagos.length === 0) {
      throw new BadRequestException('Debe conservar al menos un pago');
    }

    const updates = new Map<
      string,
      { formaPago: FormaPago; monto: number; referencia?: string }
    >();
    for (const pago of dto.pagos) {
      if (updates.has(pago.id)) {
        throw new BadRequestException(`Pago duplicado: ${pago.id}`);
      }
      const actual = pagosActuales.find((p) => p.id === pago.id);
      if (!actual) {
        throw new BadRequestException(
          `El pago ${pago.id} no pertenece a la venta`,
        );
      }
      updates.set(pago.id, {
        formaPago: pago.formaPago,
        monto: this.round2(Number(pago.monto)),
        referencia: pago.referencia,
      });
    }

    const conservados = pagosActuales.filter((p) => updates.has(p.id));
    const omitidos = pagosActuales.filter((p) => !updates.has(p.id));

    const cambios = conservados.map((p) => {
      const update = updates.get(p.id)!;
      return `${p.formaPago}(${Number(p.monto).toFixed(2)})→${update.formaPago}(${update.monto.toFixed(2)})`;
    });

    for (const pago of conservados) {
      const update = updates.get(pago.id)!;
      pago.formaPago = update.formaPago;
      pago.monto = update.monto;
      if (update.referencia !== undefined) {
        pago.referencia = update.referencia || null;
      }
    }

    const totalFinal = this.round2(
      conservados.reduce((sum, p) => sum + Number(p.monto), 0),
    );
    const totalVenta = this.round2(Number(venta.total));
    if (Math.abs(totalFinal - totalVenta) > 0.01) {
      throw new BadRequestException(
        `La suma de los pagos (${totalFinal.toFixed(2)}) no coincide con el total de la venta (${totalVenta.toFixed(2)})`,
      );
    }

    const {
      pagos: pagosFinales,
      fusiones,
      eliminados: duplicados,
    } = this.normalizarPagos(conservados);
    const pagosEliminados = [...omitidos, ...duplicados];
    const usuarioLabel =
      usuario?.name || usuario?.email || usuario?.id || 'admin';

    const facturaBorradorActualizada = await this.dataSource.transaction(
      async (manager) => {
        for (const pago of pagosFinales) {
          await manager.update(PagoVenta, pago.id, {
            formaPago: pago.formaPago,
            monto: pago.monto,
            referencia: pago.referencia ?? null,
          });
        }

        if (pagosEliminados.length > 0) {
          await manager.delete(
            PagoVenta,
            pagosEliminados.map((p) => p.id),
          );
        }

        const metodoPago = this.derivarMetodoPago(pagosFinales);
        const detalleFusiones = fusiones.length
          ? `; fusiones ${fusiones.join(' | ')}`
          : '';
        const absorbidos = omitidos
          .map((p) => `${p.formaPago}(${Number(p.monto).toFixed(2)})`)
          .join(', ');
        const detalleAbsorbidos = absorbidos
          ? `; absorbidos ${absorbidos}`
          : '';
        const nota = `[${new Date().toISOString()}] ${usuarioLabel}: pago corregido ${cambios.join(', ')}${detalleFusiones}${detalleAbsorbidos}`;
        const observaciones = venta.observaciones
          ? `${venta.observaciones}\n${nota}`
          : nota;

        await manager.update(Venta, id, { metodoPago, observaciones });

        const formaPagoPrincipal = this.formaPagoPrincipal(pagosFinales);
        const result = await manager.update(
          Factura,
          { ventaId: id, statusId: FacturaStatus.BORRADOR },
          { formaPago: formaPagoPrincipal },
        );
        return (result.affected || 0) > 0;
      },
    );

    this.logger.log(
      `Pago corregido venta ${venta.folio} (${id}) por ${usuarioLabel}: ${cambios.join(', ')}${fusiones.length ? `; fusiones ${fusiones.join(' | ')}` : ''}${omitidos.length ? `; absorbidos ${omitidos.map((p) => `${p.formaPago}(${Number(p.monto).toFixed(2)})`).join(', ')}` : ''}; facturaBorrador=${facturaBorradorActualizada}`,
    );

    const actualizada = await this.findOne(id);
    return {
      ...actualizada,
      advertenciaCorteCerrado: info.corteCerrado,
      facturaBorradorActualizada,
    };
  }

  private assertAdmin(usuario?: { tipo?: string }): void {
    if (!usuario || usuario.tipo !== 'admin') {
      throw new ForbiddenException(
        'Solo un administrador puede corregir el pago de una venta',
      );
    }
  }

  private async evaluarEdicionPago(venta: Venta): Promise<{
    pagos: PagoVenta[];
    esCredito: boolean;
    facturaStatusId: number | null;
    facturaTimbrada: boolean;
    facturaGlobalTimbrada: boolean;
    corteEstado: string | null;
    corteCerrado: boolean;
    motivoBloqueo: string | null;
  }> {
    const [
      pagos,
      facturaRows,
      facturaTimbradaRows,
      globalRows,
      corteRows,
      cuentaRows,
    ] = (await Promise.all([
      this.pagosRepository.find({ where: { ventaId: venta.id } }),
      this.dataSource.query(
        `SELECT "statusId" FROM facturas WHERE ventaid = $1 ORDER BY fecha DESC LIMIT 1`,
        [venta.id],
      ),
      this.dataSource.query(
        `SELECT 1 FROM facturas WHERE ventaid = $1 AND "statusId" = 2 LIMIT 1`,
        [venta.id],
      ),
      this.dataSource.query(
        `SELECT 1 FROM factura_global_detalle d
           JOIN factura_global g ON g.id = d.factura_global_id
           WHERE d.venta_id = $1 AND d.activo = true AND g.estado = 'TIMBRADA'
           LIMIT 1`,
        [venta.id],
      ),
      this.dataSource.query(
        `SELECT cc.status FROM corte_caja_venta ccv
           JOIN corte_caja cc ON cc.id = ccv.corte_caja_id
           WHERE ccv.venta_id = $1
           ORDER BY cc.fecha_apertura DESC
           LIMIT 1`,
        [venta.id],
      ),
      this.dataSource.query(
        `SELECT 1 FROM cuenta_por_cobrar WHERE venta_id = $1 LIMIT 1`,
        [venta.id],
      ),
    ])) as [
      PagoVenta[],
      Array<{ statusId: number }>,
      unknown[],
      unknown[],
      Array<{ status: string }>,
      unknown[],
    ];

    const facturaStatusId =
      facturaRows[0]?.statusId != null ? Number(facturaRows[0].statusId) : null;
    const facturaTimbrada = facturaTimbradaRows.length > 0;
    const facturaGlobalTimbrada = globalRows.length > 0;
    const corteEstado = corteRows[0]?.status || null;
    const corteCerrado = corteEstado === 'CERRADA';
    const esCredito =
      venta.metodoPago === MetodoPago.CREDITO || cuentaRows.length > 0;

    let motivoBloqueo: string | null = null;
    if (venta.statusId !== 1) {
      motivoBloqueo = 'La venta está cancelada';
    } else if (facturaTimbrada) {
      motivoBloqueo = 'La venta ya tiene una factura timbrada';
    } else if (facturaGlobalTimbrada) {
      motivoBloqueo = 'La venta pertenece a una factura global timbrada';
    } else if (esCredito) {
      motivoBloqueo = 'Las ventas a crédito no se pueden corregir';
    } else if (pagos.length === 0) {
      motivoBloqueo = 'La venta no tiene pagos registrados';
    }

    return {
      pagos,
      esCredito,
      facturaStatusId,
      facturaTimbrada,
      facturaGlobalTimbrada,
      corteEstado,
      corteCerrado,
      motivoBloqueo,
    };
  }

  private round2(value: number): number {
    return Math.round((value + Number.EPSILON) * 100) / 100;
  }

  private normalizarPagos(pagos: PagoVenta[]): {
    pagos: PagoVenta[];
    fusiones: string[];
    eliminados: PagoVenta[];
  } {
    const porForma = new Map<FormaPago, PagoVenta>();
    const mayorReferencia = new Map<FormaPago, number>();
    const fusiones: string[] = [];
    const eliminados: PagoVenta[] = [];

    for (const pago of pagos) {
      const existente = porForma.get(pago.formaPago);
      if (!existente) {
        porForma.set(pago.formaPago, pago);
        mayorReferencia.set(pago.formaPago, Number(pago.monto));
        continue;
      }

      const montoExistente = Number(existente.monto);
      const montoNuevo = Number(pago.monto);
      const mayor = mayorReferencia.get(pago.formaPago) ?? montoExistente;
      if (montoNuevo > mayor && pago.referencia) {
        existente.referencia = pago.referencia;
        mayorReferencia.set(pago.formaPago, montoNuevo);
      } else if (!existente.referencia && pago.referencia) {
        existente.referencia = pago.referencia;
      }

      const total = this.round2(montoExistente + montoNuevo);
      fusiones.push(
        `${pago.formaPago}: ${montoExistente.toFixed(2)} + ${montoNuevo.toFixed(2)} = ${total.toFixed(2)}`,
      );
      existente.monto = total;
      eliminados.push(pago);
    }

    return { pagos: Array.from(porForma.values()), fusiones, eliminados };
  }

  private derivarMetodoPago(pagos: PagoVenta[]): MetodoPago {
    if (pagos.length === 0) return MetodoPago.EFECTIVO;
    const metodos = pagos.map((p) =>
      this.convertirFormaPagoAMetodoPago(p.formaPago),
    );
    const primero = metodos[0];
    return metodos.every((m) => m === primero) ? primero : MetodoPago.EFECTIVO;
  }

  private formaPagoPrincipal(pagos: PagoVenta[]): FormaPago {
    if (pagos.length === 0) return FormaPago.EFECTIVO;
    return [...pagos].sort((a, b) => Number(b.monto) - Number(a.monto))[0]
      .formaPago;
  }

  async getTicketData(id: string, usuario?: CancelacionActor): Promise<any> {
    const venta = await this.findOne(id, usuario);
    const ivaGlobal = await this.configuracionesService.getIvaGlobal();
    const managerLotes = this.ventasRepository.manager;
    const detalleIds = venta.detalles.map((detalle) => detalle.id);
    const lotesDetalle = detalleIds.length
      ? await managerLotes.getRepository(DetalleVentaLote).find({
          where: { detalleVentaId: In(detalleIds) },
          relations: ['lote'],
        })
      : [];
    const lotesPorDetalle = new Map<string, DetalleVentaLote[]>();
    for (const loteDetalle of lotesDetalle) {
      const actuales = lotesPorDetalle.get(loteDetalle.detalleVentaId) || [];
      actuales.push(loteDetalle);
      lotesPorDetalle.set(loteDetalle.detalleVentaId, actuales);
    }
    const ticketConfig =
      await this.configuracionService.getConfiguracion('ticket-mensaje');
    const mensaje =
      ticketConfig?.valor?.mensaje || '¡Gracias por su preferencia!';
    const empresa = await this.empresaService.getDatosEmpresa();

    const manager = this.ventasRepository.manager;

    const loteIds = [
      ...new Set(venta.detalles.map((d) => d.loteId).filter(Boolean)),
    ];
    const tasaPorLote = new Map<string, number>();
    if (loteIds.length > 0) {
      const rows = await manager.query(
        `SELECT DISTINCT ON ("loteId") "loteId",
                COALESCE(iva_personalizado, iva_cfdi, 0) AS tasa
         FROM inventario_almacen
         WHERE "loteId" = ANY($1)
         ORDER BY "loteId", (iva_personalizado IS NULL), id`,
        [loteIds],
      );
      for (const row of rows) {
        tasaPorLote.set(row.loteId, Number(row.tasa) || 0);
      }
    }

    const productoIds = [
      ...new Set(
        venta.detalles
          .filter((d) => !d.loteId)
          .map((d) => d.productoId)
          .filter(Boolean),
      ),
    ];
    const tasaPorProducto = new Map<string, number>();
    if (productoIds.length > 0) {
      const rows = await manager.query(
        `SELECT DISTINCT ON ("productoId") "productoId",
                COALESCE(iva_personalizado, iva_cfdi, 0) AS tasa
         FROM inventario_almacen
         WHERE "productoId" = ANY($1)
         ORDER BY "productoId", COALESCE(iva_personalizado, iva_cfdi, 0) DESC`,
        [productoIds],
      );
      for (const row of rows) {
        tasaPorProducto.set(row.productoId, Number(row.tasa) || 0);
      }
    }

    const items = venta.detalles.map((d) => {
      const tasaProducto = d.loteId
        ? (tasaPorLote.get(d.loteId) ?? 0)
        : (tasaPorProducto.get(d.productoId) ?? 0);
      const ivaTasa =
        d.ivaTasa != null
          ? Number(d.ivaTasa)
          : tasaProducto > 0
            ? ivaGlobal
            : 0;

      return {
        productoId: d.productoId,
        nombre:
          d.presentacionAlias?.trim() ||
          d.presentacion?.alias?.trim() ||
          d.producto?.nombre ||
          'Producto',
        cantidad: Number(d.cantidad) || 0,
        cantidadBase: Number(d.cantidadBase) || null,
        factorUnidades: Number(d.factorUnidades) || null,
        presentacion: d.presentacion?.nombre || null,
        presentacionTipo: d.tipoPresentacion || d.presentacion?.tipo || null,
        precioUnitario: Number(d.precioUnitario) || 0,
        importeBruto: Number(d.importeBruto) || 0,
        subtotal: Number(d.subtotal) || 0,
        ivaTasa,
        numeroLote: d.lote?.numeroLote || 'N/A',
        fechaCaducidad: d.lote?.fechaCaducidad || null,
        lotes: (lotesPorDetalle.get(d.id) || []).map((loteDetalle) => ({
          loteId: loteDetalle.loteId,
          numeroLote: loteDetalle.lote?.numeroLote || 'N/A',
          cantidad: Number(loteDetalle.cantidad) || 0,
          precioUnitario:
            loteDetalle.precioUnitario != null
              ? Number(loteDetalle.precioUnitario)
              : null,
          costoUnitario:
            loteDetalle.costoUnitario != null
              ? Number(loteDetalle.costoUnitario)
              : null,
          factorUnidades: loteDetalle.factorUnidades ?? null,
          ivaTasa:
            loteDetalle.ivaTasa != null ? Number(loteDetalle.ivaTasa) : null,
          fechaCaducidad: loteDetalle.lote?.fechaCaducidad || null,
        })),
        descuentos: venta.descuentos
          .filter((dd: any) => dd.detalleVentaId === d.id)
          .map((dd: any) => ({
            tipo: dd.tipo,
            porcentaje: Number(dd.porcentaje) || 0,
            monto: Number(dd.monto) || 0,
            motivoGenerado: dd.motivoGenerado || '',
          })),
      };
    });

    const ivaLineas = [{ tasa: ivaGlobal, importe: Number(venta.iva) || 0 }];

    const cuenta = await manager.getRepository(CuentaPorCobrar).findOne({
      where: { ventaId: id },
    });

    const esCredito = venta.metodoPago === MetodoPago.CREDITO || !!cuenta;

    return {
      venta: {
        id: venta.id,
        folio: venta.folio,
        subtotal: Number(venta.subtotal) || 0,
        descuentoAplicado: Number(venta.descuentoAplicado) || 0,
        iva: Number(venta.iva) || 0,
        total: Number(venta.total) || 0,
        metodoPago: venta.metodoPago,
        createdAt: venta.createdAt,
      },
      cliente: venta.cliente || null,
      vendedor: venta.usuario || null,
      empresa: empresa
        ? {
            nombre: empresa.nombre || null,
            rfc: empresa.rfc || null,
            direccion: empresa.direccion || null,
            cp: empresa.cp || null,
            ciudad: empresa.ciudad || null,
            estado: empresa.estado || null,
            telefono: empresa.telefono || null,
            email: empresa.email || null,
          }
        : null,
      items,
      pagos: venta.pagos,
      descuentos: venta.descuentos,
      ivaGlobal,
      ivaLineas,
      esCredito,
      cuentaPorCobrar: cuenta
        ? {
            id: cuenta.id,
            montoOriginal: Number(cuenta.montoOriginal) || 0,
            montoPendiente: Number(cuenta.montoPendiente) || 0,
            creditoAFavor: Number(cuenta.creditoAFavor) || 0,
            idStatus: cuenta.idStatus,
            fechaVencimiento: cuenta.fechaVencimiento,
          }
        : null,
      mensaje,
    };
  }

  async findByFolio(
    folio: number,
    usuario?: CancelacionActor,
  ): Promise<Venta | null> {
    const venta = await this.ventasRepository.findOne({
      where: { folio },
      relations: ['cliente', 'usuario', 'detalles', 'pagos'],
    });

    if (
      venta &&
      usuario &&
      usuario.tipo !== 'admin' &&
      venta.usuarioId !== usuario.id
    ) {
      return null;
    }

    return venta;
  }

  async findByFolioAndUserId(
    folio: number,
    userId: string,
    fechaFrom?: string,
    fechaTo?: string,
    usuario?: CancelacionActor,
  ): Promise<Venta | null> {
    if (
      usuario &&
      usuario.tipo !== 'admin' &&
      (!usuario.id || userId !== usuario.id)
    ) {
      return null;
    }

    const query = this.ventasRepository
      .createQueryBuilder('venta')
      .leftJoinAndSelect('venta.cliente', 'cliente')
      .leftJoinAndSelect('venta.usuario', 'usuario')
      .leftJoinAndSelect('venta.detalles', 'detalles')
      .leftJoinAndSelect('detalles.producto', 'producto')
      .leftJoinAndSelect('venta.pagos', 'pagos')
      .where('venta.folio = :folio', { folio })
      .andWhere('venta.usuarioId = :userId', { userId });

    if (fechaFrom) {
      query.andWhere('DATE(venta.createdAt) >= :fechaFrom', { fechaFrom });
    }
    if (fechaTo) {
      query.andWhere('DATE(venta.createdAt) <= :fechaTo', { fechaTo });
    }

    return query.getOne();
  }

  async cancel(
    id: string,
    usuario?: CancelacionActor,
    motivo?: string,
  ): Promise<Venta> {
    this.assertAdminCancelacion(usuario);
    if (!usuario?.id) {
      throw new ForbiddenException('Usuario administrador requerido');
    }

    return this.cancelarVenta(id, {
      solicitante: usuario,
      autorizador: usuario,
      motivo: motivo?.trim() || 'Cancelación manual',
      validarPropietario: false,
    });
  }

  async cancelarConAutorizacion(
    id: string,
    dto: CancelarVentaAutorizadaDto,
    solicitante?: CancelacionActor,
    ip?: string,
  ): Promise<Venta> {
    if (!solicitante?.id) {
      throw new ForbiddenException('Usuario no autenticado');
    }
    if (solicitante.tipo === UserTipo.ADMIN) {
      throw new BadRequestException(
        'Usa la cancelación administrativa directa',
      );
    }
    if (
      solicitante.tipo !== UserTipo.USER &&
      solicitante.tipo !== UserTipo.CAJA
    ) {
      throw new ForbiddenException('Tu rol no puede cancelar ventas');
    }

    const ipNormalizada = ip?.trim() || undefined;
    await this.cancelAuthThrottle.assertAllowed(solicitante.id, ipNormalizada);

    const venta = await this.ventasRepository.findOne({ where: { id } });
    if (!venta) {
      throw new NotFoundException(`Venta con ID ${id} no encontrada`);
    }
    if (venta.usuarioId !== solicitante.id) {
      throw new ForbiddenException('Solo puedes cancelar ventas propias');
    }
    if (venta.statusId !== 1) {
      throw new BadRequestException('La venta no está activa');
    }

    const admin = await this.authService.validateUser(
      dto.adminEmailOrUsername,
      dto.adminPassword,
    );

    if (
      !admin ||
      admin.tipo !== UserTipo.ADMIN ||
      admin.statusId !== UserStatusId.ACTIVE
    ) {
      await this.cancelAuthThrottle.recordFailure(
        solicitante.id,
        ipNormalizada,
      );
      throw new ForbiddenException('No se pudo autorizar la cancelación');
    }

    await this.cancelAuthThrottle.clearFailures(solicitante.id);

    return this.cancelarVenta(id, {
      solicitante,
      autorizador: admin,
      motivo: dto.motivo.trim(),
      validarPropietario: true,
    });
  }

  private async cancelarVenta(
    id: string,
    opciones: CancelacionOptions,
  ): Promise<Venta> {
    const autorizadorId = opciones.autorizador.id;
    if (!autorizadorId) {
      throw new ForbiddenException('Administrador autorizador requerido');
    }

    const venta = await this.ventasRepository.findOne({
      where: { id },
      relations: [
        'detalles',
        'detalles.lote',
        'detalles.producto',
        'detalles.lotesUtilizados',
        'detalles.lotesUtilizados.lote',
      ],
    });

    if (!venta) {
      throw new NotFoundException(`Venta con ID ${id} no encontrada`);
    }
    if (
      opciones.validarPropietario &&
      venta.usuarioId !== opciones.solicitante.id
    ) {
      throw new ForbiddenException('Solo puedes cancelar ventas propias');
    }
    if (venta.statusId !== 1) {
      throw new BadRequestException('La venta no está activa');
    }

    const motivoCancelacion = opciones.motivo?.trim() || 'Cancelación manual';
    const auditoria = this.describirAuditoriaCancelacion(opciones);

    return this.dataSource.transaction(async (manager) => {
      const ventaBloqueada = await manager.findOne(Venta, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!ventaBloqueada) {
        throw new NotFoundException(`Venta con ID ${id} no encontrada`);
      }
      if (ventaBloqueada.statusId !== 1) {
        throw new BadRequestException('La venta no está activa');
      }
      if (
        opciones.validarPropietario &&
        ventaBloqueada.usuarioId !== opciones.solicitante.id
      ) {
        throw new ForbiddenException('Solo puedes cancelar ventas propias');
      }

      await this.validarCancelacionVenta(ventaBloqueada, manager);

      const movimientosOriginales = new Set<string>();

      for (const detalle of venta.detalles) {
        const lotesUtilizados = detalle.lotesUtilizados?.length
          ? detalle.lotesUtilizados
          : [
              {
                loteId: detalle.loteId,
                cantidad: detalle.cantidadBase ?? detalle.cantidad,
                lote: detalle.lote,
              },
            ];
        for (const loteUso of lotesUtilizados) {
          const cantidad = Number(loteUso.cantidad);
          if (cantidad <= 0) continue;
          const loteId = loteUso.loteId;
          const productoId = detalle.productoId;

          await this.inventarioAlmacenService.agregarStock(
            productoId,
            loteId,
            AlmacenTipo.VENTAS,
            cantidad,
            undefined,
            undefined,
            manager,
          );

          const movimiento = manager.create(MovimientoAlmacen, {
            productoId,
            loteId,
            almacenOrigen: AlmacenTipo.CLIENTE,
            almacenDestino: AlmacenTipo.VENTAS,
            cantidad,
            userId: autorizadorId,
            observaciones: `Cancelación venta folio ${venta.folio}: ${motivoCancelacion}. ${auditoria}`,
            tipoMovimiento: TipoMovimiento.ENTRADA_REVERSION,
            origenOperacion: OrigenOperacion.POS,
            revertido: false,
          });
          await manager.save(MovimientoAlmacen, movimiento);

          const movimientoOriginalId = (loteUso as any).movimientoId;
          if (movimientoOriginalId) {
            movimientosOriginales.add(movimientoOriginalId);
          }
        }
      }

      for (const movimientoId of movimientosOriginales) {
        await manager.update(
          MovimientoAlmacen,
          { id: movimientoId, revertido: false },
          {
            revertido: true,
            revertidoPor: autorizadorId,
            fechaReversion: new Date(),
          },
        );
      }

      const nota = `[${new Date().toISOString()}] ${auditoria}: venta cancelada - ${motivoCancelacion}`;
      ventaBloqueada.statusId = 2;
      ventaBloqueada.observaciones = ventaBloqueada.observaciones
        ? `${ventaBloqueada.observaciones}\n${nota}`
        : nota;
      return manager.save(Venta, ventaBloqueada);
    });
  }

  private describirAuditoriaCancelacion(opciones: CancelacionOptions): string {
    const solicitante = this.etiquetaUsuario(opciones.solicitante);
    const autorizador = this.etiquetaUsuario(opciones.autorizador);

    if (opciones.solicitante.id === opciones.autorizador.id) {
      return `Canceló ${autorizador}`;
    }

    return `Solicitó ${solicitante}; autorizó ${autorizador}`;
  }

  private etiquetaUsuario(usuario: CancelacionActor): string {
    const nombre = usuario.name || usuario.email || 'usuario';
    return usuario.id ? `${nombre} (${usuario.id})` : nombre;
  }

  private assertPuedeVerVenta(venta: Venta, usuario?: CancelacionActor): void {
    if (!usuario || usuario.tipo === 'admin') return;
    if (!usuario.id || venta.usuarioId !== usuario.id) {
      throw new NotFoundException('Venta no encontrada');
    }
  }

  private assertAdminCancelacion(usuario?: CancelacionActor): void {
    if (!usuario || usuario.tipo !== 'admin') {
      throw new ForbiddenException(
        'Solo un administrador puede cancelar ventas',
      );
    }
  }

  private async validarCancelacionVenta(
    venta: Venta,
    manager: EntityManager,
  ): Promise<void> {
    const [facturaRows, globalRows, cuentaRows, corteRows] = await Promise.all([
      manager.query(
        `SELECT "statusId" FROM facturas WHERE ventaid = $1 ORDER BY fecha DESC LIMIT 1`,
        [venta.id],
      ),
      manager.query(
        `SELECT 1 FROM factura_global_detalle d
           WHERE d.venta_id = $1 AND d.activo = true
           LIMIT 1`,
        [venta.id],
      ),
      manager.query(
        `SELECT 1 FROM cuenta_por_cobrar WHERE venta_id = $1 LIMIT 1`,
        [venta.id],
      ),
      manager.query(
        `SELECT cc.status FROM corte_caja_venta ccv
           JOIN corte_caja cc ON cc.id = ccv.corte_caja_id
           WHERE ccv.venta_id = $1
           ORDER BY cc.fecha_apertura DESC
           LIMIT 1`,
        [venta.id],
      ),
    ]);

    if (
      facturaRows.length > 0 &&
      Number(facturaRows[0].statusId) !== FacturaStatus.CANCELADA
    ) {
      throw new BadRequestException(
        'La venta tiene una factura asociada; elimina el borrador o cancela la factura antes de cancelar la venta',
      );
    }
    if (globalRows.length > 0) {
      throw new BadRequestException(
        'La venta pertenece a una factura global; cancela la factura global primero',
      );
    }
    if (venta.metodoPago === MetodoPago.CREDITO || cuentaRows.length > 0) {
      throw new BadRequestException(
        'Las ventas a crédito o con cuenta por cobrar no se pueden cancelar desde este flujo',
      );
    }
    if (corteRows.length > 0 && corteRows[0]?.status === 'CERRADA') {
      throw new BadRequestException(
        'La venta pertenece a un corte de caja cerrado',
      );
    }
  }

  async previewDescuento(
    productos: { productoId: string; cantidad: number }[],
    clienteId?: string,
  ): Promise<PreviewDescuentoResult> {
    let subtotal = 0;
    let descuentoTotal = 0;
    let ivaTotal = 0;
    const ivaGlobalRate = await this.getIvaRate();
    const descuentoPorProducto: PreviewProductoDescuento[] = [];

    let categoriaClienteId: string | undefined;
    if (clienteId) {
      try {
        const cliente = await this.clientesService.findOne(clienteId);
        categoriaClienteId = cliente?.categoriaClienteId;
      } catch {
        this.logger.error('Error fetching cliente en previewDescuento');
      }
    }

    for (const productoVenta of productos) {
      let producto;

      try {
        producto = await this.productosService.findOne(
          productoVenta.productoId,
        );
        if (!producto) {
          descuentoPorProducto.push({
            productoId: productoVenta.productoId,
            descuento: 0,
            descuentoProducto: 0,
            descuentoCategoria: 0,
            motivo: 'Producto no encontrado',
            mejorDescuento: {
              descuentoId: '',
              tipo: 'NINGUNO',
              porcentaje: 0,
              monto: 0,
              precioConDescuento: 0,
              motivo: 'No encontrado',
            },
            descuentoCategoriaInfo: null,
            preciosAlternativos: [],
          });
          continue;
        }
      } catch (error) {
        descuentoPorProducto.push({
          productoId: productoVenta.productoId,
          descuento: 0,
          descuentoProducto: 0,
          descuentoCategoria: 0,
          motivo: 'Producto no encontrado',
          mejorDescuento: {
            descuentoId: '',
            tipo: 'NINGUNO',
            porcentaje: 0,
            monto: 0,
            precioConDescuento: 0,
            motivo: 'No encontrado',
          },
          descuentoCategoriaInfo: null,
          preciosAlternativos: [],
        });
        continue;
      }

      const inventarioProducto =
        await this.inventarioAlmacenService.findByProductoId(
          productoVenta.productoId,
        );
      const precioVenta = inventarioProducto?.precioVenta || 0;
      const precioUnitario = inventarioProducto?.precioUnitarioLote || 0;
      const subtotalLinea = precioVenta * productoVenta.cantidad;

      let descuentoLinea = 0;
      let descuentoProductoMonto = 0;
      let descuentoCategoriaMonto = 0;
      let mejorDescuentoInfo: {
        descuentoId: string | null;
        tipo: string;
        porcentaje: number;
        monto: number;
        precioConDescuento: number;
        motivo: string;
      } = {
        descuentoId: '',
        tipo: 'NINGUNO',
        porcentaje: 0,
        monto: 0,
        precioConDescuento: subtotalLinea,
        motivo: 'Sin descuento',
      };
      let descuentoCategoriaInfo: {
        descuentoId: string | null;
        tipo: string;
        porcentaje: number;
        monto: number;
        motivo: string;
      } | null = null;
      let preciosAlternativos: {
        tipo: string;
        porcentaje: number;
        monto: number | null;
        precioConDescuento: number;
        motivo: string;
      }[] = [];

      try {
        const fechaCaducidad = parseDate(
          inventarioProducto?.lote?.fechaCaducidad,
        );
        const calculo =
          await this.descuentosService.calcularDescuentosAcumulables(
            productoVenta.productoId,
            productoVenta.cantidad,
            producto.laboratorioId,
            categoriaClienteId,
            fechaCaducidad,
            precioVenta,
          );

        if (calculo.descuentoProducto) {
          descuentoProductoMonto = Number(
            (calculo.descuentoProducto.monto || 0).toFixed(2),
          );
          mejorDescuentoInfo = {
            ...calculo.descuentoProducto,
            monto: descuentoProductoMonto,
          };
        }

        if (calculo.descuentoCategoria) {
          descuentoCategoriaInfo = calculo.descuentoCategoria;
          descuentoCategoriaMonto = Number(
            calculo.descuentoCategoria.monto.toFixed(2),
          );
          descuentoCategoriaInfo.monto = descuentoCategoriaMonto;
        }

        descuentoLinea = calculo.excedeLimite
          ? calculo.descuentoTotal
          : descuentoProductoMonto + descuentoCategoriaMonto;

        preciosAlternativos = [];
      } catch (error) {
        this.logger.error(`Error en descuento acumulable: ${error.message}`);
      }

      subtotal += subtotalLinea;
      descuentoTotal += descuentoLinea;

      const ivaTasa = this.resolverIvaTasa(inventarioProducto, ivaGlobalRate);
      const baseIvaLinea = Math.max(0, subtotalLinea - descuentoLinea);
      ivaTotal += this.round2(baseIvaLinea * (ivaTasa / 100));

      const motivos: string[] = [];
      if (mejorDescuentoInfo.tipo !== 'NINGUNO') {
        motivos.push(mejorDescuentoInfo.motivo);
      }
      if (descuentoCategoriaInfo) {
        motivos.push(descuentoCategoriaInfo.motivo);
      }

      descuentoPorProducto.push({
        productoId: productoVenta.productoId,
        descuento: descuentoLinea,
        descuentoProducto: descuentoProductoMonto,
        descuentoCategoria: descuentoCategoriaMonto,
        motivo: motivos.length > 0 ? motivos.join(' + ') : 'Sin descuento',
        mejorDescuento: mejorDescuentoInfo,
        descuentoCategoriaInfo,
        preciosAlternativos,
      });
    }

    const iva = this.round2(ivaTotal);
    const total = this.round2(subtotal - descuentoTotal + iva);

    return {
      subtotal,
      descuentoAplicado: descuentoTotal,
      iva,
      total,
      descuentoPorProducto,
    };
  }

  private convertirMetodoPago(metodo: MetodoPago): FormaPago {
    const mapa: Record<MetodoPago, FormaPago> = {
      [MetodoPago.EFECTIVO]: FormaPago.EFECTIVO,
      [MetodoPago.TARJETA]: FormaPago.TARJETA_CREDITO,
      [MetodoPago.TRANSFERENCIA]: FormaPago.TRANSFERENCIA,
      [MetodoPago.CREDITO]: FormaPago.EFECTIVO,
    };
    return mapa[metodo] || FormaPago.EFECTIVO;
  }

  private convertirFormaPagoAMetodoPago(forma: FormaPago): MetodoPago {
    if (forma === FormaPago.EFECTIVO) return MetodoPago.EFECTIVO;
    if (forma === FormaPago.TRANSFERENCIA) return MetodoPago.TRANSFERENCIA;
    return MetodoPago.TARJETA;
  }
}
