import { Test, TestingModule } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { VentasService } from './ventas.service';
import { Venta } from './entities/venta.entity';
import { DetalleVenta } from './entities/detalle-venta.entity';
import { PagoVenta } from './entities/pago-venta.entity';
import { DescuentoVentaDetalle } from '../descuentos/entities/descuento-venta-detalle.entity';
import { ProductosService } from '../productos/productos.service';
import { PresentacionesService } from '../productos/presentaciones.service';
import { PreciosLoteService } from '../precios-lote/precios-lote.service';
import { LotesService } from '../lotes/lotes.service';
import { DescuentosService } from '../descuentos/descuentos.service';
import { InventarioAlmacenService } from '../inventario-almacen/inventario-almacen.service';
import { MovimientosAlmacenService } from '../movimientos-almacen/movimientos-almacen.service';
import { ConfiguracionesService } from '../configuraciones/configuraciones.service';
import { ConfiguracionService } from '../configuracion/configuracion.service';
import { ClientesService } from '../clientes/clientes.service';
import { EmpresaService } from '../empresa/empresa.service';
import { CuentasCobrarService } from '../cuentas-cobrar/cuentas-cobrar.service';
import { CorteCajaService } from '../corte-caja/corte-caja.service';
import { CreditosService } from '../creditos/creditos.service';
import { AuthService } from '../auth/auth.service';
import { UserStatusId, UserTipo } from '../users/entities/user.entity';
import { CancelAuthorizationThrottleService } from './services/cancel-authorization-throttle.service';
import { MetodoPago } from '../common/enums/metodo-pago.enum';
import { DescuentoTipo } from '../common/enums/descuento-tipo.enum';
import {
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { Factura, FacturaStatus } from '../facturas/entities/factura.entity';

const mockQueryBuilder = {
  leftJoinAndSelect: jest.fn().mockReturnThis(),
  orderBy: jest.fn().mockReturnThis(),
  skip: jest.fn().mockReturnThis(),
  take: jest.fn().mockReturnThis(),
  andWhere: jest.fn().mockReturnThis(),
  where: jest.fn().mockReturnThis(),
  getMany: jest.fn(),
  getManyAndCount: jest.fn(),
  getOne: jest.fn(),
  select: jest.fn().mockReturnThis(),
  getRawOne: jest.fn(),
};

const mockVentasRepository = {
  create: jest.fn(),
  save: jest.fn(),
  findOne: jest.fn(),
  query: jest.fn(),
  createQueryBuilder: jest.fn(() => mockQueryBuilder),
};

const mockManager = {
  create: jest.fn(),
  save: jest.fn(),
  find: jest.fn(),
  findOne: jest.fn(),
  update: jest.fn(),
  delete: jest.fn(),
  query: jest.fn(),
};

const mockDetallesQueryBuilder = {
  select: jest.fn().mockReturnThis(),
  where: jest.fn().mockReturnThis(),
  andWhere: jest.fn().mockReturnThis(),
  getMany: jest.fn().mockResolvedValue([]),
};

const mockDetallesRepository = {
  create: jest.fn(),
  save: jest.fn(),
  find: jest.fn(),
  manager: mockManager,
  createQueryBuilder: jest.fn().mockReturnValue(mockDetallesQueryBuilder),
};

const mockPagosRepository = {
  create: jest.fn(),
  save: jest.fn(),
  find: jest.fn(),
};

const mockDescuentosVentaDetalleRepository = {
  create: jest.fn(),
  save: jest.fn(),
  find: jest.fn(),
};

const mockProductosService = {
  findOne: jest.fn(),
};

const mockPresentacionesService = {
  findDefault: jest.fn(),
  resolve: jest.fn(),
};

const mockPreciosLoteService = {
  getPrecio: jest.fn(),
  findByLotes: jest.fn(),
};

const mockDescuentosService = {
  calcularDescuentosAcumulables: jest.fn(),
  previewProductDiscount: jest.fn(),
};

const mockInventarioAlmacenService = {
  findByProductoId: jest.fn(),
  reducirStockFIFO: jest.fn(),
  reducirStockLotesSeleccionados: jest.fn(),
  getStockTotal: jest.fn(),
  agregarStock: jest.fn(),
  calcularPrecioVenta: jest.fn(),
};

const mockConfiguracionesService = {
  getIvaGlobal: jest.fn().mockResolvedValue(16),
};

const mockConfiguracionService = {
  getConfiguracion: jest
    .fn()
    .mockResolvedValue({ valor: { mensaje: '¡Gracias por su preferencia!' } }),
};

const mockClientesService = {
  findOne: jest.fn(),
};

const mockEmpresaService = {
  getDatosEmpresa: jest.fn().mockResolvedValue(null),
};

const mockLotesService = {
  findOne: jest.fn(),
};

const mockMovimientosAlmacenService = {
  create: jest.fn(),
};

const mockCuentasCobrarService = {
  create: jest.fn(),
  findByCliente: jest.fn(),
};

const mockCreditosService = {
  getDisponible: jest.fn().mockResolvedValue(10000),
  usarCredito: jest.fn(),
};

const mockAuthService = {
  validateUser: jest.fn(),
};

const mockCancelAuthThrottle = {
  assertAllowed: jest.fn(),
  recordFailure: jest.fn(),
  clearFailures: jest.fn(),
};

const mockInventarioAlmacenQueryBuilder = {
  select: jest.fn().mockReturnThis(),
  where: jest.fn().mockReturnThis(),
  andWhere: jest.fn().mockReturnThis(),
  getMany: jest.fn().mockResolvedValue([]),
};

const mockInventarioAlmacenRepository = {
  createQueryBuilder: jest
    .fn()
    .mockReturnValue(mockInventarioAlmacenQueryBuilder),
  find: jest.fn(),
};

const mockDataSource = {
  transaction: jest.fn(),
  query: jest.fn().mockResolvedValue([]),
};

describe('VentasService', () => {
  let service: VentasService;

  beforeAll(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        VentasService,
        { provide: DataSource, useValue: mockDataSource },
        { provide: 'VentaRepository', useValue: mockVentasRepository },
        { provide: 'DetalleVentaRepository', useValue: mockDetallesRepository },
        { provide: 'PagoVentaRepository', useValue: mockPagosRepository },
        {
          provide: 'DescuentoVentaDetalleRepository',
          useValue: mockDescuentosVentaDetalleRepository,
        },
        {
          provide: 'InventarioAlmacenRepository',
          useValue: mockInventarioAlmacenRepository,
        },
        { provide: ProductosService, useValue: mockProductosService },
        {
          provide: PresentacionesService,
          useValue: mockPresentacionesService,
        },
        { provide: PreciosLoteService, useValue: mockPreciosLoteService },
        { provide: DescuentosService, useValue: mockDescuentosService },
        {
          provide: InventarioAlmacenService,
          useValue: mockInventarioAlmacenService,
        },
        {
          provide: MovimientosAlmacenService,
          useValue: mockMovimientosAlmacenService,
        },
        {
          provide: ConfiguracionesService,
          useValue: mockConfiguracionesService,
        },
        {
          provide: ConfiguracionService,
          useValue: mockConfiguracionService,
        },
        { provide: ClientesService, useValue: mockClientesService },
        { provide: EmpresaService, useValue: mockEmpresaService },
        { provide: LotesService, useValue: mockLotesService },
        { provide: CuentasCobrarService, useValue: mockCuentasCobrarService },
        { provide: CreditosService, useValue: mockCreditosService },
        { provide: AuthService, useValue: mockAuthService },
        {
          provide: CancelAuthorizationThrottleService,
          useValue: mockCancelAuthThrottle,
        },
        {
          provide: CorteCajaService,
          useValue: {
            vincularVentaACorte: jest.fn().mockResolvedValue(undefined),
          },
        },
      ],
    }).compile();

    service = module.get<VentasService>(VentasService);
  });

  beforeEach(() => {
    jest.resetAllMocks();
    mockCancelAuthThrottle.assertAllowed.mockResolvedValue(undefined);
    mockCancelAuthThrottle.recordFailure.mockResolvedValue(undefined);
    mockCancelAuthThrottle.clearFailures.mockResolvedValue(undefined);
    mockPresentacionesService.findDefault.mockResolvedValue({
      id: 'presentacion-pieza',
      factorUnidades: 1,
      tipo: 'PIEZA',
    });
    mockPresentacionesService.resolve.mockResolvedValue({
      id: 'presentacion-pieza',
      factorUnidades: 1,
      tipo: 'PIEZA',
    });
    mockPreciosLoteService.getPrecio.mockResolvedValue(61.2);
    mockPreciosLoteService.findByLotes.mockResolvedValue([]);
    mockEmpresaService.getDatosEmpresa.mockResolvedValue(null);
    mockQueryBuilder.leftJoinAndSelect.mockReturnThis();
    mockQueryBuilder.orderBy.mockReturnThis();
    mockQueryBuilder.skip.mockReturnThis();
    mockQueryBuilder.take.mockReturnThis();
    mockQueryBuilder.andWhere.mockReturnThis();
    mockQueryBuilder.where.mockReturnThis();
    mockQueryBuilder.select.mockReturnThis();
    mockVentasRepository.createQueryBuilder.mockReturnValue(mockQueryBuilder);
    mockVentasRepository.query.mockResolvedValue([]);
    mockDetallesRepository.createQueryBuilder.mockReturnValue(
      mockDetallesQueryBuilder,
    );
    mockDetallesQueryBuilder.select.mockReturnThis();
    mockDetallesQueryBuilder.where.mockReturnThis();
    mockDetallesQueryBuilder.andWhere.mockReturnThis();
    mockDetallesQueryBuilder.getMany.mockResolvedValue([]);
    mockInventarioAlmacenRepository.createQueryBuilder.mockReturnValue(
      mockInventarioAlmacenQueryBuilder,
    );
    mockInventarioAlmacenQueryBuilder.select.mockReturnThis();
    mockInventarioAlmacenQueryBuilder.where.mockReturnThis();
    mockInventarioAlmacenQueryBuilder.andWhere.mockReturnThis();
    mockInventarioAlmacenQueryBuilder.getMany.mockResolvedValue([]);
    mockInventarioAlmacenRepository.find.mockResolvedValue([]);
  });

  describe('getNextFolio()', () => {
    it('should call nextval sequence', async () => {
      mockVentasRepository.query.mockResolvedValue([{ folio: 43 }]);
      const folio = await service.getNextFolio();
      expect(folio).toBe(43);
      expect(mockVentasRepository.query).toHaveBeenCalledWith(
        `SELECT nextval('ventas_folio_seq') AS folio`,
      );
    });
  });

  describe('convertirMetodoPago()', () => {
    it('should convert MetodoPago.EFECTIVO to FormaPago.EFECTIVO', () => {
      expect(service.convertirMetodoPago(MetodoPago.EFECTIVO)).toBe('01');
    });
    it('should convert MetodoPago.TARJETA to FormaPago.TARJETA', () => {
      expect(service.convertirMetodoPago(MetodoPago.TARJETA)).toBe('04');
    });
    it('should convert MetodoPago.TRANSFERENCIA to FormaPago.TRANSFERENCIA', () => {
      expect(service.convertirMetodoPago(MetodoPago.TRANSFERENCIA)).toBe('03');
    });
    it('should convert MetodoPago.CLIENTE_CUENTA to FormaPago.EFECTIVO (fallback)', () => {
      expect(service.convertirMetodoPago(MetodoPago.CLIENTE_CUENTA)).toBe('01');
    });
  });

  describe('convertirFormaPagoAMetodoPago()', () => {
    it('should convert 01 to MetodoPago.EFECTIVO', () => {
      expect(service.convertirFormaPagoAMetodoPago('01')).toBe(
        MetodoPago.EFECTIVO,
      );
    });
    it('should convert 04 to MetodoPago.TARJETA', () => {
      expect(service.convertirFormaPagoAMetodoPago('04')).toBe(
        MetodoPago.TARJETA,
      );
    });
    it('should convert 03 to MetodoPago.TRANSFERENCIA', () => {
      expect(service.convertirFormaPagoAMetodoPago('03')).toBe(
        MetodoPago.TRANSFERENCIA,
      );
    });
    it('should default unknown to MetodoPago.TARJETA', () => {
      expect(service.convertirFormaPagoAMetodoPago('99')).toBe(
        MetodoPago.TARJETA,
      );
    });
  });

  describe('getPagoEditable()', () => {
    it('rechaza usuarios que no son admin', async () => {
      await expect(
        service.getPagoEditable('venta-1', { tipo: 'usuario' }),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('bloquea ventas a crédito', async () => {
      mockVentasRepository.findOne.mockResolvedValue({
        id: 'venta-1',
        folio: 1,
        statusId: 1,
        metodoPago: MetodoPago.CREDITO,
      });
      mockPagosRepository.find.mockResolvedValue([
        { id: 'pago-1', formaPago: '01', monto: 100 },
      ]);
      mockDataSource.query.mockResolvedValue([]);

      const info = await service.getPagoEditable('venta-1', { tipo: 'admin' });

      expect(info.puedeEditar).toBe(false);
      expect(info.esCredito).toBe(true);
      expect(info.motivoBloqueo).toContain('crédito');
    });

    it('bloquea ventas con factura timbrada', async () => {
      mockVentasRepository.findOne.mockResolvedValue({
        id: 'venta-1',
        folio: 1,
        statusId: 1,
        metodoPago: MetodoPago.EFECTIVO,
      });
      mockPagosRepository.find.mockResolvedValue([
        { id: 'pago-1', formaPago: '01', monto: 100 },
      ]);
      mockDataSource.query
        .mockResolvedValueOnce([{ statusId: 2 }])
        .mockResolvedValueOnce([{ timbrada: 1 }])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([]);

      const info = await service.getPagoEditable('venta-1', { tipo: 'admin' });

      expect(info.facturaTimbrada).toBe(true);
      expect(info.puedeEditar).toBe(false);
      expect(info.motivoBloqueo).toContain('timbrada');
    });
  });

  describe('updatePagosVenta()', () => {
    it('actualiza pagos, método y factura borrador', async () => {
      const venta = {
        id: 'venta-1',
        folio: 1,
        statusId: 1,
        metodoPago: MetodoPago.EFECTIVO,
        total: 100,
        observaciones: null,
      };
      mockVentasRepository.findOne.mockResolvedValue(venta);
      mockPagosRepository.find.mockResolvedValue([
        { id: 'pago-1', formaPago: '01', monto: 100, referencia: null },
      ]);
      mockDataSource.query.mockResolvedValue([]);
      mockDataSource.transaction.mockImplementation(
        (cb: (manager: typeof mockManager) => Promise<boolean>) =>
          cb(mockManager),
      );
      mockManager.update.mockResolvedValue({ affected: 1 });
      const findOneSpy = jest
        .spyOn(service, 'findOne')
        .mockResolvedValue({ ...venta, pagos: [] } as unknown as Awaited<
          ReturnType<VentasService['findOne']>
        >);

      try {
        const result = (await service.updatePagosVenta(
          'venta-1',
          {
            pagos: [{ id: 'pago-1', formaPago: '04' as any, monto: 100 }],
          },
          { id: 'u1', tipo: 'admin', name: 'Admin' },
        )) as { facturaBorradorActualizada: boolean };

        expect(mockManager.update).toHaveBeenCalledWith(
          PagoVenta,
          'pago-1',
          expect.objectContaining({ formaPago: '04' }),
        );
        expect(mockManager.update).toHaveBeenCalledWith(
          Venta,
          'venta-1',
          expect.objectContaining({ metodoPago: MetodoPago.TARJETA }),
        );
        expect(mockManager.update).toHaveBeenCalledWith(
          Factura,
          { ventaId: 'venta-1', statusId: FacturaStatus.BORRADOR },
          { formaPago: '04' },
        );
        expect(result.facturaBorradorActualizada).toBe(true);
      } finally {
        findOneSpy.mockRestore();
      }
    });

    it('fusiona pagos duplicados al conservar una sola fila con la suma', async () => {
      const venta = {
        id: 'venta-1',
        folio: 1,
        statusId: 1,
        metodoPago: MetodoPago.EFECTIVO,
        total: 100,
        observaciones: null,
      };
      mockVentasRepository.findOne.mockResolvedValue(venta);
      mockPagosRepository.find.mockResolvedValue([
        { id: 'pago-1', formaPago: '01', monto: 50, referencia: 'A' },
        { id: 'pago-2', formaPago: '04', monto: 50, referencia: 'B' },
      ]);
      mockDataSource.query.mockResolvedValue([]);
      mockDataSource.transaction.mockImplementation(
        (cb: (manager: typeof mockManager) => Promise<boolean>) =>
          cb(mockManager),
      );
      mockManager.update.mockResolvedValue({ affected: 1 });
      mockManager.delete.mockResolvedValue({ affected: 1 });
      const findOneSpy = jest
        .spyOn(service, 'findOne')
        .mockResolvedValue({ ...venta, pagos: [] } as unknown as Awaited<
          ReturnType<VentasService['findOne']>
        >);

      try {
        await service.updatePagosVenta(
          'venta-1',
          {
            pagos: [{ id: 'pago-1', formaPago: '01' as any, monto: 100 }],
          },
          { id: 'u1', tipo: 'admin', name: 'Admin' },
        );

        expect(mockManager.update).toHaveBeenCalledWith(
          PagoVenta,
          'pago-1',
          expect.objectContaining({ formaPago: '01', monto: 100 }),
        );
        expect(mockManager.delete).toHaveBeenCalledWith(PagoVenta, ['pago-2']);
        expect(mockManager.update).toHaveBeenCalledWith(
          Venta,
          'venta-1',
          expect.objectContaining({ metodoPago: MetodoPago.EFECTIVO }),
        );
      } finally {
        findOneSpy.mockRestore();
      }
    });

    it('rechaza si la suma final no coincide con el total', async () => {
      const venta = {
        id: 'venta-1',
        folio: 1,
        statusId: 1,
        metodoPago: MetodoPago.EFECTIVO,
        total: 100,
        observaciones: null,
      };
      mockVentasRepository.findOne.mockResolvedValue(venta);
      mockPagosRepository.find.mockResolvedValue([
        { id: 'pago-1', formaPago: '01', monto: 50, referencia: null },
        { id: 'pago-2', formaPago: '04', monto: 50, referencia: null },
      ]);
      mockDataSource.query.mockResolvedValue([]);

      await expect(
        service.updatePagosVenta(
          'venta-1',
          {
            pagos: [{ id: 'pago-1', formaPago: '01' as any, monto: 50 }],
          },
          { id: 'u1', tipo: 'admin', name: 'Admin' },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('findAll()', () => {
    const baseRow = {
      id: 'venta-1',
      folio: '1',
      subtotal: '100.00',
      descuentoaplicado: '0.00',
      iva: '16.00',
      total: '116.00',
      metodopago: 'EFECTIVO',
      statusid: 1,
      createdat: new Date('2024-01-15T10:00:00Z'),
      updatedat: new Date('2024-01-15T10:00:00Z'),
      clienteid: null,
      usuarioid: 'user-1',
      cuenta_id: null,
      monto_pendiente: null,
      cuenta_status: null,
      cl_id: null,
      cl_nombre: null,
      cl_ap: null,
      cl_am: null,
      cl_empresa: null,
      u_id: 'user-1',
      u_name: 'Admin',
      fg_id: null,
      fg_estado: null,
      fg_serie: null,
      fg_folio: null,
    };

    const mockFindAllQuery = (
      rows: Record<string, unknown>[] = [baseRow],
      total = rows.length,
    ) => {
      mockDataSource.query.mockImplementation((sql: string) =>
        sql.includes('COUNT(*)')
          ? Promise.resolve([{ total: String(total) }])
          : Promise.resolve(rows),
      );
    };

    beforeEach(() => {
      mockQueryBuilder.getMany.mockResolvedValue([]);
    });

    it('should return paginated sales', async () => {
      mockFindAllQuery();
      const result = await service.findAll(0, 10);
      expect(result.data).toHaveLength(1);
      expect(result.total).toBe(1);
      expect(mockDataSource.query).toHaveBeenCalledWith(
        expect.stringContaining('LIMIT 10'),
        expect.any(Array),
      );
    });

    it('should apply date filters', async () => {
      mockFindAllQuery();
      await service.findAll(0, 10, {
        fechaFrom: '2024-01-01',
        fechaTo: '2024-12-31',
      });
      const [sql, params] = mockDataSource.query.mock.calls[0] as [
        string,
        unknown[],
      ];
      expect(sql).toContain('DATE(v.createdat) >= $1');
      expect(sql).toContain('DATE(v.createdat) <= $2');
      expect(params).toEqual(['2024-01-01', '2024-12-31']);
    });

    it('should apply clienteId filter', async () => {
      mockFindAllQuery();
      await service.findAll(0, 20, { clienteId: 'cliente-1' });
      const [sql, params] = mockDataSource.query.mock.calls[0] as [
        string,
        unknown[],
      ];
      expect(sql).toContain('v.clienteid = $1');
      expect(params).toEqual(['cliente-1']);
    });

    it('should apply usuarioId filter', async () => {
      mockFindAllQuery();
      await service.findAll(0, 20, { usuarioId: 'user-1' });
      const [sql, params] = mockDataSource.query.mock.calls[0] as [
        string,
        unknown[],
      ];
      expect(sql).toContain('v.usuarioid = $1');
      expect(params).toEqual(['user-1']);
    });

    it('fuerza el usuario autenticado para vendedores', async () => {
      mockFindAllQuery();
      await service.findAll(
        0,
        20,
        { usuarioId: 'otro-usuario' },
        { id: 'user-1', tipo: 'usuario' },
      );
      const [, params] = mockDataSource.query.mock.calls[0] as [
        string,
        unknown[],
      ];
      expect(params).toEqual(['user-1']);
    });

    it('should use default pagination when not specified', async () => {
      mockFindAllQuery();
      await service.findAll();
      const [sql] = mockDataSource.query.mock.calls[0] as [string, unknown[]];
      expect(sql).not.toContain('LIMIT');
      expect(sql).not.toContain('OFFSET');
    });

    it('filtra pendientes reales sin factura activa ni global', async () => {
      mockFindAllQuery();
      await service.findAll(0, 20, { facturaStatusId: '0' });
      const [sql, params] = mockDataSource.query.mock.calls[0] as [
        string,
        unknown[],
      ];
      expect(sql).not.toContain('LEFT JOIN facturas');
      expect(sql).toContain('NOT EXISTS');
      expect(sql).toContain('f."statusId" IN (1, 2)');
      expect(params).toEqual([]);
    });

    it('filtra canceladas actuales sin factura activa', async () => {
      mockFindAllQuery();
      await service.findAll(0, 20, { facturaStatusId: '3' });
      const [sql] = mockDataSource.query.mock.calls[0] as [string, unknown[]];
      expect(sql).not.toContain('LEFT JOIN facturas');
      expect(sql).toContain('f."statusId" = 3');
      expect(sql).toContain('NOT EXISTS');
    });

    it('filtra factura activa con EXISTS y parametriza el estado', async () => {
      mockFindAllQuery();
      await service.findAll(0, 20, { facturaStatusId: '2' });
      const [sql, params] = mockDataSource.query.mock.calls[0] as [
        string,
        unknown[],
      ];
      expect(sql).not.toContain('LEFT JOIN facturas');
      expect(sql).toContain('EXISTS');
      expect(sql).toContain('f."statusId" = $1');
      expect(params).toEqual([2]);
    });

    it('should apply statusId filter as number', async () => {
      mockFindAllQuery();
      await service.findAll(0, 20, { statusId: '1' });
      const [sql, params] = mockDataSource.query.mock.calls[0] as [
        string,
        unknown[],
      ];
      expect(sql).toContain('v.statusid = $1');
      expect(params).toEqual([1]);
    });
  });

  describe('computeUtilidadVentas()', () => {
    beforeEach(() => {
      mockDetallesQueryBuilder.getMany.mockReset();
      mockInventarioAlmacenQueryBuilder.getMany.mockReset();
    });

    it('should compute utilidadBruta using precioVenta from inventario_almacen', async () => {
      const detallesData = [
        {
          ventaId: 'venta-1',
          loteId: 'lote-1',
          productoId: 'prod-1',
          cantidad: 5,
          precioUnitario: 208.8,
          costoUnitario: 160,
          descuentoLinea: 0,
          subtotal: 939.6,
        },
      ];

      mockDetallesQueryBuilder.getMany.mockResolvedValue(detallesData);

      const data = [{ id: 'venta-1', folio: 1 }] as any[];
      await (service as any).computeUtilidadVentas(data);

      expect(data[0].utilidad).toBe(244);
      expect(data[0].utilidadBruta).toBe(244);
    });

    it('should handle multiple detalles for same venta', async () => {
      const detallesData = [
        {
          ventaId: 'venta-1',
          loteId: 'lote-1',
          productoId: 'prod-1',
          cantidad: 5,
          precioUnitario: 208.8,
          costoUnitario: 160,
          descuentoLinea: 0,
          subtotal: 939.6,
        },
        {
          ventaId: 'venta-1',
          loteId: 'lote-2',
          productoId: 'prod-2',
          cantidad: 3,
          precioUnitario: 100,
          costoUnitario: 120,
          descuentoLinea: 0,
          subtotal: 300,
        },
      ];

      mockDetallesQueryBuilder.getMany.mockResolvedValue(detallesData);

      const data = [{ id: 'venta-1', folio: 1 }] as any[];
      await (service as any).computeUtilidadVentas(data);

      expect(data[0].utilidad).toBe(184);
      expect(data[0].utilidadBruta).toBe(184);
    });

    it('should handle multiple ventas', async () => {
      const detallesData = [
        {
          ventaId: 'venta-1',
          loteId: 'lote-1',
          productoId: 'prod-1',
          cantidad: 5,
          precioUnitario: 208.8,
          costoUnitario: 160,
          descuentoLinea: 0,
          subtotal: 939.6,
        },
        {
          ventaId: 'venta-2',
          loteId: 'lote-2',
          productoId: 'prod-2',
          cantidad: 2,
          precioUnitario: 300,
          costoUnitario: 200,
          descuentoLinea: 0,
          subtotal: 600,
        },
      ];

      mockDetallesQueryBuilder.getMany.mockResolvedValue(detallesData);

      const data = [
        { id: 'venta-1', folio: 1 },
        { id: 'venta-2', folio: 2 },
      ] as any[];
      await (service as any).computeUtilidadVentas(data);

      expect(data[0].utilidad).toBe(244);
      expect(data[1].utilidad).toBe(200);
    });

    it('should handle empty data array', async () => {
      const data: any[] = [];

      await (service as any).computeUtilidadVentas(data);
      expect(mockDetallesQueryBuilder.getMany).not.toHaveBeenCalled();
    });

    it('should compute utilidad simplificada', async () => {
      const detallesData = [
        {
          ventaId: 'venta-1',
          loteId: 'lote-1',
          productoId: 'prod-1',
          cantidad: 1,
          precioUnitario: 116,
          costoUnitario: 120,
          descuentoLinea: 0,
          subtotal: 116,
        },
      ];

      mockDetallesQueryBuilder.getMany.mockResolvedValue(detallesData);

      const data = [{ id: 'venta-1', folio: 1 }] as any[];
      await (service as any).computeUtilidadVentas(data);

      expect(data[0].utilidad).toBe(-4);
      expect(data[0].utilidadBruta).toBe(-4);
    });

    it('should subtract descuentoLinea from utilidadBruta for utilidad real', async () => {
      const detallesData = [
        {
          ventaId: 'venta-1',
          loteId: 'lote-1',
          productoId: 'prod-1',
          cantidad: 1,
          precioUnitario: 100,
          costoUnitario: 80,
          descuentoLinea: 10,
          subtotal: 90,
        },
      ];

      mockDetallesQueryBuilder.getMany.mockResolvedValue(detallesData);

      const data = [{ id: 'venta-1', folio: 1 }] as any[];
      await (service as any).computeUtilidadVentas(data);

      expect(data[0].utilidad).toBe(10);
      expect(data[0].utilidadBruta).toBe(20);
    });
  });

  describe('findResumen()', () => {
    it('fuerza el usuario autenticado para vendedores', async () => {
      mockDataSource.query.mockResolvedValue([]);

      await service.findResumen(
        { usuarioId: 'otro-usuario' },
        { id: 'user-1', tipo: 'usuario' },
      );

      const [sql, params] = mockDataSource.query.mock.calls[0] as [
        string,
        unknown[],
      ];
      expect(sql).toContain('v.usuarioid = $1');
      expect(params).toEqual(['user-1']);
    });
  });

  describe('findOne()', () => {
    const mockVenta = {
      id: 'venta-1',
      folio: 42,
      subtotal: 100,
      descuentoAplicado: 10,
      iva: 16,
      total: 106,
      cliente: { id: 'c-1', nombre: 'Test' },
      usuario: { id: 'u-1', name: 'Admin' },
      usuarioId: 'user-1',
    };

    const mockDetalles = [
      {
        id: 'det-1',
        ventaId: 'venta-1',
        productoId: 'prod-1',
        cantidad: 5,
        precioUnitario: 20,
        descuentoLinea: 5,
        subtotal: 95,
        importeBruto: 100,
        producto: { id: 'prod-1', nombre: 'Producto' },
        lote: { id: 'lote-1', codigo: 'L001' },
      },
    ];

    const mockPagos = [{ id: 'pago-1', monto: 106, formaPago: '01' }];
    const mockDescuentos = [{ id: 'dvd-1', monto: 5, porcentaje: 10 }];

    beforeEach(() => {
      mockVentasRepository.findOne.mockResolvedValue(mockVenta);
      mockDetallesRepository.find.mockResolvedValue(mockDetalles);
      mockPagosRepository.find.mockResolvedValue(mockPagos);
      mockDescuentosVentaDetalleRepository.find.mockResolvedValue(
        mockDescuentos,
      );
    });

    it('should return sale with full relations', async () => {
      const result = await service.findOne('venta-1');

      expect(result.folio).toBe(42);
      expect(result.detalles).toHaveLength(1);
      expect(result.pagos).toHaveLength(1);
      expect(result.descuentos).toHaveLength(1);
      expect(result.cliente.nombre).toBe('Test');
    });

    it('should throw NotFoundException when venta not found', async () => {
      mockVentasRepository.findOne.mockResolvedValue(null);
      await expect(service.findOne('nonexistent')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should convert numeric fields', async () => {
      const result = await service.findOne('venta-1');
      expect(typeof result.subtotal).toBe('number');
      expect(typeof result.total).toBe('number');
      expect(typeof result.detalles[0].cantidad).toBe('number');
      expect(typeof result.pagos[0].monto).toBe('number');
      expect(typeof result.descuentos[0].monto).toBe('number');
    });

    it('should find descuentos using detalle IDs', async () => {
      await service.findOne('venta-1');
      expect(mockDescuentosVentaDetalleRepository.find).toHaveBeenCalled();
    });

    it('should skip descuentos query when no detalles exist', async () => {
      mockDetallesRepository.find.mockResolvedValue([]);
      await service.findOne('venta-1');
      expect(mockDescuentosVentaDetalleRepository.find).not.toHaveBeenCalled();
    });

    it('permite al dueño y bloquea a otro vendedor', async () => {
      await expect(
        service.findOne('venta-1', { id: 'user-1', tipo: 'usuario' }),
      ).resolves.toBeDefined();

      await expect(
        service.findOne('venta-1', { id: 'user-2', tipo: 'usuario' }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('findByFolio()', () => {
    it('should find sale by folio number', async () => {
      mockVentasRepository.findOne.mockResolvedValue({ id: 'v-1', folio: 42 });
      const result = await service.findByFolio(42);
      expect(result).not.toBeNull();
      expect(result.folio).toBe(42);
    });

    it('should return null when folio not found', async () => {
      mockVentasRepository.findOne.mockResolvedValue(null);
      const result = await service.findByFolio(999);
      expect(result).toBeNull();
    });

    it('should load relations', async () => {
      await service.findByFolio(42);
      expect(mockVentasRepository.findOne).toHaveBeenCalledWith({
        where: { folio: 42 },
        relations: ['cliente', 'usuario', 'detalles', 'pagos'],
      });
    });

    it('oculta una venta de otro vendedor', async () => {
      mockVentasRepository.findOne.mockResolvedValue({
        id: 'v-1',
        folio: 42,
        usuarioId: 'user-1',
      });

      await expect(
        service.findByFolio(42, { id: 'user-2', tipo: 'usuario' }),
      ).resolves.toBeNull();
    });
  });

  describe('findByFolioAndUserId()', () => {
    beforeEach(() => {
      mockQueryBuilder.getOne.mockResolvedValue({ id: 'v-1', folio: 42 });
    });

    it('should find sale by folio and userId', async () => {
      const result = await service.findByFolioAndUserId(42, 'user-1');
      expect(result).not.toBeNull();
      expect(result.folio).toBe(42);
      expect(mockQueryBuilder.where).toHaveBeenCalledWith(
        'venta.folio = :folio',
        { folio: 42 },
      );
      expect(mockQueryBuilder.andWhere).toHaveBeenCalledWith(
        'venta.usuarioId = :userId',
        { userId: 'user-1' },
      );
    });

    it('should apply date range filters', async () => {
      await service.findByFolioAndUserId(
        42,
        'user-1',
        '2024-01-01',
        '2024-12-31',
      );
      expect(mockQueryBuilder.andWhere).toHaveBeenCalledWith(
        'DATE(venta.createdAt) >= :fechaFrom',
        { fechaFrom: '2024-01-01' },
      );
      expect(mockQueryBuilder.andWhere).toHaveBeenCalledWith(
        'DATE(venta.createdAt) <= :fechaTo',
        { fechaTo: '2024-12-31' },
      );
    });

    it('should return null when not found', async () => {
      mockQueryBuilder.getOne.mockResolvedValue(null);
      const result = await service.findByFolioAndUserId(999, 'user-x');
      expect(result).toBeNull();
    });

    it('no permite consultar el folio de otro vendedor', async () => {
      const result = await service.findByFolioAndUserId(
        42,
        'user-2',
        undefined,
        undefined,
        { id: 'user-1', tipo: 'usuario' },
      );
      expect(result).toBeNull();
      expect(mockQueryBuilder.getOne).not.toHaveBeenCalled();
    });
  });

  describe('cancel()', () => {
    const baseVenta = {
      id: 'venta-1',
      folio: 42,
      statusId: 1,
      detalles: [
        {
          id: 'det-1',
          productoId: 'prod-1',
          loteId: 'lote-1',
          cantidad: 5,
          producto: { id: 'prod-1' },
          lote: { id: 'lote-1' },
          lotesUtilizados: [
            { loteId: 'lote-1', cantidad: 3, lote: { id: 'lote-1' } },
            { loteId: 'lote-2', cantidad: 2, lote: { id: 'lote-2' } },
          ],
        },
      ],
    };

    beforeEach(() => {
      mockVentasRepository.findOne = async () => ({
        ...baseVenta,
        detalles: baseVenta.detalles.map((d) => ({
          ...d,
          lotesUtilizados: d.lotesUtilizados.map((l) => ({ ...l })),
        })),
      });
      mockDataSource.transaction = jest.fn((cb) => cb(mockManager));
      mockManager.save = jest.fn();
      mockManager.create = jest.fn().mockReturnValue({});
      mockManager.findOne = jest.fn((entity: unknown) =>
        entity === Venta
          ? Promise.resolve({
              ...baseVenta,
              detalles: baseVenta.detalles.map((d) => ({
                ...d,
                lotesUtilizados: d.lotesUtilizados.map((l) => ({ ...l })),
              })),
            })
          : Promise.resolve(null),
      );
      mockManager.query = jest.fn().mockResolvedValue([]);
      mockManager.update = jest.fn().mockResolvedValue({ affected: 1 });
      mockClientesService.findOne = jest.fn();
      mockInventarioAlmacenService.findByProductoId = jest.fn();
      mockInventarioAlmacenService.agregarStock = jest.fn();
      mockProductosService.findOne = jest.fn();
      mockDescuentosService.calcularDescuentosAcumulables = jest.fn();
    });

    it('should cancel and revert stock', async () => {
      const result = await service.cancel(
        'venta-1',
        { id: 'admin-1', tipo: 'admin' },
        'Test cancel',
      );

      expect(mockInventarioAlmacenService.agregarStock).toHaveBeenCalledTimes(
        2,
      );
      expect(mockInventarioAlmacenService.agregarStock).toHaveBeenCalledWith(
        'prod-1',
        'lote-1',
        2,
        3,
        undefined,
        undefined,
        mockManager,
      );
      expect(mockManager.create).toHaveBeenCalledTimes(2);
      expect(mockManager.save).toHaveBeenCalled();
    });

    it('should throw NotFoundException for non-existent venta', async () => {
      mockVentasRepository.findOne = async () => null;
      await expect(
        service.cancel('bad-id', { id: 'admin-1', tipo: 'admin' }),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw BadRequestException for already cancelled venta', async () => {
      mockVentasRepository.findOne = async () => ({
        ...baseVenta,
        statusId: 2,
      });
      await expect(
        service.cancel('venta-1', { id: 'admin-1', tipo: 'admin' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('rechaza usuarios que no son admin', async () => {
      await expect(
        service.cancel('venta-1', { id: 'user-1', tipo: 'usuario' }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('bloquea venta con factura no cancelada', async () => {
      mockManager.query
        .mockResolvedValueOnce([{ statusId: FacturaStatus.TIMBRADA }])
        .mockResolvedValue([]);

      await expect(
        service.cancel('venta-1', { id: 'admin-1', tipo: 'admin' }),
      ).rejects.toThrow('factura asociada');
    });

    it('bloquea venta con factura global activa', async () => {
      mockManager.query
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ '?column?': 1 }])
        .mockResolvedValue([]);

      await expect(
        service.cancel('venta-1', { id: 'admin-1', tipo: 'admin' }),
      ).rejects.toThrow('factura global');
    });

    it('bloquea venta a crédito o con cuenta por cobrar', async () => {
      mockManager.query
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ '?column?': 1 }])
        .mockResolvedValue([]);

      await expect(
        service.cancel('venta-1', { id: 'admin-1', tipo: 'admin' }),
      ).rejects.toThrow('crédito');
    });

    it('bloquea venta de un corte cerrado', async () => {
      mockManager.query
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ status: 'CERRADA' }]);

      await expect(
        service.cancel('venta-1', { id: 'admin-1', tipo: 'admin' }),
      ).rejects.toThrow('corte de caja cerrado');
    });

    it('marca el movimiento exacto usando detalle_venta_lote', async () => {
      mockVentasRepository.findOne = async () => ({
        ...baseVenta,
        detalles: [
          {
            ...baseVenta.detalles[0],
            lotesUtilizados: [
              {
                loteId: 'lote-1',
                cantidad: 3,
                movimientoId: 'mov-venta-1',
                lote: { id: 'lote-1' },
              },
            ],
          },
        ],
      });

      await service.cancel('venta-1', { id: 'admin-1', tipo: 'admin' });

      expect(mockManager.update).toHaveBeenCalledWith(
        expect.anything(),
        { id: 'mov-venta-1', revertido: false },
        expect.objectContaining({ revertido: true, revertidoPor: 'admin-1' }),
      );
    });

    it('should skip zero-cantidad lotes', async () => {
      const ventaWithZeroLotes = {
        ...baseVenta,
        detalles: [
          {
            ...baseVenta.detalles[0],
            lotesUtilizados: [
              { loteId: 'lote-1', cantidad: 0, lote: { id: 'lote-1' } },
            ],
          },
        ],
      };
      mockVentasRepository.findOne = async () => ventaWithZeroLotes;

      await service.cancel('venta-1', { id: 'admin-1', tipo: 'admin' });
      expect(mockInventarioAlmacenService.agregarStock).not.toHaveBeenCalled();
    });

    it('should fallback to detalle.loteId when lotesUtilizados empty', async () => {
      const ventaWithoutLotesUtilizados = {
        ...baseVenta,
        detalles: [
          {
            ...baseVenta.detalles[0],
            lotesUtilizados: [],
          },
        ],
      };
      mockVentasRepository.findOne = async () => ventaWithoutLotesUtilizados;

      await service.cancel('venta-1', { id: 'admin-1', tipo: 'admin' });
      expect(mockInventarioAlmacenService.agregarStock).toHaveBeenCalledTimes(
        1,
      );
    });

    describe('cancelarConAutorizacion()', () => {
      const ventaPropia = {
        ...baseVenta,
        usuarioId: 'seller-1',
      };

      const prepararVenta = () => {
        const clonarVenta = () => ({
          ...ventaPropia,
          detalles: ventaPropia.detalles.map((d) => ({
            ...d,
            lotesUtilizados: d.lotesUtilizados.map((l) => ({ ...l })),
          })),
        });
        mockVentasRepository.findOne = jest
          .fn()
          .mockImplementation(() => Promise.resolve(clonarVenta()));
        mockManager.findOne = jest.fn((entity: unknown) =>
          entity === Venta ? Promise.resolve(clonarVenta()) : null,
        );
        mockManager.query = jest.fn().mockResolvedValue([]);
        mockManager.save = jest.fn();
        mockManager.create = jest.fn().mockReturnValue({});
      };

      const adminActivo = {
        id: 'admin-1',
        name: 'Admin',
        email: 'admin@test.com',
        tipo: UserTipo.ADMIN,
        statusId: UserStatusId.ACTIVE,
      };

      it('cancela una venta propia con autorización admin y audita a ambos', async () => {
        prepararVenta();
        mockAuthService.validateUser.mockResolvedValue(adminActivo);

        await service.cancelarConAutorizacion(
          'venta-1',
          {
            adminEmailOrUsername: 'admin@test.com',
            adminPassword: 'secret',
            motivo: 'Error de captura',
          },
          { id: 'seller-1', tipo: UserTipo.USER, name: 'Vendedor' },
          '127.0.0.1',
        );

        expect(mockAuthService.validateUser).toHaveBeenCalledWith(
          'admin@test.com',
          'secret',
        );
        expect(mockCancelAuthThrottle.clearFailures).toHaveBeenCalledWith(
          'seller-1',
        );
        expect(mockInventarioAlmacenService.agregarStock).toHaveBeenCalledTimes(
          2,
        );
        expect(mockManager.update).not.toHaveBeenCalledWith(
          expect.anything(),
          expect.anything(),
          expect.objectContaining({ revertidoPor: 'seller-1' }),
        );

        const [, ventaGuardada] = mockManager.save.mock.calls.find(
          ([entidad]) => entidad === Venta,
        );
        expect(ventaGuardada.statusId).toBe(2);
        expect(ventaGuardada.observaciones).toContain('Solicitó Vendedor');
        expect(ventaGuardada.observaciones).toContain('autorizó Admin');
      });

      it('rechaza credenciales admin inválidas y registra el fallo', async () => {
        prepararVenta();
        mockAuthService.validateUser.mockResolvedValue(null);

        await expect(
          service.cancelarConAutorizacion(
            'venta-1',
            {
              adminEmailOrUsername: 'admin@test.com',
              adminPassword: 'mala',
              motivo: 'Error de captura',
            },
            { id: 'seller-1', tipo: UserTipo.USER, name: 'Vendedor' },
            '127.0.0.1',
          ),
        ).rejects.toThrow(ForbiddenException);

        expect(mockCancelAuthThrottle.recordFailure).toHaveBeenCalledWith(
          'seller-1',
          '127.0.0.1',
        );
        expect(mockManager.save).not.toHaveBeenCalled();
      });

      it('rechaza un administrador inactivo', async () => {
        prepararVenta();
        mockAuthService.validateUser.mockResolvedValue({
          ...adminActivo,
          statusId: UserStatusId.INACTIVE,
        });

        await expect(
          service.cancelarConAutorizacion(
            'venta-1',
            {
              adminEmailOrUsername: 'admin@test.com',
              adminPassword: 'secret',
              motivo: 'Error de captura',
            },
            { id: 'seller-1', tipo: UserTipo.USER, name: 'Vendedor' },
          ),
        ).rejects.toThrow('No se pudo autorizar');

        expect(mockCancelAuthThrottle.recordFailure).toHaveBeenCalled();
      });

      it('rechaza credenciales de un usuario que no es admin', async () => {
        prepararVenta();
        mockAuthService.validateUser.mockResolvedValue({
          ...adminActivo,
          tipo: UserTipo.USER,
        });

        await expect(
          service.cancelarConAutorizacion(
            'venta-1',
            {
              adminEmailOrUsername: 'vendedor@test.com',
              adminPassword: 'secret',
              motivo: 'Error de captura',
            },
            { id: 'seller-1', tipo: UserTipo.USER, name: 'Vendedor' },
          ),
        ).rejects.toThrow('No se pudo autorizar');
      });

      it('rechaza cancelar una venta ajena', async () => {
        prepararVenta();

        await expect(
          service.cancelarConAutorizacion(
            'venta-1',
            {
              adminEmailOrUsername: 'admin@test.com',
              adminPassword: 'secret',
              motivo: 'Error de captura',
            },
            { id: 'seller-2', tipo: UserTipo.USER, name: 'Otro' },
          ),
        ).rejects.toThrow('Solo puedes cancelar ventas propias');

        expect(mockAuthService.validateUser).not.toHaveBeenCalled();
      });

      it('rechaza que un admin use el flujo de autorización', async () => {
        await expect(
          service.cancelarConAutorizacion(
            'venta-1',
            {
              adminEmailOrUsername: 'admin@test.com',
              adminPassword: 'secret',
              motivo: 'Error de captura',
            },
            { id: 'admin-1', tipo: UserTipo.ADMIN, name: 'Admin' },
          ),
        ).rejects.toThrow('cancelación administrativa directa');

        expect(mockCancelAuthThrottle.assertAllowed).not.toHaveBeenCalled();
      });

      it('bloquea cuando el rate limit está excedido sin validar credenciales', async () => {
        prepararVenta();
        mockCancelAuthThrottle.assertAllowed.mockRejectedValue(
          new ForbiddenException('Demasiados intentos'),
        );

        await expect(
          service.cancelarConAutorizacion(
            'venta-1',
            {
              adminEmailOrUsername: 'admin@test.com',
              adminPassword: 'secret',
              motivo: 'Error de captura',
            },
            { id: 'seller-1', tipo: UserTipo.USER, name: 'Vendedor' },
          ),
        ).rejects.toThrow('Demasiados intentos');

        expect(mockAuthService.validateUser).not.toHaveBeenCalled();
      });
    });
  });

  describe('previewDescuento()', () => {
    const productos = [
      { productoId: 'prod-1', cantidad: 5 },
      { productoId: 'prod-2', cantidad: 3 },
    ];

    beforeEach(() => {
      mockConfiguracionesService.getIvaGlobal.mockResolvedValue(16);
      mockInventarioAlmacenService.findByProductoId.mockImplementation((id) => {
        if (id === 'prod-1')
          return Promise.resolve({
            precioUnitarioLote: 45,
            precioVenta: 61.2,
            almacenTipo: 2,
          });
        if (id === 'prod-2')
          return Promise.resolve({
            precioUnitarioLote: 183.65,
            precioVenta: 250.6,
            almacenTipo: 2,
          });
        return null;
      });

      mockProductosService.findOne.mockResolvedValue({
        id: 'prod-1',
        nombre: 'Producto Test',
      });

      mockClientesService.findOne.mockResolvedValue({
        id: 'cliente-1',
        nombre: 'Test Client',
        categoriaClienteId: 'cat-5',
      });

      mockDescuentosService.calcularDescuentosAcumulables.mockResolvedValue({
        descuentoProducto: { tipo: 'VOLUMEN', porcentaje: 10, monto: 30.6 },
        descuentoCategoria: { tipo: 'CATEGORIA', porcentaje: 15, monto: 41.31 },
        descuentoTotal: 71.91,
        precioOriginal: 306,
        precioFinal: 234.09,
        excedeLimite: false,
      });
    });

    it('should calculate discount preview for products', async () => {
      const result = await service.previewDescuento(productos, 'cliente-1');

      expect(result.descuentoPorProducto).toHaveLength(2);
      expect(result.subtotal).toBeDefined();
      expect(result.total).toBeDefined();
      expect(mockClientesService.findOne).toHaveBeenCalledWith('cliente-1');
    });

    it('usa la tasa de IVA del inventario en la vista previa', async () => {
      mockDescuentosService.calcularDescuentosAcumulables.mockResolvedValue({
        descuentoProducto: null,
        descuentoCategoria: null,
        descuentoTotal: 0,
        precioOriginal: 61.2,
        precioFinal: 61.2,
        excedeLimite: false,
      });
      mockInventarioAlmacenService.findByProductoId.mockResolvedValue({
        precioUnitarioLote: 45,
        precioVenta: 61.2,
        ivaCfdi: 8,
        almacenTipo: 2,
      });

      const result = await service.previewDescuento([
        { productoId: 'prod-1', cantidad: 1 },
      ]);

      expect(result.iva).toBe(4.9);
      expect(result.total).toBe(66.1);
    });

    it('should generate descuentoPorProducto entries', async () => {
      const result = await service.previewDescuento(
        [productos[0]],
        'cliente-1',
      );
      const entry = result.descuentoPorProducto[0];
      expect(entry.productoId).toBe('prod-1');
      expect(entry.mejorDescuento).toBeDefined();
      expect(typeof entry.descuento).toBe('number');
      expect(typeof entry.descuentoProducto).toBe('number');
    });

    it('should handle productos not found in inventario', async () => {
      mockInventarioAlmacenService.findByProductoId.mockResolvedValue(null);

      const result = await service.previewDescuento(productos, 'cliente-1');
      expect(result.descuentoPorProducto).toHaveLength(2);
    });

    it('should handle missing cliente gracefully', async () => {
      mockClientesService.findOne.mockRejectedValue(new Error('Not found'));

      const result = await service.previewDescuento(productos, 'cliente-x');
      expect(result.descuentoPorProducto).toHaveLength(2);
    });

    it('should handle empty producto list', async () => {
      const result = await service.previewDescuento([], 'cliente-1');
      expect(result.descuentoPorProducto).toHaveLength(0);
      expect(result.subtotal).toBe(0);
      expect(result.total).toBe(0);
    });

    it('should work without clienteId', async () => {
      const result = await service.previewDescuento(productos);
      expect(result.descuentoPorProducto).toHaveLength(2);
    });
  });

  describe('create()', () => {
    const usuarioId = 'user-1';
    const baseProducto = {
      id: 'prod-1',
      nombre: 'Paracetamol',
      laboratorioId: 'lab-1',
    };
    const baseInventario = {
      precioUnitarioLote: 45,
      precioVenta: 61.2,
      ivaCfdi: 16,
      almacenTipo: 2,
      lote: { fechaCaducidad: null },
    };
    const baseResultadoFEPU = {
      success: true,
      lotsUsed: [
        { loteId: 'lote-1', numeroLote: 'L001', cantidad: 5, precio: 45 },
      ],
    };
    const savedDetalle = {
      id: 'det-1',
      ventaId: 'venta-1',
      productoId: 'prod-1',
      cantidad: 5,
      precioUnitario: 45,
      descuentoLinea: 0,
      subtotal: 306,
      importeBruto: 306,
    };
    const savedVenta = {
      id: 'venta-1',
      folio: 1001,
      clienteId: null,
      usuarioId,
      subtotal: 306,
      descuentoAplicado: 0,
      iva: 48.96,
      total: 354.96,
      metodoPago: MetodoPago.EFECTIVO,
    };

    beforeEach(() => {
      mockVentasRepository.create.mockImplementation((data: any) => ({
        ...savedVenta,
        ...data,
      }));
      mockVentasRepository.query.mockResolvedValue([{ folio: 1001 }]);
      mockProductosService.findOne.mockResolvedValue(baseProducto);
      mockInventarioAlmacenService.getStockTotal.mockResolvedValue(50);
      mockInventarioAlmacenService.findByProductoId.mockResolvedValue(
        baseInventario,
      );
      mockInventarioAlmacenService.reducirStockFIFO.mockResolvedValue(
        baseResultadoFEPU,
      );
      mockDescuentosService.calcularDescuentosAcumulables.mockResolvedValue({
        descuentoProducto: null,
        descuentoCategoria: null,
        descuentoTotal: 0,
        precioOriginal: 306,
        precioFinal: 306,
        porcentajeEfectivo: 0,
        excedeLimite: false,
        descuentosAplicables: [],
      });
      mockConfiguracionesService.getIvaGlobal.mockResolvedValue(16);
      mockDataSource.transaction.mockImplementation((cb: any) =>
        cb(mockManager),
      );
      mockManager.save.mockImplementation((entity: any, data: any) => {
        if (Array.isArray(data))
          return Promise.resolve(
            data.map((d: any) => ({
              ...d,
              id: d.id || 'det-' + Math.random(),
            })),
          );
        if (data?.folio) return Promise.resolve(data);
        if (data?.formaPago)
          return Promise.resolve({ ...data, id: 'pago-' + Math.random() });
        if (data?.detalleVentaId)
          return Promise.resolve({ ...data, id: 'dl-' + Math.random() });
        if (data?.productoId)
          return Promise.resolve({ ...data, id: 'det-' + Math.random() });
        return Promise.resolve({ id: 'new-id' });
      });
      mockManager.find.mockResolvedValue([
        { ...savedDetalle, producto: baseProducto, lote: { id: 'lote-1' } },
      ]);
      mockDetallesRepository.manager.create.mockReturnValue({});
    });

    it('should create a basic sale with single product and EFECTIVO', async () => {
      const dto = {
        productos: [{ productoId: 'prod-1', cantidad: 5 }],
        metodoPago: MetodoPago.EFECTIVO,
      };
      const result = await service.create(dto as any, usuarioId);

      expect(result).toBeDefined();
      expect(result.folio).toBe(1001);
      expect(result.total).toBe(354.96);
      expect(
        mockInventarioAlmacenService.reducirStockFIFO,
      ).toHaveBeenCalledWith('prod-1', 5, 2, usuarioId, undefined, mockManager);
    });

    it('aplica la tasa de IVA configurada en el producto', async () => {
      mockInventarioAlmacenService.findByProductoId.mockResolvedValue({
        ...baseInventario,
        ivaCfdi: 8,
      });

      const dto = {
        productos: [{ productoId: 'prod-1', cantidad: 5 }],
        metodoPago: MetodoPago.EFECTIVO,
      };
      const result = await service.create(dto as any, usuarioId);

      expect(Number(result.iva)).toBe(24.48);
      expect(Number(result.total)).toBe(330.48);
    });

    it('should create a sale with multiple products', async () => {
      const dto = {
        productos: [
          { productoId: 'prod-1', cantidad: 3 },
          { productoId: 'prod-2', cantidad: 2 },
        ],
        metodoPago: MetodoPago.EFECTIVO,
      };

      mockInventarioAlmacenService.findByProductoId
        .mockResolvedValueOnce({ ...baseInventario, precioVenta: 61.2 })
        .mockResolvedValueOnce({ ...baseInventario, precioVenta: 100 });

      mockInventarioAlmacenService.reducirStockFIFO
        .mockResolvedValueOnce({
          success: true,
          lotsUsed: [
            { loteId: 'lote-1', numeroLote: 'L001', cantidad: 3, precio: 45 },
          ],
        })
        .mockResolvedValueOnce({
          success: true,
          lotsUsed: [
            { loteId: 'lote-2', numeroLote: 'L002', cantidad: 2, precio: 80 },
          ],
        });

      const result = await service.create(dto as any, usuarioId);

      expect(result).toBeDefined();
      expect(
        mockInventarioAlmacenService.reducirStockFIFO,
      ).toHaveBeenCalledTimes(2);
    });

    it('should create a sale with multi-payment (pagos array)', async () => {
      const dto = {
        productos: [{ productoId: 'prod-1', cantidad: 5 }],
        pagos: [
          { formaPago: '01', monto: 200 },
          { formaPago: '04', monto: 154.96 },
        ],
      };
      const result = await service.create(dto as any, usuarioId);

      expect(result).toBeDefined();
    });

    it('should throw error when productos is empty', async () => {
      const dto = { productos: [], metodoPago: MetodoPago.EFECTIVO };
      await expect(service.create(dto as any, usuarioId)).rejects.toThrow(
        'La venta debe tener al menos un producto',
      );
    });

    it('should allow the same product in separate lines with selected lots', async () => {
      mockInventarioAlmacenService.reducirStockLotesSeleccionados.mockResolvedValue(
        {
          success: true,
          lotsUsed: [
            {
              loteId: 'lote-1',
              numeroLote: 'L001',
              cantidad: 2,
              precio: 45,
              costoUnitario: 30,
            },
          ],
          movimientoId: 'mov-1',
        },
      );

      const dto = {
        productos: [
          {
            productoId: 'prod-1',
            cantidad: 2,
            lotes: [{ loteId: 'lote-1', cantidad: 2 }],
          },
          {
            productoId: 'prod-1',
            cantidad: 1,
            lotes: [{ loteId: 'lote-2', cantidad: 1 }],
          },
        ],
        metodoPago: MetodoPago.EFECTIVO,
      };

      const result = await service.create(dto as any, usuarioId);

      expect(result).toBeDefined();
      expect(
        mockInventarioAlmacenService.reducirStockLotesSeleccionados,
      ).toHaveBeenCalledTimes(2);
      expect(
        mockInventarioAlmacenService.reducirStockFIFO,
      ).not.toHaveBeenCalled();
    });

    it('should throw error when cantidad <= 0', async () => {
      const dto = {
        productos: [{ productoId: 'prod-1', cantidad: 0 }],
        metodoPago: MetodoPago.EFECTIVO,
      };
      await expect(service.create(dto as any, usuarioId)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should throw error when product not found', async () => {
      mockProductosService.findOne.mockResolvedValue(null);

      const dto = {
        productos: [{ productoId: 'nonexistent', cantidad: 1 }],
        metodoPago: MetodoPago.EFECTIVO,
      };
      await expect(service.create(dto as any, usuarioId)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should throw error when stock insufficient', async () => {
      mockInventarioAlmacenService.reducirStockFIFO.mockResolvedValue({
        success: false,
        message: 'Stock insuficiente',
        lotsUsed: [],
      });

      const dto = {
        productos: [{ productoId: 'prod-1', cantidad: 10 }],
        metodoPago: MetodoPago.EFECTIVO,
      };
      await expect(service.create(dto as any, usuarioId)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should throw error when no precioVenta', async () => {
      mockInventarioAlmacenService.findByProductoId.mockResolvedValue({
        ...baseInventario,
        precioVenta: null,
      });
      mockPreciosLoteService.getPrecio.mockResolvedValue(null);
      mockInventarioAlmacenService.reducirStockFIFO.mockResolvedValue({
        success: true,
        lotsUsed: [
          {
            loteId: 'lote-1',
            numeroLote: 'L001',
            cantidad: 1,
            precio: 0,
            costoUnitario: 45,
          },
        ],
      });

      const dto = {
        productos: [{ productoId: 'prod-1', cantidad: 1 }],
        metodoPago: MetodoPago.EFECTIVO,
      };
      await expect(service.create(dto as any, usuarioId)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should throw error when pagos sum < total', async () => {
      const dto = {
        productos: [{ productoId: 'prod-1', cantidad: 5 }],
        pagos: [{ formaPago: '01', monto: 10 }],
      };
      await expect(service.create(dto as any, usuarioId)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should throw error when no metodoPago specified', async () => {
      const dto = {
        productos: [{ productoId: 'prod-1', cantidad: 5 }],
      };
      await expect(service.create(dto as any, usuarioId)).rejects.toThrow(
        'Debe especificar método de pago',
      );
    });

    it('should apply product and category discounts', async () => {
      mockDescuentosService.calcularDescuentosAcumulables.mockResolvedValue({
        descuentoProducto: {
          descuentoId: 'desc-1',
          tipo: DescuentoTipo.VOLUMEN,
          porcentaje: 10,
          monto: 30.6,
          precioConDescuento: 275.4,
          motivo: 'Descuento por volumen',
        },
        descuentoCategoria: {
          descuentoId: null,
          tipo: DescuentoTipo.CATEGORIA,
          porcentaje: 15,
          monto: 41.31,
          motivo: 'Descuento por categoría',
        },
        descuentoTotal: 71.91,
        precioOriginal: 306,
        precioFinal: 234.09,
        porcentajeEfectivo: 23.5,
        excedeLimite: false,
      });

      mockClientesService.findOne.mockResolvedValue({
        id: 'cliente-1',
        nombre: 'Test Client',
        categoriaClienteId: 'cat-5',
      });

      const dto = {
        productos: [{ productoId: 'prod-1', cantidad: 5 }],
        clienteId: 'cliente-1',
        metodoPago: MetodoPago.EFECTIVO,
        descuentosPreview: {
          descuentoAplicado: 0,
          total: 0,
          descuentoPorProducto: [],
        },
      };

      await service.create(dto as any, usuarioId);

      expect(
        mockDescuentosService.calcularDescuentosAcumulables,
      ).toHaveBeenCalled();
      expect(mockManager.save).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ descuentoAplicado: expect.any(Number) }),
      );
    });

    it('should support multi-lote product', async () => {
      mockInventarioAlmacenService.reducirStockFIFO.mockResolvedValue({
        success: true,
        lotsUsed: [
          { loteId: 'lote-1', numeroLote: 'L001', cantidad: 3, precio: 45 },
          { loteId: 'lote-2', numeroLote: 'L002', cantidad: 2, precio: 45 },
        ],
      });

      const dto = {
        productos: [{ productoId: 'prod-1', cantidad: 5 }],
        metodoPago: MetodoPago.EFECTIVO,
      };
      const result = await service.create(dto as any, usuarioId);

      expect(result).toBeDefined();
      expect(mockDetallesRepository.manager.create).toHaveBeenCalledTimes(2);
    });

    it('should handle concurrent sales with stock race condition', async () => {
      let stock = 5;
      mockInventarioAlmacenService.getStockTotal.mockImplementation(
        async () => stock,
      );
      mockInventarioAlmacenService.reducirStockFIFO.mockImplementation(
        async (productoId, cantidad) => {
          if (cantidad > stock) {
            return {
              success: false,
              message: 'Stock insuficiente',
              lotsUsed: [],
            };
          }
          stock -= cantidad;
          return {
            success: true,
            message: 'OK',
            lotsUsed: [
              { loteId: 'lote-1', numeroLote: 'L001', cantidad, precio: 45 },
            ],
          };
        },
      );

      const dto1 = {
        productos: [{ productoId: 'prod-1', cantidad: 5 }],
        metodoPago: MetodoPago.EFECTIVO,
      };
      const dto2 = {
        productos: [{ productoId: 'prod-1', cantidad: 3 }],
        metodoPago: MetodoPago.EFECTIVO,
      };

      const results = await Promise.allSettled([
        service.create(dto1 as any, usuarioId),
        service.create(dto2 as any, usuarioId),
      ]);

      const successes = results.filter((r) => r.status === 'fulfilled');
      const failures = results.filter((r) => r.status === 'rejected');

      expect(successes.length).toBe(1);
      expect(failures.length).toBe(1);
      expect(failures[0].reason).toBeInstanceOf(BadRequestException);
    });

    it('should assign unique folios on concurrent sales', async () => {
      let nextFolio = 1001;
      mockVentasRepository.query.mockImplementation(async () => {
        const folio = nextFolio++;
        return [{ folio }];
      });

      const dto1 = {
        productos: [{ productoId: 'prod-1', cantidad: 2 }],
        metodoPago: MetodoPago.EFECTIVO,
      };
      const dto2 = {
        productos: [{ productoId: 'prod-1', cantidad: 3 }],
        metodoPago: MetodoPago.EFECTIVO,
      };

      const results = await Promise.allSettled([
        service.create(dto1 as any, usuarioId),
        service.create(dto2 as any, usuarioId),
      ]);

      const fulfilled = results.filter(
        (r): r is PromiseFulfilledResult<any> => r.status === 'fulfilled',
      );

      expect(fulfilled.length).toBe(2);
      expect(fulfilled[0].value.folio).not.toBe(fulfilled[1].value.folio);
    });
  });
});
