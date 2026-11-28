import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { CorteCajaService } from './corte-caja.service';
import { VentaDelCorteDto } from './dto/corte-caja.dto';

const mockCorteCajaRepository = {
  findOne: jest.fn(),
  create: jest.fn(),
  save: jest.fn(),
  find: jest.fn(),
};

const mockCorteCajaVentaRepository = {
  findOne: jest.fn(),
  create: jest.fn(),
  save: jest.fn(),
};

const mockVentaRepository = {
  createQueryBuilder: jest.fn(),
};

const mockDataSource = {
  query: jest.fn(),
};

const venta = (
  overrides: Partial<VentaDelCorteDto> = {},
): VentaDelCorteDto => ({
  id: 'venta-1',
  folio: 1,
  total: 100,
  metodopago: 'EFECTIVO',
  createdat: new Date('2026-11-26T10:00:00Z'),
  clienteNombre: 'Cliente General',
  statusId: 1,
  cancelada: false,
  cancelacion: null,
  ...overrides,
});

describe('CorteCajaService', () => {
  let service: CorteCajaService;

  beforeEach(() => {
    jest.clearAllMocks();
    mockCorteCajaRepository.findOne.mockResolvedValue({
      id: 'corte-1',
      usuarioId: 'seller-1',
    });
    mockDataSource.query.mockResolvedValue([]);

    service = new CorteCajaService(
      mockCorteCajaRepository as never,
      mockCorteCajaVentaRepository as never,
      mockVentaRepository as never,
      mockDataSource as never,
    );
  });

  describe('getResumenCorte()', () => {
    it('calcula el neto solo con ventas activas y separa canceladas', async () => {
      jest.spyOn(service, 'getVentasDelCorte').mockResolvedValue([
        venta({ id: 'activa-1', total: 100 }),
        venta({
          id: 'activa-2',
          total: 200,
          metodopago: 'TARJETA',
        }),
        venta({
          id: 'cancelada-1',
          total: 50,
          statusId: 2,
          cancelada: true,
          cancelacion: {
            fecha: '2026-11-26T11:00:00Z',
            motivo: 'Error de captura',
            detalle: 'Solicitó Vendedor; autorizó Admin',
          },
        }),
      ]);

      const resumen = await service.getResumenCorte('corte-1');

      expect(resumen.totalVentas).toBe(300);
      expect(resumen.cantidadVentas).toBe(2);
      expect(resumen.ticketPromedio).toBe(150);
      expect(resumen.totalCanceladas).toBe(50);
      expect(resumen.cantidadCanceladas).toBe(1);
      expect(resumen.desgloseMetodosPago).toEqual(
        expect.arrayContaining([
          { metodoPago: 'EFECTIVO', total: 100, cantidad: 1 },
          { metodoPago: 'TARJETA', total: 200, cantidad: 1 },
        ]),
      );
      expect(resumen.desgloseMetodosPago).toHaveLength(2);
    });

    it('devuelve cero en ticket promedio cuando no hay ventas activas', async () => {
      jest.spyOn(service, 'getVentasDelCorte').mockResolvedValue([
        venta({
          statusId: 2,
          cancelada: true,
          total: 80,
          cancelacion: null,
        }),
      ]);

      const resumen = await service.getResumenCorte('corte-1');

      expect(resumen.totalVentas).toBe(0);
      expect(resumen.cantidadVentas).toBe(0);
      expect(resumen.ticketPromedio).toBe(0);
      expect(resumen.totalCanceladas).toBe(80);
      expect(resumen.cantidadCanceladas).toBe(1);
      expect(resumen.desgloseMetodosPago).toEqual([]);
    });

    it('permite al dueño del corte y al admin, pero bloquea a otro vendedor', async () => {
      jest.spyOn(service, 'getVentasDelCorte').mockResolvedValue([]);

      await expect(
        service.getResumenCorte('corte-1', {
          id: 'seller-1',
          tipo: 'usuario',
        }),
      ).resolves.toBeDefined();

      await expect(
        service.getResumenCorte('corte-1', {
          id: 'admin-1',
          tipo: 'admin',
        }),
      ).resolves.toBeDefined();

      await expect(
        service.getResumenCorte('corte-1', {
          id: 'seller-2',
          tipo: 'usuario',
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('devuelve 404 si el corte no existe', async () => {
      mockCorteCajaRepository.findOne.mockResolvedValue(null);

      await expect(
        service.getResumenCorte('corte-x', {
          id: 'seller-1',
          tipo: 'usuario',
        }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('getVentasDelCorte()', () => {
    it('marca canceladas e interpreta la auditoría de observaciones', async () => {
      const queryBuilder = {
        leftJoin: jest.fn().mockReturnThis(),
        select: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        getRawMany: jest.fn().mockResolvedValue([
          {
            id: 'venta-1',
            folio: '7',
            total: '237.00',
            metodopago: 'EFECTIVO',
            createdat: new Date('2026-11-26T10:00:00Z'),
            updatedat: new Date('2026-11-26T11:00:00Z'),
            statusid: 2,
            observaciones:
              '[2026-11-26T11:00:00.000Z] Solicitó QA Vendedor (seller-1); autorizó QA Admin (admin-1): venta cancelada - Error de captura',
            clienteNombre: 'Cliente General',
          },
        ]),
      };
      mockVentaRepository.createQueryBuilder.mockReturnValue(queryBuilder);

      const ventas = await service.getVentasDelCorte('corte-1');

      expect(ventas[0]).toMatchObject({
        id: 'venta-1',
        folio: 7,
        total: 237,
        statusId: 2,
        cancelada: true,
        cancelacion: {
          fecha: '2026-11-26T11:00:00.000Z',
          motivo: 'Error de captura',
          detalle:
            'Solicitó QA Vendedor (seller-1); autorizó QA Admin (admin-1)',
        },
      });
    });

    it('no expone la consulta de ventas a un usuario ajeno', async () => {
      await expect(
        service.getVentasDelCorte('corte-1', {
          id: 'seller-2',
          tipo: 'usuario',
        }),
      ).rejects.toThrow(ForbiddenException);

      expect(mockVentaRepository.createQueryBuilder).not.toHaveBeenCalled();
    });
  });
});
