import { Controller, Get, Patch, Param, Body, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AdminGuard } from '../common/guards/admin.guard';
import { ConfiguracionesService } from './configuraciones.service';
import { UpdateConfiguracionDto } from './dto/update-configuracion.dto';

@Controller('configuraciones')
export class ConfiguracionesController {
  constructor(
    private readonly configuracionesService: ConfiguracionesService,
  ) {}

  @Get(':clave')
  @UseGuards(JwtAuthGuard)
  async getByClave(@Param('clave') clave: string) {
    const config = await this.configuracionesService.getByClave(clave);
    if (!config) {
      return { clave, valor: null };
    }
    return { clave: config.clave, valor: Number(config.valor) };
  }

  @Patch(':clave')
  @UseGuards(JwtAuthGuard, AdminGuard)
  async updateValor(
    @Param('clave') clave: string,
    @Body() body: UpdateConfiguracionDto,
  ) {
    const config = await this.configuracionesService.setValor(
      clave,
      body.valor,
    );
    return { clave: config.clave, valor: Number(config.valor) };
  }
}
