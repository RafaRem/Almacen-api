import { NotFoundException, BadRequestException } from '@nestjs/common';
import { getRepositoryToken, getEntityManagerToken } from '@nestjs/typeorm';
import { Test, TestingModule } from '@nestjs/testing';
import { EntityManager } from 'typeorm';
import {
  createMockRepository,
  MockRepository,
} from '../test-utils/mock-repository';
import { OrdenesCompraService } from './ordenes-compra.service';
import { OrdenCompra } from './entities/orden-compra.entity';
import { DetalleOrdenCompra } from './entities/detalle-orden-compra.entity';
import { Lote } from '../lotes/entities/lote.entity';
import { InventarioAlmacen } from '../inventario-almacen/entities/inventario-almacen.entity';
import { MovimientoAlmacen } from '../movimientos-almacen/entities/movimiento-almacen.entity';
import { Producto } from '../productos/entities/producto.entity';
import { ProductoPresentacion } from '../productos/entities/producto-presentacion.entity';
import { Proveedor } from '../proveedores/entities/proveedor.entity';
import { AlmacenTipo } from '../common/enums/almacen-tipo.enum';
import { EmpaqueEstado } from '../common/enums/empaque-estado.enum';
import { PresentacionesService } from '../productos/presentaciones.service';

describe('OrdenesCompraService', () => {
  let service: OrdenesCompraService;
  let ordenesRepository: MockRepository<OrdenCompra>;
  let detallesRepository: MockRepository<DetalleOrdenCompra>;
  let lotesRepository: MockRepository<Lote>;
  let inventarioRepository: MockRepository<InventarioAlmacen>;
  let movimientoRepository: MockRepository<MovimientoAlmacen>;
  let productoRepository: MockRepository<Producto>;
  let presentacionRepository: MockRepository<ProductoPresentacion>;
  let presentacionesService: {
    validarRecepcionCaja: jest.Mock;
    ensurePresentations: jest.Mock;
  };
  let mockEntityManager: any;

  const producto: Producto = {
    id: 'prod-1',
    nombre: 'Paracetamol',
    laboratorioId: 'lab-1',
    margenRecomendado: 20,
  } as Producto;

  const lote: Lote = {
    id: 'lote-1',
    numeroLote: 'L001',
    laboratorioId: 'lab-1',
  } as Lote;

  const detalle: DetalleOrdenCompra = {
    id: 'det-1',
    ordenCompraId: 'oc-1',
    productoId: 'prod-1',
    cantidad: 10,
    cantidadRecibida: 0,
    producto,
  } as DetalleOrdenCompra;

  const orden: OrdenCompra = {
    id: 'oc-1',
    folio: 'OC-20260705-001',
    proveedorId: 'prov-1',
    status: 'BORRADOR',
    detalles: [detalle],
  } as OrdenCompra;

  const mockManager = {
    findOne: jest.fn(),
    create: jest.fn((entity, data) => data),
    save: jest.fn((entity, data) => Promise.resolve(data || entity)),
    getRepository: jest.fn().mockReturnValue({
      create: jest.fn((data) => data),
      save: jest.fn((data) => Promise.resolve(data)),
      findOne: jest.fn(),
    }),
  };

  function mockQueryBuilder(returnValue: any) {
    const qb = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      getOne: jest.fn().mockResolvedValue(returnValue),
      getMany: jest.fn().mockResolvedValue([returnValue]),
    };
    return jest.fn(() => qb);
  }

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrdenesCompraService,
        {
          provide: getRepositoryToken(OrdenCompra),
          useValue: createMockRepository<OrdenCompra>(),
        },
        {
          provide: getRepositoryToken(DetalleOrdenCompra),
          useValue: createMockRepository<DetalleOrdenCompra>(),
        },
        {
          provide: getRepositoryToken(Lote),
          useValue: createMockRepository<Lote>(),
        },
        {
          provide: getRepositoryToken(InventarioAlmacen),
          useValue: createMockRepository<InventarioAlmacen>(),
        },
        {
          provide: getRepositoryToken(MovimientoAlmacen),
          useValue: createMockRepository<MovimientoAlmacen>(),
        },
        {
          provide: getRepositoryToken(Producto),
          useValue: createMockRepository<Producto>(),
        },
        {
          provide: getRepositoryToken(ProductoPresentacion),
          useValue: createMockRepository<ProductoPresentacion>(),
        },
        {
          provide: PresentacionesService,
          useValue: {
            validarRecepcionCaja: jest.fn().mockResolvedValue(undefined),
            ensurePresentations: jest.fn().mockResolvedValue([]),
          },
        },
        {
          provide: getEntityManagerToken(),
          useValue: {
            transaction: jest.fn((cb) =>
              cb({
                findOne: jest.fn(),
                create: jest.fn((_entity: any, data: any) => data),
                save: jest.fn((_entity: any, data: any) =>
                  Promise.resolve(data),
                ),
              }),
            ),
          },
        },
      ],
    }).compile();

    service = module.get(OrdenesCompraService);
    ordenesRepository = module.get(getRepositoryToken(OrdenCompra));
    detallesRepository = module.get(getRepositoryToken(DetalleOrdenCompra));
    lotesRepository = module.get(getRepositoryToken(Lote));
    inventarioRepository = module.get(getRepositoryToken(InventarioAlmacen));
    movimientoRepository = module.get(getRepositoryToken(MovimientoAlmacen));
    productoRepository = module.get(getRepositoryToken(Producto));
    presentacionRepository = module.get(
      getRepositoryToken(ProductoPresentacion),
    );
    presentacionesService = module.get(PresentacionesService);
    productoRepository.findOne = jest.fn().mockResolvedValue(producto);
    presentacionRepository.findOne = jest.fn().mockResolvedValue(null);
  });

  describe('create()', () => {
    it('creates an order with BORRADOR status and auto-generated folio', async () => {
      ordenesRepository.createQueryBuilder = mockQueryBuilder(null);
      ordenesRepository.create = jest.fn().mockReturnValue(orden);
      ordenesRepository.save = jest.fn().mockResolvedValue(orden);
      ordenesRepository.findOne = jest.fn().mockResolvedValue(orden);

      const result = await service.create({
        proveedorId: 'prov-1',
      });

      expect(result.status).toBe('BORRADOR');
      expect(result.folio).toContain('OC-');
      expect(ordenesRepository.save).toHaveBeenCalled();
    });

    it('creates order with detalles', async () => {
      ordenesRepository.createQueryBuilder = mockQueryBuilder(null);
      ordenesRepository.create = jest.fn().mockReturnValue(orden);
      ordenesRepository.save = jest.fn().mockResolvedValue(orden);
      ordenesRepository.findOne = jest.fn().mockResolvedValue(orden);
      detallesRepository.create = jest.fn((d) => d);
      detallesRepository.save = jest.fn().mockResolvedValue([]);

      const result = await service.create({
        proveedorId: 'prov-1',
        detalles: [{ productoId: 'prod-1', cantidad: 5 }],
      });

      expect(detallesRepository.create).toHaveBeenCalled();
      expect(detallesRepository.save).toHaveBeenCalled();
    });

    it('crea detalles en piezas por defecto', async () => {
      ordenesRepository.createQueryBuilder = mockQueryBuilder(null);
      ordenesRepository.create = jest.fn().mockReturnValue(orden);
      ordenesRepository.save = jest.fn().mockResolvedValue(orden);
      ordenesRepository.findOne = jest.fn().mockResolvedValue(orden);
      detallesRepository.create = jest.fn((d) => d);
      detallesRepository.save = jest.fn().mockResolvedValue([]);

      await service.create({
        proveedorId: 'prov-1',
        detalles: [{ productoId: 'prod-1', cantidad: 5 }],
      });

      expect(detallesRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          cantidad: 5,
          presentacionId: null,
          factorUnidades: 1,
        }),
      );
    });

    it('convierte cajas a piezas al crear detalles', async () => {
      ordenesRepository.createQueryBuilder = mockQueryBuilder(null);
      ordenesRepository.create = jest.fn().mockReturnValue(orden);
      ordenesRepository.save = jest.fn().mockResolvedValue(orden);
      ordenesRepository.findOne = jest.fn().mockResolvedValue(orden);
      detallesRepository.create = jest.fn((d) => d);
      detallesRepository.save = jest.fn().mockResolvedValue([]);
      presentacionRepository.findOne = jest.fn().mockResolvedValue({
        id: 'pres-caja',
        productoId: 'prod-1',
        tipo: 'CAJA',
        factorUnidades: 12,
        statusId: 1,
      });

      await service.create({
        proveedorId: 'prov-1',
        detalles: [
          { productoId: 'prod-1', cantidad: 5, presentacionTipo: 'CAJA' },
        ],
      });

      expect(detallesRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          cantidad: 60,
          presentacionId: 'pres-caja',
          factorUnidades: 12,
        }),
      );
    });

    it('rechaza CAJA cuando el producto no tiene presentación de caja', async () => {
      ordenesRepository.createQueryBuilder = mockQueryBuilder(null);
      ordenesRepository.create = jest.fn().mockReturnValue(orden);
      ordenesRepository.save = jest.fn().mockResolvedValue(orden);

      await expect(
        service.create({
          proveedorId: 'prov-1',
          detalles: [
            { productoId: 'prod-1', cantidad: 1, presentacionTipo: 'CAJA' },
          ],
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('findVinculables()', () => {
    it('devuelve las órdenes configuradas como vinculables', async () => {
      ordenesRepository.find = jest.fn().mockResolvedValue([
        { ...orden, status: 'BORRADOR' },
        { ...orden, id: 'oc-2', folio: 'OC-2', status: 'PENDIENTE' },
      ]);

      const result = await service.findVinculables();

      expect(result).toHaveLength(2);
      expect(ordenesRepository.find).toHaveBeenCalledWith(
        expect.objectContaining({
          relations: ['proveedor'],
        }),
      );
    });
  });

  describe('findAll()', () => {
    it('returns all orders without filters', async () => {
      ordenesRepository.createQueryBuilder = jest.fn(() => ({
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        getManyAndCount: jest.fn().mockResolvedValue([[orden], 1]),
      }));

      const result = await service.findAll();
      expect(result.data).toHaveLength(1);
      expect(result.total).toBe(1);
    });

    it('filters by status', async () => {
      const qb: any = {
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getManyAndCount: jest.fn().mockResolvedValue([[orden], 1]),
      };
      ordenesRepository.createQueryBuilder = jest.fn(() => qb);

      await service.findAll({ status: 'BORRADOR' });
      expect(qb.andWhere).toHaveBeenCalledWith('oc.status = :status', {
        status: 'BORRADOR',
      });
    });
  });

  describe('findOne()', () => {
    it('returns order when found', async () => {
      ordenesRepository.findOne = jest.fn().mockResolvedValue(orden);
      const result = await service.findOne('oc-1');
      expect(result).toEqual(orden);
    });

    it('throws NotFoundException when not found', async () => {
      ordenesRepository.findOne = jest.fn().mockResolvedValue(null);
      await expect(service.findOne('bad-id')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('update()', () => {
    it('updates a BORRADOR order', async () => {
      ordenesRepository.findOne = jest.fn().mockResolvedValue(orden);
      ordenesRepository.save = jest.fn().mockResolvedValue(orden);

      const result = await service.update('oc-1', {
        observaciones: 'Updated',
      });
      expect(result).toBeDefined();
    });

    it('throws BadRequestException for non-BORRADOR order', async () => {
      const completedOrden = { ...orden, status: 'COMPLETADA' };
      ordenesRepository.findOne = jest.fn().mockResolvedValue(completedOrden);

      await expect(
        service.update('oc-1', { observaciones: 'test' }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('addDetalle()', () => {
    it('adds detalle to BORRADOR order', async () => {
      ordenesRepository.findOne = jest.fn().mockResolvedValue(orden);
      detallesRepository.create = jest.fn((d) => d);
      detallesRepository.save = jest.fn().mockResolvedValue({});

      const result = await service.addDetalle('oc-1', {
        productoId: 'prod-1',
        cantidad: 5,
      });
      expect(detallesRepository.create).toHaveBeenCalled();
    });

    it('throws for non-BORRADOR order', async () => {
      ordenesRepository.findOne = jest
        .fn()
        .mockResolvedValue({ ...orden, status: 'COMPLETADA' });

      await expect(
        service.addDetalle('oc-1', { productoId: 'prod-1', cantidad: 1 }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('removeDetalle()', () => {
    it('removes detalle from BORRADOR order', async () => {
      ordenesRepository.findOne = jest.fn().mockResolvedValue(orden);
      detallesRepository.delete = jest.fn().mockResolvedValue({});

      const result = await service.removeDetalle('oc-1', 'det-1');
      expect(detallesRepository.delete).toHaveBeenCalledWith('det-1');
    });
  });

  describe('cambiarStatus()', () => {
    it('changes status to valid value', async () => {
      ordenesRepository.findOne = jest.fn().mockResolvedValue(orden);
      ordenesRepository.save = jest.fn().mockResolvedValue(orden);

      const result = await service.cambiarStatus('oc-1', 'PENDIENTE');
      expect(result.status).toBe('PENDIENTE');
    });

    it('throws for invalid status', async () => {
      await expect(service.cambiarStatus('oc-1', 'INVALIDO')).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  describe('recibir()', () => {
    const buildReceiveManager = (
      ordenRecibida: OrdenCompra = orden,
      detalleRecibido: DetalleOrdenCompra = detalle,
    ) => {
      const repo = {
        create: jest.fn((data) => data),
        save: jest.fn((data) => Promise.resolve(data)),
        findOne: jest.fn().mockResolvedValue(null),
        find: jest.fn().mockResolvedValue([]),
      };
      const txManager = {
        findOne: jest.fn((entity: unknown) => {
          if (entity === OrdenCompra) return Promise.resolve(ordenRecibida);
          if (entity === Producto) return Promise.resolve(producto);
          if (entity === DetalleOrdenCompra) {
            return Promise.resolve(detalleRecibido);
          }
          return Promise.resolve(null);
        }),
        find: jest.fn((entity: unknown) =>
          entity === DetalleOrdenCompra
            ? Promise.resolve([detalleRecibido])
            : Promise.resolve([]),
        ),
        create: jest.fn((_entity: unknown, data: any) => data),
        save: jest.fn((entity: unknown, data: any) =>
          Promise.resolve(entity === Lote ? { ...data, id: 'lote-1' } : data),
        ),
        getRepository: jest.fn().mockReturnValue(repo),
      };
      (service as any).entityManager = {
        transaction: jest.fn((cb) => cb(txManager)),
      };
      return { txManager, repo };
    };

    const recibirDto = {
      detalles: [
        {
          detalleId: 'det-1',
          cantidadRecibida: 5,
          numeroLote: 'L001',
          fechaCaducidad: '2026-12-31',
        },
      ],
    };

    it('receives items and creates MovimientoAlmacen', async () => {
      ordenesRepository.findOne = jest.fn().mockResolvedValue(orden);
      productoRepository.findOne = jest.fn().mockResolvedValue(producto);

      buildReceiveManager();

      const result = await service.recibir('oc-1', recibirDto, 'user-1');

      expect((service as any).entityManager.transaction).toHaveBeenCalled();
    });

    it('throws when receiving more than ordered', async () => {
      ordenesRepository.findOne = jest.fn().mockResolvedValue(orden);
      productoRepository.findOne = jest.fn().mockResolvedValue(producto);
      buildReceiveManager();

      await expect(
        service.recibir(
          'oc-1',
          {
            detalles: [
              {
                detalleId: 'det-1',
                cantidadRecibida: 15,
                numeroLote: 'L001',
                fechaCaducidad: '2026-12-31',
              },
            ],
          },
          'user-1',
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('completes order when all items received', async () => {
      const completableDetalle = {
        ...detalle,
        cantidad: 5,
        cantidadRecibida: 0,
      } as DetalleOrdenCompra;
      const completableOrden = {
        ...orden,
        status: 'BORRADOR',
        detalles: [completableDetalle],
      };

      productoRepository.findOne = jest.fn().mockResolvedValue(producto);

      const updatedDetalle = {
        ...completableDetalle,
        cantidadRecibida: 5,
      } as DetalleOrdenCompra;
      const updatedOrden = {
        ...completableOrden,
        detalles: [updatedDetalle],
      };
      const completedOrden = {
        ...updatedOrden,
        status: 'COMPLETADA',
      };

      ordenesRepository.findOne = jest
        .fn()
        .mockResolvedValueOnce(completableOrden) // 1st: load in recibir
        .mockResolvedValueOnce(completedOrden); // 2nd: final return
      ordenesRepository.save = jest.fn().mockResolvedValue(completedOrden);

      buildReceiveManager(completableOrden, completableDetalle);

      const result = await service.recibir(
        'oc-1',
        {
          detalles: [
            {
              detalleId: 'det-1',
              cantidadRecibida: 5,
              numeroLote: 'L002',
              fechaCaducidad: '2026-12-31',
            },
          ],
        },
        'user-1',
      );
      expect(result.status).toBe('COMPLETADA');
    });

    it('convierte cajas recibidas a piezas y mueve el stock base', async () => {
      const detalleCaja = {
        ...detalle,
        cantidad: 60,
        cantidadRecibida: 0,
        factorUnidades: 12,
      } as DetalleOrdenCompra;
      const ordenCaja = {
        ...orden,
        status: 'PENDIENTE',
        detalles: [detalleCaja],
      };

      ordenesRepository.findOne = jest
        .fn()
        .mockResolvedValueOnce(ordenCaja)
        .mockResolvedValue(ordenCaja);
      productoRepository.findOne = jest.fn().mockResolvedValue(producto);

      const { txManager, repo } = buildReceiveManager(ordenCaja, detalleCaja);

      await service.recibir(
        'oc-1',
        {
          detalles: [
            {
              detalleId: 'det-1',
              cantidadRecibida: 5,
              numeroLote: 'L003',
              fechaCaducidad: '2026-12-31',
            },
          ],
        },
        'user-1',
      );

      expect(detalleCaja.cantidadRecibida).toBe(60);
      expect(txManager.save).toHaveBeenCalledWith(
        Producto,
        expect.objectContaining({
          empaqueEstado: EmpaqueEstado.CONVERTIDO,
          piezasPorCajaDefault: 12,
        }),
      );
      expect(txManager.save).toHaveBeenCalledWith(
        Lote,
        expect.objectContaining({
          piezasPorCaja: 12,
          empaqueConvertido: true,
        }),
      );
      expect(txManager.save).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          cantidad: 60,
          tipoMovimiento: expect.any(String),
          observaciones: expect.stringContaining('5 × 12 = 60 piezas'),
        }),
      );
      expect(repo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          cantidad: 60,
          almacenTipo: AlmacenTipo.VENTAS,
        }),
      );
      expect(presentacionesService.validarRecepcionCaja).toHaveBeenCalledWith(
        producto,
        12,
        expect.anything(),
        { confirmarSoloPieza: false },
      );
      expect(presentacionesService.ensurePresentations).toHaveBeenCalledWith(
        'prod-1',
        12,
        expect.anything(),
      );
      expect(txManager.save).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          almacenTipo: AlmacenTipo.VENTAS,
        }),
      );
    });

    it('pasa la confirmación de cambio de empaque a la validación de caja', async () => {
      const detalleCaja = {
        ...detalle,
        cantidad: 60,
        cantidadRecibida: 0,
        factorUnidades: 12,
      } as DetalleOrdenCompra;
      const ordenCaja = {
        ...orden,
        status: 'PENDIENTE',
        detalles: [detalleCaja],
      };

      ordenesRepository.findOne = jest
        .fn()
        .mockResolvedValueOnce(ordenCaja)
        .mockResolvedValue(ordenCaja);
      productoRepository.findOne = jest.fn().mockResolvedValue(producto);
      buildReceiveManager(ordenCaja, detalleCaja);

      await service.recibir(
        'oc-1',
        {
          confirmarCambioEmpaque: true,
          detalles: [
            {
              detalleId: 'det-1',
              cantidadRecibida: 1,
              numeroLote: 'L004',
              fechaCaducidad: '2026-12-31',
            },
          ],
        },
        'user-1',
      );

      expect(presentacionesService.validarRecepcionCaja).toHaveBeenCalledWith(
        producto,
        12,
        expect.anything(),
        { confirmarSoloPieza: true },
      );
    });

    it('rechaza la recepción de caja cuando falla la validación de empaque', async () => {
      const detalleCaja = {
        ...detalle,
        cantidad: 60,
        cantidadRecibida: 0,
        factorUnidades: 12,
      } as DetalleOrdenCompra;
      const ordenCaja = {
        ...orden,
        status: 'PENDIENTE',
        detalles: [detalleCaja],
      };

      ordenesRepository.findOne = jest.fn().mockResolvedValue(ordenCaja);
      productoRepository.findOne = jest.fn().mockResolvedValue(producto);
      presentacionesService.validarRecepcionCaja.mockRejectedValueOnce(
        new BadRequestException('Producto pendiente con stock'),
      );
      buildReceiveManager(ordenCaja, detalleCaja);

      await expect(
        service.recibir(
          'oc-1',
          {
            detalles: [
              {
                detalleId: 'det-1',
                cantidadRecibida: 1,
                numeroLote: 'L005',
                fechaCaducidad: '2026-12-31',
              },
            ],
          },
          'user-1',
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('rechaza recibir piezas en un lote configurado como caja', async () => {
      const detallePieza = {
        ...detalle,
        cantidad: 5,
        cantidadRecibida: 0,
        factorUnidades: 1,
      } as DetalleOrdenCompra;
      const ordenPieza = {
        ...orden,
        status: 'PENDIENTE',
        detalles: [detallePieza],
      };

      ordenesRepository.findOne = jest.fn().mockResolvedValue(ordenPieza);
      productoRepository.findOne = jest.fn().mockResolvedValue(producto);
      const { txManager } = buildReceiveManager(ordenPieza, detallePieza);
      const baseFindOne = txManager.findOne.getMockImplementation();
      txManager.findOne.mockImplementation((entity: unknown, ...args: any[]) => {
        if (entity === Lote) {
          return Promise.resolve({ ...lote, piezasPorCaja: 12 });
        }
        return baseFindOne(entity, ...args);
      });

      await expect(
        service.recibir(
          'oc-1',
          {
            detalles: [
              {
                detalleId: 'det-1',
                cantidadRecibida: 1,
                numeroLote: 'L001',
                fechaCaducidad: '2026-12-31',
              },
            ],
          },
          'user-1',
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('throws when order is already completed', async () => {
      ordenesRepository.findOne = jest
        .fn()
        .mockResolvedValue({ ...orden, status: 'COMPLETADA' });

      await expect(
        service.recibir(
          'oc-1',
          {
            detalles: [
              {
                detalleId: 'det-1',
                cantidadRecibida: 1,
                numeroLote: 'L001',
              },
            ],
          },
          'user-1',
        ),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('remove()', () => {
    it('soft-deletes by setting status CANCELADA', async () => {
      ordenesRepository.findOne = jest.fn().mockResolvedValue(orden);
      ordenesRepository.save = jest
        .fn()
        .mockResolvedValue({ ...orden, status: 'CANCELADA' });

      await service.remove('oc-1');
      expect(ordenesRepository.save).toHaveBeenCalled();
    });

    it('throws when trying to delete COMPLETADA order', async () => {
      ordenesRepository.findOne = jest
        .fn()
        .mockResolvedValue({ ...orden, status: 'COMPLETADA' });

      await expect(service.remove('oc-1')).rejects.toThrow(BadRequestException);
    });
  });

  describe('reabastecer()', () => {
    const productoConProveedor: Producto = {
      id: 'prod-1',
      nombre: 'Paracetamol',
      laboratorioId: 'lab-1',
      stockMaximo: 100,
      proveedorPreferidoId: 'prov-1',
      proveedorPreferido: { id: 'prov-1', nombre: 'Proveedor A' } as Proveedor,
    } as Producto;

    const productoSinProveedor: Producto = {
      id: 'prod-2',
      nombre: 'Ibuprofeno',
      laboratorioId: 'lab-1',
      stockMaximo: 100,
      proveedorPreferidoId: null,
      proveedorPreferido: null,
    } as Producto;

    const mockProveedores = [
      { id: 'prov-1', nombre: 'Proveedor A' },
      { id: 'prov-2', nombre: 'Proveedor B' },
    ] as Proveedor[];

    beforeEach(() => {
      (service as any).entityManager = {
        transaction: jest.fn(),
        findOne: jest.fn(),
        find: jest.fn(),
      };
      detallesRepository.findOne = jest.fn();
      detallesRepository.create = jest.fn();
      detallesRepository.save = jest.fn();
      detallesRepository.find = jest.fn().mockResolvedValue([]);
    });

    it('throws NotFoundException when product not found', async () => {
      productoRepository.findOne = jest.fn().mockResolvedValue(null);
      await expect(
        service.reabastecer({ productoId: 'bad-id' }),
      ).rejects.toThrow(NotFoundException);
    });

    it('preview calcula sugerido en cajas para presentación CAJA', async () => {
      productoRepository.findOne = jest
        .fn()
        .mockResolvedValue(productoConProveedor);
      presentacionRepository.findOne = jest.fn().mockResolvedValue({
        id: 'pres-caja',
        productoId: 'prod-1',
        tipo: 'CAJA',
        factorUnidades: 12,
        statusId: 1,
      });
      inventarioRepository.createQueryBuilder = jest.fn(() => ({
        select: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getRawOne: jest.fn().mockResolvedValue({ total: 30 }),
      }));

      const result = await service.reabastecer({
        productoId: 'prod-1',
        presentacionTipo: 'CAJA',
        preview: true,
      });

      expect(result.suggestedPiezas).toBe(70);
      expect(result.suggestedQuantity).toBe(6);
      expect(result.factorCaja).toBe(12);
      expect(result.tipoPresentacion).toBe('CAJA');
      expect(result.factorUnidades).toBe(12);
    });

    it('throws BadRequestException when stock is sufficient', async () => {
      productoRepository.findOne = jest
        .fn()
        .mockResolvedValue(productoConProveedor);
      inventarioRepository.createQueryBuilder = jest.fn(() => ({
        select: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getRawOne: jest.fn().mockResolvedValue({ total: 200 }),
      }));

      await expect(
        service.reabastecer({ productoId: 'prod-1' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('returns requiresProveedor when no proveedor and no fallback', async () => {
      productoRepository.findOne = jest
        .fn()
        .mockResolvedValue(productoSinProveedor);
      inventarioRepository.createQueryBuilder = jest.fn(() => ({
        select: jest.fn().mockReturnThis(),
        leftJoin: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        getRawOne: jest
          .fn()
          .mockResolvedValueOnce(null) // fallback query: no recepcion
          .mockResolvedValueOnce({ total: 30 }), // stock query
      }));
      (service as any).entityManager.find = jest
        .fn()
        .mockResolvedValue(mockProveedores);

      const result = await service.reabastecer({ productoId: 'prod-2' });

      expect(result).toEqual({
        requiresProveedor: true,
        proveedores: mockProveedores,
        producto: { id: 'prod-2', nombre: 'Ibuprofeno' },
        ordenesPendientes: [],
        requiereConfirmacionPendiente: false,
      });
    });

    it('auto-asigna proveedor when proveedorId is provided', async () => {
      productoRepository.findOne = jest
        .fn()
        .mockResolvedValue(productoSinProveedor);
      (service as any).entityManager.findOne = jest
        .fn()
        .mockResolvedValue(mockProveedores[1]);
      productoRepository.update = jest.fn().mockResolvedValue({});
      inventarioRepository.createQueryBuilder = jest.fn(() => ({
        select: jest.fn().mockReturnThis(),
        leftJoin: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        getRawOne: jest
          .fn()
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce({ total: 30 }),
      }));
      ordenesRepository.findOne = jest
        .fn()
        .mockResolvedValueOnce(null)
        .mockResolvedValue(orden);
      ordenesRepository.create = jest.fn().mockReturnValue(orden);
      ordenesRepository.save = jest.fn().mockResolvedValue(orden);
      ordenesRepository.createQueryBuilder = mockQueryBuilder(null);

      const result = await service.reabastecer({
        productoId: 'prod-2',
        proveedorId: 'prov-2',
      });

      expect(productoRepository.update).toHaveBeenCalledWith('prod-2', {
        proveedorPreferidoId: 'prov-2',
      });
      expect(result.esNueva).toBe(true);
    });

    it('suma cantidad cuando producto ya existe en OC', async () => {
      productoRepository.findOne = jest
        .fn()
        .mockResolvedValue(productoConProveedor);
      inventarioRepository.createQueryBuilder = jest.fn(() => ({
        select: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getRawOne: jest.fn().mockResolvedValue({ total: 30 }),
      }));
      ordenesRepository.findOne = jest
        .fn()
        .mockResolvedValueOnce(orden)
        .mockResolvedValue(orden);
      detallesRepository.findOne = jest
        .fn()
        .mockResolvedValue({ ...detalle, cantidad: 10 });

      const result = await service.reabastecer({ productoId: 'prod-1' });

      expect(result.yaExistia).toBe(true);
      expect(result.cantidad).toBeGreaterThan(0);
    });

    it('agrega nuevo detalle cuando OC existe pero producto no está en ella', async () => {
      const spyAddDetalle = jest
        .spyOn(service, 'addDetalle' as any)
        .mockResolvedValue({
          ...orden,
          detalles: [{ ...detalle, cantidad: 70 }],
        } as any);

      productoRepository.findOne = jest
        .fn()
        .mockResolvedValue(productoConProveedor);
      inventarioRepository.createQueryBuilder = jest.fn(() => ({
        select: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getRawOne: jest.fn().mockResolvedValue({ total: 30 }),
      }));
      ordenesRepository.findOne = jest
        .fn()
        .mockResolvedValueOnce({ ...orden, detalles: [] }) // OC check
        .mockResolvedValue({
          ...orden,
          detalles: [{ ...detalle, cantidad: 70 }],
        }); // final
      detallesRepository.findOne = jest.fn().mockResolvedValue(null);

      const result = await service.reabastecer({ productoId: 'prod-1' });

      expect(result.yaExistia).toBe(false);
      expect(result.esNueva).toBe(false);
      expect(spyAddDetalle).toHaveBeenCalled();
      spyAddDetalle.mockRestore();
    });

    it('requiere confirmación cuando el producto está en una OC pendiente sin recepción', async () => {
      productoRepository.findOne = jest
        .fn()
        .mockResolvedValue(productoConProveedor);
      inventarioRepository.createQueryBuilder = jest.fn(() => ({
        select: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getRawOne: jest.fn().mockResolvedValue({ total: 30 }),
      }));
      detallesRepository.find = jest.fn().mockResolvedValue([
        {
          productoId: 'prod-1',
          cantidad: 20,
          cantidadRecibida: 0,
          ordenCompra: {
            id: 'oc-pendiente',
            folio: 'OC-PENDIENTE',
            proveedorId: 'prov-1',
            status: 'PENDIENTE',
            proveedor: { nombre: 'Proveedor A' },
            detalles: [{ cantidad: 20, cantidadRecibida: 0 }],
          },
        },
      ]);

      const result = await service.reabastecer({ productoId: 'prod-1' });

      expect(result.requiresConfirmacionPendiente).toBe(true);
      expect(result.ordenesPendientes).toHaveLength(1);
      expect(result.ordenesPendientes[0].folio).toBe('OC-PENDIENTE');
    });

    it('no alerta si la OC pendiente es de otro proveedor', async () => {
      productoRepository.findOne = jest
        .fn()
        .mockResolvedValue(productoConProveedor);
      inventarioRepository.createQueryBuilder = jest.fn(() => ({
        select: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getRawOne: jest.fn().mockResolvedValue({ total: 30 }),
      }));
      detallesRepository.find = jest.fn().mockResolvedValue([
        {
          productoId: 'prod-1',
          cantidad: 20,
          cantidadRecibida: 0,
          ordenCompra: {
            id: 'oc-otro',
            folio: 'OC-OTRO',
            proveedorId: 'prov-2',
            status: 'PENDIENTE',
            detalles: [{ cantidad: 20, cantidadRecibida: 0 }],
          },
        },
      ]);
      ordenesRepository.findOne = jest
        .fn()
        .mockResolvedValueOnce(null)
        .mockResolvedValue(orden);
      ordenesRepository.create = jest.fn().mockReturnValue(orden);
      ordenesRepository.save = jest.fn().mockResolvedValue(orden);
      ordenesRepository.createQueryBuilder = mockQueryBuilder(null);

      const result = await service.reabastecer({ productoId: 'prod-1' });

      expect(result.requiresConfirmacionPendiente).toBeUndefined();
      expect(result.esNueva).toBe(true);
    });

    it('no alerta si la OC pendiente ya tiene recepción parcial', async () => {
      productoRepository.findOne = jest
        .fn()
        .mockResolvedValue(productoConProveedor);
      inventarioRepository.createQueryBuilder = jest.fn(() => ({
        select: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getRawOne: jest.fn().mockResolvedValue({ total: 30 }),
      }));
      detallesRepository.find = jest.fn().mockResolvedValue([
        {
          productoId: 'prod-1',
          cantidad: 20,
          cantidadRecibida: 0,
          ordenCompra: {
            id: 'oc-parcial',
            folio: 'OC-PARCIAL',
            proveedorId: 'prov-1',
            status: 'PENDIENTE',
            detalles: [{ cantidad: 10, cantidadRecibida: 5 }],
          },
        },
      ]);
      ordenesRepository.findOne = jest
        .fn()
        .mockResolvedValueOnce(null)
        .mockResolvedValue(orden);
      ordenesRepository.create = jest.fn().mockReturnValue(orden);
      ordenesRepository.save = jest.fn().mockResolvedValue(orden);
      ordenesRepository.createQueryBuilder = mockQueryBuilder(null);

      const result = await service.reabastecer({ productoId: 'prod-1' });

      expect(result.requiresConfirmacionPendiente).toBeUndefined();
      expect(result.esNueva).toBe(true);
    });

    it('permite continuar cuando confirmarPendiente es true', async () => {
      productoRepository.findOne = jest
        .fn()
        .mockResolvedValue(productoConProveedor);
      inventarioRepository.createQueryBuilder = jest.fn(() => ({
        select: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getRawOne: jest.fn().mockResolvedValue({ total: 30 }),
      }));
      detallesRepository.find = jest.fn().mockResolvedValue([
        {
          productoId: 'prod-1',
          cantidad: 20,
          cantidadRecibida: 0,
          ordenCompra: {
            id: 'oc-pendiente',
            folio: 'OC-PENDIENTE',
            proveedorId: 'prov-1',
            status: 'PENDIENTE',
            detalles: [{ cantidad: 20, cantidadRecibida: 0 }],
          },
        },
      ]);
      ordenesRepository.findOne = jest
        .fn()
        .mockResolvedValueOnce(null)
        .mockResolvedValue(orden);
      ordenesRepository.create = jest.fn().mockReturnValue(orden);
      ordenesRepository.save = jest.fn().mockResolvedValue(orden);
      ordenesRepository.createQueryBuilder = mockQueryBuilder(null);

      const result = await service.reabastecer({
        productoId: 'prod-1',
        confirmarPendiente: true,
      });

      expect(result.requiresConfirmacionPendiente).toBeUndefined();
      expect(result.esNueva).toBe(true);
    });

    it('crea nueva OC cuando no hay BORRADOR del proveedor', async () => {
      productoRepository.findOne = jest
        .fn()
        .mockResolvedValue(productoConProveedor);
      inventarioRepository.createQueryBuilder = jest.fn(() => ({
        select: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getRawOne: jest.fn().mockResolvedValue({ total: 30 }),
      }));
      ordenesRepository.findOne = jest
        .fn()
        .mockResolvedValueOnce(null)
        .mockResolvedValue(orden);
      ordenesRepository.create = jest.fn().mockReturnValue(orden);
      ordenesRepository.save = jest.fn().mockResolvedValue(orden);
      ordenesRepository.createQueryBuilder = mockQueryBuilder(null);

      const result = await service.reabastecer({ productoId: 'prod-1' });

      expect(result.esNueva).toBe(true);
      expect(result.yaExistia).toBe(false);
      expect(result.orden).toBeDefined();
    });
  });

  describe('cerrarParcial()', () => {
    const ordenPendiente = {
      ...orden,
      status: 'PENDIENTE',
      observaciones: null,
      detalles: [{ ...detalle, cantidad: 10, cantidadRecibida: 5 }],
    };

    it('cierra la orden con recepción parcial', async () => {
      ordenesRepository.findOne = jest
        .fn()
        .mockResolvedValueOnce(ordenPendiente)
        .mockResolvedValue(ordenPendiente);
      ordenesRepository.save = jest.fn().mockResolvedValue(ordenPendiente);

      const result = await service.cerrarParcial('oc-1');

      expect(result.status).toBe('CERRADA_PARCIAL');
      expect(result.observaciones).toContain('recepción parcial');
      expect(ordenesRepository.save).toHaveBeenCalled();
    });

    it('rechaza una orden sin recepción', async () => {
      const sinRecepcion = {
        ...ordenPendiente,
        detalles: [{ ...detalle, cantidad: 10, cantidadRecibida: 0 }],
      };
      ordenesRepository.findOne = jest.fn().mockResolvedValue(sinRecepcion);

      await expect(service.cerrarParcial('oc-1')).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('rechaza una orden completamente recibida', async () => {
      const completa = {
        ...ordenPendiente,
        detalles: [{ ...detalle, cantidad: 10, cantidadRecibida: 10 }],
      };
      ordenesRepository.findOne = jest.fn().mockResolvedValue(completa);

      await expect(service.cerrarParcial('oc-1')).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('rechaza una orden que no está PENDIENTE', async () => {
      ordenesRepository.findOne = jest
        .fn()
        .mockResolvedValue({ ...ordenPendiente, status: 'BORRADOR' });

      await expect(service.cerrarParcial('oc-1')).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });
  });
});
