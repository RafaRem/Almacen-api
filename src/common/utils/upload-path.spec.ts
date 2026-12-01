import { BadRequestException } from '@nestjs/common';
import { getUploadsRoot, resolveUploadPath } from './upload-path';

describe('upload-path', () => {
  it('resuelve rutas legacy /uploads dentro del directorio permitido', () => {
    const filePath = resolveUploadPath(
      '/uploads/facturas/factura-1/archivo.xml',
    );

    expect(filePath).toBe(`${getUploadsRoot()}/facturas/factura-1/archivo.xml`);
  });

  it('resuelve rutas relativas dentro de uploads', () => {
    const filePath = resolveUploadPath('clientes/cliente-1/documento.pdf');

    expect(filePath).toBe(
      `${getUploadsRoot()}/clientes/cliente-1/documento.pdf`,
    );
  });

  it('rechaza traversal fuera de uploads', () => {
    expect(() => resolveUploadPath('../../etc/passwd')).toThrow(
      BadRequestException,
    );
  });

  it('rechaza rutas vacías', () => {
    expect(() => resolveUploadPath('')).toThrow(BadRequestException);
  });
});
