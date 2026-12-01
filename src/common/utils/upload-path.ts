import { BadRequestException } from '@nestjs/common';
import { join, resolve, sep } from 'path';

export function getUploadsRoot(): string {
  return resolve(process.env.UPLOADS_DIR || join(process.cwd(), 'uploads'));
}

export function resolveUploadPath(relativePath: string): string {
  const raw = typeof relativePath === 'string' ? relativePath.trim() : '';
  if (!raw) {
    throw new BadRequestException('Ruta de archivo inválida');
  }

  const withoutLeadingSlash = raw.replace(/^[/\\]+/, '');
  const relative = withoutLeadingSlash.startsWith('uploads/')
    ? withoutLeadingSlash.slice('uploads/'.length)
    : withoutLeadingSlash;

  const root = getUploadsRoot();
  const target = resolve(root, relative);
  const rootPrefix = root.endsWith(sep) ? root : `${root}${sep}`;

  if (target !== root && !target.startsWith(rootPrefix)) {
    throw new BadRequestException('Ruta de archivo inválida');
  }

  return target;
}
