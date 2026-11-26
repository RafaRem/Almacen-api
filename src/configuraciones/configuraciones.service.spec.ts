import { BadRequestException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import {
  createMockRepository,
  MockRepository,
} from '../test-utils/mock-repository';
import { Configuracion } from './entities/configuracion.entity';
import { ConfiguracionesService } from './configuraciones.service';

describe('ConfiguracionesService', () => {
  let service: ConfiguracionesService;
  let repository: MockRepository<Configuracion>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ConfiguracionesService,
        {
          provide: getRepositoryToken(Configuracion),
          useValue: createMockRepository<Configuracion>(),
        },
      ],
    }).compile();

    service = module.get(ConfiguracionesService);
    repository = module.get(getRepositoryToken(Configuracion));
  });

  it('permite actualizar claves conocidas dentro del rango', async () => {
    repository.findOne?.mockResolvedValue({
      id: 1,
      clave: 'iva_global',
      valor: 16,
    });
    repository.save?.mockImplementation((entity) => Promise.resolve(entity));

    await expect(service.setValor('iva_global', 8)).resolves.toMatchObject({
      clave: 'iva_global',
      valor: 8,
    });
  });

  it('rechaza claves no permitidas', async () => {
    await expect(service.setValor('clave_arbitraria', 1)).rejects.toThrow(
      BadRequestException,
    );
  });

  it('rechaza IVA fuera de rango', async () => {
    await expect(service.setValor('iva_global', -1)).rejects.toThrow(
      BadRequestException,
    );
    await expect(service.setValor('iva_global', 101)).rejects.toThrow(
      BadRequestException,
    );
  });

  it('rechaza márgenes negativos', async () => {
    await expect(service.setValor('margen_minimo', -1)).rejects.toThrow(
      BadRequestException,
    );
  });
});
