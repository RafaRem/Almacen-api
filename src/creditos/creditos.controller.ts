import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  UseGuards,
  Request,
} from '@nestjs/common';
import { CreditosService, CreateCreditoDto } from './creditos.service';
import { Credito } from './entities/credito.entity';
import { MovimientoCredito } from './entities/movimiento-credito.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequireAnyPermission } from '../common/decorators/require-permission.decorator';
import { UserModule } from '../common/enums/user-module.enum';

@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('creditos')
export class CreditosController {
  constructor(private readonly creditosService: CreditosService) {}

  @Get('cliente/:clienteId')
  @RequireAnyPermission([
    UserModule.PUNTO_VENTA,
    UserModule.COBRANZA,
    UserModule.CUSTOMERS,
  ])
  async findByCliente(
    @Param('clienteId') clienteId: string,
  ): Promise<Credito | null> {
    return this.creditosService.findByCliente(clienteId);
  }

  @Get('cliente/:clienteId/disponible')
  @RequireAnyPermission([
    UserModule.PUNTO_VENTA,
    UserModule.COBRANZA,
    UserModule.CUSTOMERS,
  ])
  async getDisponible(
    @Param('clienteId') clienteId: string,
  ): Promise<{ disponible: number }> {
    const disponible = await this.creditosService.getDisponible(clienteId);
    return { disponible };
  }

  @Get('cliente/:clienteId/movimientos')
  @RequireAnyPermission([
    UserModule.PUNTO_VENTA,
    UserModule.COBRANZA,
    UserModule.CUSTOMERS,
  ])
  async getMovimientos(
    @Param('clienteId') clienteId: string,
  ): Promise<MovimientoCredito[]> {
    return this.creditosService.getMovimientos(clienteId);
  }

  @Post('cliente/:clienteId')
  @RequireAnyPermission([UserModule.COBRANZA, UserModule.CUSTOMERS])
  async create(
    @Param('clienteId') clienteId: string,
    @Body() createDto: CreateCreditoDto,
    @Request() req,
  ): Promise<Credito> {
    return this.creditosService.create(clienteId, createDto, req.user?.id);
  }

  @Patch('cliente/:clienteId')
  @RequireAnyPermission([UserModule.COBRANZA, UserModule.CUSTOMERS])
  async update(
    @Param('clienteId') clienteId: string,
    @Body() updateDto: Partial<CreateCreditoDto>,
    @Request() req,
  ): Promise<Credito> {
    return this.creditosService.update(clienteId, updateDto, req.user?.id);
  }

  @Post('cliente/:clienteId/usar')
  @RequireAnyPermission([UserModule.PUNTO_VENTA, UserModule.COBRANZA])
  async usarCredito(
    @Param('clienteId') clienteId: string,
    @Body() body: { monto: number },
    @Request() req,
  ): Promise<Credito> {
    return this.creditosService.usarCredito(
      clienteId,
      body.monto,
      req.user?.id,
    );
  }

  @Delete('cliente/:clienteId')
  @RequireAnyPermission([UserModule.COBRANZA, UserModule.CUSTOMERS])
  async delete(@Param('clienteId') clienteId: string): Promise<void> {
    return this.creditosService.delete(clienteId);
  }
}
