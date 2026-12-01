import { Controller, Get, Res } from '@nestjs/common';
import { TicketUploadsService } from './ticket-uploads.service';
import * as fs from 'fs';
import * as path from 'path';

@Controller('public/ticket')
export class PublicTicketLogoController {
  constructor(private readonly ticketUploadsService: TicketUploadsService) {}

  @Get('logo')
  async getLogo(@Res() res: any): Promise<any> {
    const logo = await this.ticketUploadsService.getLogoFile();
    if (!logo) {
      return res.status(404).json({ error: 'Logo no encontrado' });
    }

    res.setHeader('Content-Type', logo.mimeType);
    res.setHeader(
      'Content-Disposition',
      `inline; filename="ticket-logo${path.extname(logo.filePath)}"`,
    );
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    const fileStream = fs.createReadStream(logo.filePath);
    fileStream.pipe(res);
    return new Promise<void>((resolve, reject) => {
      fileStream.on('end', () => resolve());
      fileStream.on('error', (error) => reject(error));
    });
  }
}
