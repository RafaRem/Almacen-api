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
import { CategoriasClienteService } from './categorias-cliente.service';
import {
  CreateCategoriaClienteDto,
  UpdateCategoriaClienteDto,
} from './dto/create-categoria-cliente.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import {
  RequireAnyPermission,
  RequirePermission,
} from '../common/decorators/require-permission.decorator';
import { UserModule } from '../common/enums/user-module.enum';

@Controller('categorias-cliente')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class CategoriasClienteController {
  constructor(private readonly categoriasService: CategoriasClienteService) {}

  @Post()
  @RequirePermission(UserModule.CATEGORIES)
  create(@Body() createDto: CreateCategoriaClienteDto) {
    return this.categoriasService.create(createDto);
  }

  @Get()
  @RequireAnyPermission([
    UserModule.CATEGORIES,
    UserModule.CUSTOMERS,
    UserModule.DISCOUNTS,
  ])
  findAll() {
    return this.categoriasService.findAll();
  }

  @Get(':id')
  @RequireAnyPermission([
    UserModule.CATEGORIES,
    UserModule.CUSTOMERS,
    UserModule.DISCOUNTS,
  ])
  findOne(@Param('id') id: string) {
    return this.categoriasService.findOne(id);
  }

  @Patch(':id')
  @RequirePermission(UserModule.CATEGORIES)
  update(
    @Param('id') id: string,
    @Body() updateDto: UpdateCategoriaClienteDto,
  ) {
    return this.categoriasService.update(id, updateDto);
  }

  @Delete(':id')
  @RequirePermission(UserModule.CATEGORIES)
  remove(@Param('id') id: string) {
    return this.categoriasService.remove(id);
  }
}
