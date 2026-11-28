import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Query,
  UseGuards,
  Request,
} from '@nestjs/common';
import { ClientesService } from './clientes.service';
import { CreateClienteDto, UpdateClienteDto } from './dto/create-cliente.dto';
import {
  CreateClienteFullDto,
  UpdateClienteFullDto,
} from './dto/cliente-full.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import {
  RequireAnyPermission,
  RequirePermission,
} from '../common/decorators/require-permission.decorator';
import { UserModule } from '../common/enums/user-module.enum';

@Controller('clientes')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class ClientesController {
  constructor(private readonly clientesService: ClientesService) {}

  @Post()
  @RequirePermission(UserModule.CUSTOMERS)
  create(@Body() createClienteDto: CreateClienteDto) {
    return this.clientesService.create(createClienteDto);
  }

  @Get()
  @RequireAnyPermission([
    UserModule.CUSTOMERS,
    UserModule.PUNTO_VENTA,
    UserModule.BILLING,
    UserModule.INVOICES,
    UserModule.DOCUMENTS,
    UserModule.COBRANZA,
    UserModule.REPORTS,
  ])
  findAll(
    @Query('statusId') statusId?: string,
    @Query('nombre') nombre?: string,
  ) {
    return this.clientesService.findAll(statusId, nombre);
  }

  @Get(':id')
  @RequireAnyPermission([
    UserModule.CUSTOMERS,
    UserModule.PUNTO_VENTA,
    UserModule.BILLING,
    UserModule.INVOICES,
    UserModule.DOCUMENTS,
    UserModule.COBRANZA,
    UserModule.REPORTS,
  ])
  findOne(@Param('id') id: string) {
    return this.clientesService.findOne(id);
  }

  @Post('full')
  @RequirePermission(UserModule.CUSTOMERS)
  createFull(@Body() dto: CreateClienteFullDto, @Request() req: any) {
    return this.clientesService.createFull(dto, req.user?.id);
  }

  @Patch(':id/full')
  @RequirePermission(UserModule.CUSTOMERS)
  updateFull(
    @Param('id') id: string,
    @Body() dto: UpdateClienteFullDto,
    @Request() req: any,
  ) {
    return this.clientesService.updateFull(id, dto, req.user?.id);
  }

  @Patch(':id')
  @RequirePermission(UserModule.CUSTOMERS)
  update(@Param('id') id: string, @Body() updateClienteDto: UpdateClienteDto) {
    return this.clientesService.update(id, updateClienteDto);
  }

  @Delete(':id')
  @RequirePermission(UserModule.CUSTOMERS)
  remove(@Param('id') id: string) {
    return this.clientesService.remove(id);
  }
}
