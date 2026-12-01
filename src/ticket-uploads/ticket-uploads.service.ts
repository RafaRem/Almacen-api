import { Injectable, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfiguracionSistema } from '../configuracion/entities/configuracion-sistema.entity';
import { getUploadsRoot } from '../common/utils/upload-path';
import * as fs from 'fs';
import * as path from 'path';

interface MulterFile {
  fieldname: string;
  originalname: string;
  encoding: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

const LOGO_MIME_EXTENSIONS: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

const LOGO_MIME_TYPES: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

@Injectable()
export class TicketUploadsService {
  private readonly uploadsDir = path.join(getUploadsRoot(), 'ticket');

  constructor(
    @InjectRepository(ConfiguracionSistema)
    private configuracionRepository: Repository<ConfiguracionSistema>,
  ) {
    if (!fs.existsSync(this.uploadsDir)) {
      fs.mkdirSync(this.uploadsDir, { recursive: true });
    }
  }

  async saveLogo(
    file: MulterFile,
    userId: string,
  ): Promise<{ logoUrl: string }> {
    if (!file) {
      throw new BadRequestException('No se proporcionó archivo');
    }

    const extension = LOGO_MIME_EXTENSIONS[file.mimetype];
    if (!extension) {
      throw new BadRequestException(
        'Tipo de archivo no permitido. Solo JPG, PNG o WEBP',
      );
    }

    const maxSize = 5 * 1024 * 1024;
    if (file.size > maxSize) {
      throw new BadRequestException(
        'El archivo excede el tamaño máximo de 5MB',
      );
    }

    const previousLogo = this.findLogoFile();
    if (previousLogo) {
      try {
        fs.unlinkSync(previousLogo);
      } catch {
        // Si no se puede borrar el anterior, el nuevo logo sigue siendo válido.
      }
    }

    const fileName = `logo${extension}`;
    fs.writeFileSync(path.join(this.uploadsDir, fileName), file.buffer);

    const logoUrl = '/public/ticket/logo';
    await this.saveLogoUrl(logoUrl, userId);

    return { logoUrl };
  }

  async getLogoUrl(): Promise<string | null> {
    const logoFile = await this.getLogoFile();
    return logoFile ? '/public/ticket/logo' : null;
  }

  async getLogoFile(): Promise<{
    filePath: string;
    mimeType: string;
  } | null> {
    const config = await this.configuracionRepository.findOne({
      where: { clave: 'ticket_logo' },
    });
    if (!config || config.activo === false) {
      return null;
    }

    const filePath = this.findLogoFile();
    if (!filePath) return null;

    const extension = path.extname(filePath).toLowerCase();
    const mimeType = LOGO_MIME_TYPES[extension];
    if (!mimeType) return null;

    return { filePath, mimeType };
  }

  async deleteLogo(userId: string): Promise<{ success: boolean }> {
    const logoFile = this.findLogoFile();
    if (logoFile) {
      try {
        fs.unlinkSync(logoFile);
      } catch {
        // La configuración se desactiva aunque el archivo ya no exista.
      }
    }

    const config = await this.configuracionRepository.findOne({
      where: { clave: 'ticket_logo' },
    });
    if (config) {
      config.activo = false;
      config.updatedBy = userId;
      await this.configuracionRepository.save(config);
    }

    return { success: true };
  }

  private findLogoFile(): string | null {
    if (!fs.existsSync(this.uploadsDir)) return null;

    const candidates = ['logo.png', 'logo.jpg', 'logo.jpeg', 'logo.webp'];
    for (const fileName of candidates) {
      const filePath = path.join(this.uploadsDir, fileName);
      if (fs.existsSync(filePath)) return filePath;
    }

    return null;
  }

  private async saveLogoUrl(logoUrl: string, userId: string): Promise<void> {
    let config = await this.configuracionRepository.findOne({
      where: { clave: 'ticket_logo' },
    });

    if (config) {
      config.valor = { logoUrl };
      config.updatedBy = userId;
      config.activo = true;
    } else {
      config = this.configuracionRepository.create({
        clave: 'ticket_logo',
        valor: { logoUrl },
        descripcion: 'URL del logo para tickets',
        updatedBy: userId,
        activo: true,
      });
    }

    await this.configuracionRepository.save(config);
  }
}
