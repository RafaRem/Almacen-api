import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
} from '@nestjs/common';
import { LotesService } from './lotes.service';
import { CreateLoteDto } from './dto/create-lote.dto';
import { UpdateLoteDto } from './dto/update-lote.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequireAnyPermission } from '../common/decorators/require-permission.decorator';
import { UserModule } from '../common/enums/user-module.enum';

@Controller('lotes')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class LotesController {
  constructor(private readonly lotesService: LotesService) {}

  @Post()
  @RequireAnyPermission([UserModule.BATCHES, UserModule.INVENTORY])
  create(@Body() createLoteDto: CreateLoteDto) {
    return this.lotesService.create(createLoteDto);
  }

  @Get()
  @RequireAnyPermission([
    UserModule.BATCHES,
    UserModule.INVENTORY,
    UserModule.RECEPTION,
    UserModule.PURCHASE_ORDERS,
  ])
  findAll() {
    return this.lotesService.findAll();
  }

  @Get(':id')
  @RequireAnyPermission([
    UserModule.BATCHES,
    UserModule.INVENTORY,
    UserModule.RECEPTION,
    UserModule.PURCHASE_ORDERS,
  ])
  findOne(@Param('id') id: string) {
    return this.lotesService.findOne(id);
  }

  @Get('producto/:productoId')
  @RequireAnyPermission([
    UserModule.BATCHES,
    UserModule.INVENTORY,
    UserModule.RECEPTION,
    UserModule.PURCHASE_ORDERS,
  ])
  findByProducto(@Param('productoId') productoId: string) {
    return this.lotesService.findByProducto(productoId);
  }

  @Patch(':id')
  @RequireAnyPermission([UserModule.BATCHES, UserModule.INVENTORY])
  update(@Param('id') id: string, @Body() updateLoteDto: UpdateLoteDto) {
    return this.lotesService.update(id, updateLoteDto);
  }

  @Delete(':id')
  @RequireAnyPermission([UserModule.BATCHES, UserModule.INVENTORY])
  remove(@Param('id') id: string) {
    return this.lotesService.remove(id);
  }
}
