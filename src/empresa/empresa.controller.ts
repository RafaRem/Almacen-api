import { Controller, Get, Put, Body, UseGuards } from '@nestjs/common';
import { EmpresaService } from './empresa.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { UserModule } from '../common/enums/user-module.enum';

@Controller('empresa')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class EmpresaController {
  constructor(private readonly empresaService: EmpresaService) {}

  @Get()
  async getDatosEmpresa() {
    return this.empresaService.getDatosEmpresa();
  }

  @Put()
  @RequirePermission(UserModule.SETTINGS)
  async updateDatosEmpresa(
    @Body()
    data: Partial<{
      nombre: string;
      rfc: string;
      direccion: string;
      telefono: string;
      email: string;
      regimenFiscal: string;
      cp: string;
      ciudad: string;
      estado: string;
    }>,
  ) {
    return this.empresaService.updateDatosEmpresa(data);
  }
}
