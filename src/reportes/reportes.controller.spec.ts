import { ReportesController } from './reportes.controller';

describe('ReportesController utilidad', () => {
  function crearControlador() {
    const service = {
      getVentasPorCliente: jest.fn(async () => [
        {
          folioVenta: 1,
          utilidad: 100,
          utilidadBruta: 120,
        },
      ]),
      getKardexDetalleProducto: jest.fn(async () => ({
        producto: { id: 'producto-1' },
        trazabilidad: [
          {
            folioVenta: 1,
            utilidad: 100,
            utilidadBruta: 120,
          },
        ],
      })),
    };
    return {
      controller: new ReportesController(service as any),
      service,
    };
  }

  it('oculta utilidad en ventas por cliente a usuario no admin', async () => {
    const { controller } = crearControlador();
    const result = await controller.getVentasPorCliente(
      '',
      '',
      '',
      '',
      { user: { id: 'user-1', tipo: 'usuario' } },
    );
    expect(result[0]).not.toHaveProperty('utilidad');
    expect(result[0]).not.toHaveProperty('utilidadBruta');
  });

  it('mantiene utilidad en ventas por cliente para admin', async () => {
    const { controller } = crearControlador();
    const result = await controller.getVentasPorCliente(
      '',
      '',
      '',
      '',
      { user: { id: 'admin-1', tipo: 'admin' } },
    );
    expect(result[0].utilidad).toBe(100);
  });

  it('pasa el filtro de producto a ventas por cliente', async () => {
    const { controller, service } = crearControlador();
    await controller.getVentasPorCliente(
      '',
      '',
      '',
      'Paracetamol',
      { user: { id: 'admin-1', tipo: 'admin' } },
    );
    expect(service.getVentasPorCliente).toHaveBeenCalledWith(
      expect.objectContaining({ productoNombre: 'Paracetamol' }),
    );
  });

  it('oculta utilidad del kardex a usuario no admin', async () => {
    const { controller } = crearControlador();
    const result = await controller.getKardexDetalleProducto(
      'producto-1',
      '',
      '',
      { user: { id: 'user-1', tipo: 'usuario' } },
    );
    expect(result.trazabilidad[0]).not.toHaveProperty('utilidad');
    expect(result.trazabilidad[0]).not.toHaveProperty('utilidadBruta');
  });

  it('mantiene utilidad del kardex para admin', async () => {
    const { controller } = crearControlador();
    const result = await controller.getKardexDetalleProducto(
      'producto-1',
      '',
      '',
      { user: { id: 'admin-1', tipo: 'admin' } },
    );
    expect(result.trazabilidad[0].utilidad).toBe(100);
  });
});
