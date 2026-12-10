import { BadRequestException } from '@nestjs/common';
import { FacturasService } from './facturas.service';
import { Factura, FacturaStatus } from './entities/factura.entity';
import { FacturaDetalle } from './entities/factura-detalle.entity';
import { Cliente } from '../clientes/entities/cliente.entity';
import { Venta } from '../ventas/entities/venta.entity';
import { DetalleVenta } from '../ventas/entities/detalle-venta.entity';

describe('FacturasService create', () => {
  const ventaId = '11111111-1111-4111-8111-111111111111';
  const clienteId = '22222222-2222-4222-8222-222222222222';
  const otroClienteId = '33333333-3333-4333-8333-333333333333';

  function crearVenta(overrides: Partial<Venta> = {}): Venta {
    return {
      id: ventaId,
      folio: 7,
      clienteId: null,
      statusId: 1,
      observaciones: null,
      ...overrides,
    } as Venta;
  }

  function crearCliente(overrides: Partial<Cliente> = {}): Cliente {
    return {
      id: clienteId,
      nombre: 'Edgar Rafael',
      apellidoPaterno: 'Rembao',
      apellidoMaterno: 'Quintero',
      email: 'rrembao0@gmail.com',
      statusId: 1,
      ...overrides,
    } as Cliente;
  }

  function crearManager(
    venta: Venta,
    cliente: Cliente,
    fiscal: Record<string, string> | null = {
      rfc: 'REQE970126JFA',
      razonSocial: 'Edgar Rafael Rembao Quintero',
      regimenCode: '626',
      codigoPostal: '81248',
    },
    facturaExistente: Partial<Factura> | null = null,
  ) {
    const facturaCreada = {
      id: '44444444-4444-4444-8444-444444444444',
      ventaId,
      clienteId: cliente.id,
    };
    const repositories = new Map<unknown, any>();
    const repository = (entity: unknown, factory: () => any) => {
      if (!repositories.has(entity)) repositories.set(entity, factory());
      return repositories.get(entity);
    };

    const manager = {
      findOne: jest.fn(async (entity: unknown, options?: any) => {
        if (entity === Venta) return venta;
        if (entity === Factura) {
          if (!facturaExistente) return null;
          const statusFilter = options?.where?.statusId;
          const statuses = statusFilter?._value;
          if (Array.isArray(statuses)) {
            return statuses.includes(facturaExistente.statusId)
              ? facturaExistente
              : null;
          }
          return facturaExistente;
        }
        return null;
      }),
      getRepository: jest.fn((entity: unknown) =>
        repository(entity, () => {
          if (entity === Venta) {
            return { findOne: jest.fn(async () => venta) };
          }
          if (entity === DetalleVenta) {
            return {
              find: jest.fn(async () => [
                {
                  id: 'detalle-1',
                  ventaId,
                  productoId: '55555555-5555-4555-8555-555555555555',
                  cantidad: 2,
                  precioUnitario: 10,
                  descuentoLinea: 0,
                  tipoPresentacion: 'PIEZA',
                  factorUnidades: 1,
                  producto: { nombre: 'Producto', claveProdServ: '01010101', claveUnidad: 'H87' },
                  presentacion: null,
                },
              ]),
            };
          }
          if (entity === Cliente) {
            return { findOne: jest.fn(async () => cliente) };
          }
          if (entity === Factura) {
            return {
              create: jest.fn((data: any) => ({ ...facturaCreada, ...data })),
            };
          }
          if (entity === FacturaDetalle) {
            return {
              create: jest.fn((data: any) => data),
              save: jest.fn(async (data: any) => data),
            };
          }
          return {};
        }),
      ),
      query: jest.fn(async (sql: string) => {
        if (sql.includes('facturacion_cliente')) {
          return fiscal ? [fiscal] : [];
        }
        if (sql.includes('nextval')) {
          return [{ folio: 1 }];
        }
        return [];
      }),
      save: jest.fn(async (entity: any) => entity),
    };

    return manager;
  }

  function crearServicio(manager: any) {
    const facturaRepository = {
      manager: {
        transaction: jest.fn(async (callback: any) => callback(manager)),
      },
      findOne: jest.fn(async () => ({ id: '44444444-4444-4444-8444-444444444444' })),
      query: jest.fn(async () => [{ folio: 1 }]),
    };

    const service = new FacturasService(
      facturaRepository as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
    );

    return { service, facturaRepository };
  }

  function dto(overrides: Record<string, any> = {}) {
    return {
      ventaId,
      tipoComprobante: 'I',
      metodoPago: 'PUE',
      productos: [],
      ...overrides,
    } as any;
  }

  it('rechaza facturar una venta cancelada', async () => {
    const manager = crearManager(crearVenta({ statusId: 2 }), crearCliente());
    const { service } = crearServicio(manager);

    await expect(service.create(dto(), 'usuario-1')).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('rechaza un cliente distinto al cliente de la venta', async () => {
    const manager = crearManager(
      crearVenta({ clienteId }),
      crearCliente(),
    );
    const { service } = crearServicio(manager);

    await expect(
      service.create(dto({ clienteId: otroClienteId }), 'usuario-1'),
    ).rejects.toThrow('debe coincidir con el cliente de la venta');
  });

  it('exige cliente cuando la venta no tiene cliente', async () => {
    const manager = crearManager(crearVenta(), crearCliente());
    const { service } = crearServicio(manager);

    await expect(service.create(dto(), 'usuario-1')).rejects.toThrow(
      'La venta no tiene cliente',
    );
  });

  it('usa el cliente de la venta y no lo reemplaza', async () => {
    const venta = crearVenta({ clienteId });
    const manager = crearManager(venta, crearCliente());
    const { service } = crearServicio(manager);

    await service.create(dto(), 'usuario-1');

    const factura = manager.getRepository(Factura).create.mock.results[0].value;
    expect(factura.clienteId).toBe(clienteId);
    expect(manager.save.mock.calls.some(([entity]) => entity === venta)).toBe(false);
  });

  it('asigna cliente a la venta y deja nota cuando no tenía cliente', async () => {
    const venta = crearVenta();
    const manager = crearManager(venta, crearCliente());
    const { service } = crearServicio(manager);

    await service.create(dto({ clienteId }), 'usuario-1');

    expect(venta.clienteId).toBe(clienteId);
    expect(venta.observaciones).toContain('Cliente asignado al facturar');
    expect(manager.save).toHaveBeenCalledWith(venta);
  });

  it('usa MAX(folio)+1 si la secuencia no existe', async () => {
    const manager = crearManager(crearVenta({ clienteId }), crearCliente());
    const { service, facturaRepository } = crearServicio(manager);
    facturaRepository.query
      .mockRejectedValueOnce(new Error('sequence missing'))
      .mockResolvedValueOnce([{ folio: 3 }]);

    await service.create(dto(), 'usuario-1');

    const factura = manager.getRepository(Factura).create.mock.results[0].value;
    expect(factura.folio).toBe(3);
  });

  it('permite facturar de nuevo si la factura anterior está cancelada', async () => {
    const manager = crearManager(
      crearVenta({ clienteId }),
      crearCliente(),
      undefined,
      { id: 'factura-cancelada', ventaId, statusId: FacturaStatus.CANCELADA },
    );
    const { service } = crearServicio(manager);

    await expect(service.create(dto(), 'usuario-1')).resolves.toBeTruthy();
  });

  it('rechaza una nueva factura si ya existe una activa', async () => {
    const manager = crearManager(
      crearVenta({ clienteId }),
      crearCliente(),
      undefined,
      { id: 'factura-timbrada', ventaId, statusId: FacturaStatus.TIMBRADA },
    );
    const { service } = crearServicio(manager);

    await expect(service.create(dto(), 'usuario-1')).rejects.toThrow(
      'ya tiene una factura asociada',
    );
  });

  it('deja nota fiscal cuando el cliente no tiene datos completos', async () => {
    const manager = crearManager(crearVenta({ clienteId }), crearCliente(), null);
    const { service } = crearServicio(manager);

    await service.create(dto(), 'usuario-1');

    const factura = manager.getRepository(Factura).create.mock.results[0].value;
    expect(factura.observaciones).toContain('Aviso: cliente sin datos fiscales');
  });
});
