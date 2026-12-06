import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  ParseUUIDPipe,
  HttpCode,
  HttpStatus,
  UseGuards,
  Res,
  Request,
} from '@nestjs/common';
import { FacturasService } from './facturas.service';
import { CreateFacturaDto } from './dto/create-factura.dto';
import { UpdateFacturaDto } from './dto/update-factura.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequireAnyPermission } from '../common/decorators/require-permission.decorator';
import { UserModule } from '../common/enums/user-module.enum';
import * as fs from 'fs';

@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequireAnyPermission([UserModule.INVOICES, UserModule.BILLING])
@Controller('facturas')
export class FacturasController {
  constructor(private readonly facturasService: FacturasService) {}

  @Post()
  create(
    @Body() createFacturaDto: CreateFacturaDto,
    @Request() req: { user?: { id?: string } },
  ) {
    return this.facturasService.create(createFacturaDto, req.user?.id);
  }

  @Get()
  findAll(
    @Query('page') page: string = '1',
    @Query('limit') limit: string = '10',
    @Query('clienteId') clienteId?: string,
    @Query('folio') folio?: string,
    @Query('serie') serie?: string,
    @Query('fechaFrom') fechaFrom?: string,
    @Query('fechaTo') fechaTo?: string,
    @Query('statusId') statusId?: string,
  ) {
    return this.facturasService.findAll(
      parseInt(page, 10),
      parseInt(limit, 10),
      { clienteId, folio, serie, fechaFrom, fechaTo, statusId },
    );
  }

  @Get('preview')
  preview(
    @Body('productos') productos: CreateFacturaDto['productos'],
    @Body('clienteId') clienteId?: string,
  ) {
    return this.facturasService.preview(productos, clienteId);
  }

  @Get(':id/xml')
  downloadXml(@Param('id', ParseUUIDPipe) id: string, @Res() res: any) {
    return this.sendArchivo(id, 'xml', res);
  }

  @Get(':id/pdf')
  downloadPdf(@Param('id', ParseUUIDPipe) id: string, @Res() res: any) {
    return this.sendArchivo(id, 'pdf', res);
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.facturasService.findOne(id);
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() updateFacturaDto: UpdateFacturaDto,
  ) {
    return this.facturasService.update(id, updateFacturaDto);
  }

  @Post(':id/marcar-como-timbrada-demo')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequireAnyPermission([UserModule.INVOICES, UserModule.BILLING])
  marcarComoTimbradaDemo(@Param('id', ParseUUIDPipe) id: string) {
    return this.facturasService.marcarComoTimbradaDemo(id);
  }

  @Post(':id/timbrar')
  @HttpCode(HttpStatus.OK)
  timbrar(@Param('id', ParseUUIDPipe) id: string) {
    return this.facturasService.timbrar(id);
  }

  @Post(':id/cancelar')
  @HttpCode(HttpStatus.OK)
  cancelar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body('motivo') motivo?: string,
  ) {
    return this.facturasService.cancelar(id, motivo);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.facturasService.remove(id);
  }
  private async sendArchivo(
    id: string,
    tipo: 'xml' | 'pdf',
    res: any,
  ): Promise<any> {
    const archivo = await this.facturasService.getArchivoFile(id, tipo);
    const fileName = archivo.fileName.replace(/["\r\n;]/g, '');
    res.setHeader('Content-Type', archivo.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const stream = fs.createReadStream(archivo.filePath);
    stream.pipe(res);
    return new Promise<void>((resolve, reject) => {
      stream.on('end', () => resolve());
      stream.on('error', (error) => reject(error));
    });
  }
}
