import { ConfiguracionService } from './configuracion.service';
import { ConfiguracionSistema } from './entities/configuracion-sistema.entity';

describe('ConfiguracionService', () => {
  const repo = {
    findOne: jest.fn(),
    create: jest.fn((data) => data),
    save: jest.fn((data) => Promise.resolve({ ...data, id: 'cfg-1' })),
  };

  let service: ConfiguracionService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new ConfiguracionService(repo as any);
  });

  it('crea la configuración cuando no existe', async () => {
    repo.findOne.mockResolvedValue(null);

    await expect(
      service.updateConfiguracion(
        'ticket-mensaje',
        { mensaje: 'Nuevo pie' },
        'user-1',
      ),
    ).resolves.toEqual(
      expect.objectContaining({
        clave: 'ticket-mensaje',
        valor: { mensaje: 'Nuevo pie' },
        activo: true,
        updatedBy: 'user-1',
      }),
    );

    expect(repo.create).toHaveBeenCalledWith({
      clave: 'ticket-mensaje',
      valor: { mensaje: 'Nuevo pie' },
      activo: true,
      updatedBy: 'user-1',
    });
  });

  it('actualiza la configuración existente', async () => {
    const existing = {
      clave: 'ticket-mensaje',
      valor: { mensaje: 'Viejo' },
      activo: false,
    } as ConfiguracionSistema;
    repo.findOne.mockResolvedValue(existing);

    await service.updateConfiguracion(
      'ticket-mensaje',
      { mensaje: 'Nuevo' },
      'user-2',
    );

    expect(existing.valor).toEqual({ mensaje: 'Nuevo' });
    expect(existing.updatedBy).toBe('user-2');
    expect(existing.activo).toBe(true);
    expect(repo.save).toHaveBeenCalledWith(existing);
  });
});
