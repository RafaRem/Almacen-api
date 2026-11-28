import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RecepcionesController } from './recepciones.controller';
import { RecepcionesService } from './recepciones.service';
import { Recepcion } from './entities/recepcion.entity';
import { ProveedoresModule } from '../proveedores/proveedores.module';
import { CommonModule } from '../common/common.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Recepcion]),
    ProveedoresModule,
    CommonModule,
  ],
  controllers: [RecepcionesController],
  providers: [RecepcionesService],
  exports: [RecepcionesService],
})
export class RecepcionModule {}
