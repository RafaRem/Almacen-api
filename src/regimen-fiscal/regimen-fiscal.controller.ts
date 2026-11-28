import {
  Controller,
  Get,
  Param,
  ParseIntPipe,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RegimenFiscalService } from './regimen-fiscal.service';
import { RegimenFiscal } from './entities/regimen-fiscal.entity';

@Controller('regimen-fiscal')
@UseGuards(JwtAuthGuard)
export class RegimenFiscalController {
  constructor(private readonly regimenFiscalService: RegimenFiscalService) {}

  @Get()
  async findAll(): Promise<RegimenFiscal[]> {
    return this.regimenFiscalService.findAll();
  }

  @Get(':id')
  async findOne(@Param('id', ParseIntPipe) id: number): Promise<RegimenFiscal> {
    return this.regimenFiscalService.findOne(id);
  }
}
