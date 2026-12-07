import { BadRequestException } from '@nestjs/common';
import { MovimientosRevertidosService } from './movimientos-revertidos.service';
import { MovimientoAlmacen } from './entities/movimiento-almacen.entity';
import { InventarioAlmacen } from '../inventario-almacen/entities/inventario-almacen.entity';
import { TipoMovimiento } from '../common/constants';

describe('MovimientosRevertidosService', () => {
  const movimientoBase = {
    id: 'movimiento-1',
    productoId: 'producto-1',
    loteId: 'lote-1',
    cantidad: 5,
    revertido: false,
    fecha: new Date('2026-12-01T00:00:00Z'),
    tipoMovimiento: TipoMovimiento.TRANSFERENCIA_BODEGA_VENTAS,
    almacenOrigen: 1,
    almacenDestino: 2,
    userId: 'usuario-1',
  } as MovimientoAlmacen;

  function crearServicio(
    movimiento: MovimientoAlmacen = movimientoBase,
    stockDestino = 10,
    permitirReversiones = true,
  ) {
    const movimientoRepository = {
      findOne: jest.fn(async () => movimiento),
      find: jest.fn(async () => []),
    };
    const inventarioRepository = {
      findOne: jest.fn(async ({ where }: any) => ({
        cantidadActual: where.almacenTipo === movimiento.almacenDestino
          ? stockDestino
          : 10,
        ultimoMovimientoId: null,
      })),
    };
    const configuracionRepository = {
      find: jest.fn(async () => [
        { clave: 'PERMITIR_REVERSIONES', valor: { enabled: permitirReversiones } },
      ]),
    };
    const manager = {
      findOne: jest.fn(async (entity: unknown, options: any) => {
        if (entity === MovimientoAlmacen) return movimiento;
        if (entity === InventarioAlmacen) {
          return {
            cantidadActual:
              options.where.almacenTipo === movimiento.almacenDestino
                ? stockDestino
                : 10,
            ultimoMovimientoId: null,
          };
        }
        return null;
      }),
      create: jest.fn((entity: unknown, data: any) => data),
      save: jest.fn(async (entity: any) => entity),
      find: jest.fn(async () => []),
    };
    const dataSource = {
      transaction: jest.fn(async (callback: any) => callback(manager)),
    };

    const service = new MovimientosRevertidosService(
      {} as any,
      movimientoRepository as any,
      inventarioRepository as any,
      configuracionRepository as any,
      dataSource as any,
    );

    return { service, manager };
  }

  it('bloquea preview de un movimiento VENTA', async () => {
    const { service } = crearServicio({
      ...movimientoBase,
      tipoMovimiento: TipoMovimiento.VENTA,
    } as MovimientoAlmacen);

    const preview = await service.previewReversion(movimientoBase.id);

    expect(preview.puedeRevertir).toBe(false);
    expect(preview.motivoBloqueo).toContain('cancelación de venta');
  });

  it('bloquea preview de un ENTRADA_REVERSION', async () => {
    const { service } = crearServicio({
      ...movimientoBase,
      tipoMovimiento: TipoMovimiento.ENTRADA_REVERSION,
    } as MovimientoAlmacen);

    const preview = await service.previewReversion(movimientoBase.id);

    expect(preview.puedeRevertir).toBe(false);
  });

  it('bloquea preview si el destino no tiene stock suficiente', async () => {
    const { service } = crearServicio(movimientoBase, 1);

    const preview = await service.previewReversion(movimientoBase.id);

    expect(preview.puedeRevertir).toBe(false);
    expect(preview.motivoBloqueo).toContain('Stock insuficiente');
  });

  it('permite preview de una transferencia con stock suficiente', async () => {
    const { service } = crearServicio(movimientoBase, 10);

    const preview = await service.previewReversion(movimientoBase.id);

    expect(preview.puedeRevertir).toBe(true);
  });

  it('rechaza revertir un movimiento VENTA', async () => {
    const { service } = crearServicio({
      ...movimientoBase,
      tipoMovimiento: TipoMovimiento.VENTA,
    } as MovimientoAlmacen);

    await expect(
      service.revertirMovimiento(movimientoBase.id, 'admin-1', 'prueba'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rechaza revertir si el destino no tiene stock suficiente', async () => {
    const { service } = crearServicio(movimientoBase, 1);

    await expect(
      service.revertirMovimiento(movimientoBase.id, 'admin-1', 'prueba'),
    ).rejects.toThrow('Stock insuficiente');
  });
});
