import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, EntityManager } from 'typeorm';
import { CorteCaja, CorteCajaStatus } from './entities/corte-caja.entity';
import { CorteCajaVenta } from './entities/corte-caja-venta.entity';
import { Venta } from '../ventas/entities/venta.entity';
import {
  CancelacionCorteDto,
  ResumenCorteCajaDto,
  VentaDelCorteDto,
  ImpuestosDesgloseDto,
} from './dto/corte-caja.dto';

type CorteUsuario = {
  id?: string;
  tipo?: string;
};

@Injectable()
export class CorteCajaService {
  private readonly logger = new Logger(CorteCajaService.name);

  constructor(
    @InjectRepository(CorteCaja)
    private readonly corteCajaRepository: Repository<CorteCaja>,
    @InjectRepository(CorteCajaVenta)
    private readonly corteCajaVentaRepository: Repository<CorteCajaVenta>,
    @InjectRepository(Venta)
    private readonly ventaRepository: Repository<Venta>,
    private readonly dataSource: DataSource,
  ) {}

  async getCorteActivo(usuarioId: string): Promise<CorteCaja | null> {
    return this.corteCajaRepository.findOne({
      where: {
        usuarioId,
        status: CorteCajaStatus.ABIERTA,
      },
      order: { fechaApertura: 'DESC' },
    });
  }

  async aperturarCaja(usuarioId: string): Promise<CorteCaja> {
    const existente = await this.getCorteActivo(usuarioId);
    if (existente) {
      throw new BadRequestException(
        'Ya existe un corte de caja abierto para este usuario',
      );
    }

    const corte = this.corteCajaRepository.create({
      usuarioId,
      fechaApertura: new Date(),
      status: CorteCajaStatus.ABIERTA,
    });

    return this.corteCajaRepository.save(corte);
  }

  async cerrarCaja(corteId: string, usuarioId: string): Promise<CorteCaja> {
    const corte = await this.corteCajaRepository.findOne({
      where: { id: corteId },
    });

    if (!corte) {
      throw new NotFoundException('Corte de caja no encontrado');
    }

    if (corte.usuarioId !== usuarioId) {
      throw new BadRequestException('Este corte no pertenece al usuario');
    }

    if (corte.status === CorteCajaStatus.CERRADA) {
      throw new BadRequestException('Este corte ya está cerrado');
    }

    corte.fechaCierre = new Date();
    corte.status = CorteCajaStatus.CERRADA;

    return this.corteCajaRepository.save(corte);
  }

  async getVentasDelCorte(
    corteId: string,
    usuario?: CorteUsuario,
  ): Promise<VentaDelCorteDto[]> {
    if (usuario) {
      await this.assertPuedeVerCorte(corteId, usuario);
    }

    const ventas = await this.ventaRepository
      .createQueryBuilder('v')
      .leftJoin(
        'corte_caja_venta',
        'ccv',
        'ccv.venta_id = v.id AND ccv.corte_caja_id = :corteId',
        { corteId },
      )
      .leftJoin('clientes', 'cl', 'cl.id = v.clienteid')
      .select([
        'v.id as id',
        'v.folio as folio',
        'v.total as total',
        'v.metodopago as metodopago',
        'v.createdat as createdat',
        'v.updatedat as updatedat',
        'v.statusid as statusid',
        'v.observaciones as observaciones',
        "COALESCE(NULLIF(TRIM(CONCAT(cl.nombre, ' ', cl.\"apellidoPaterno\", ' ', cl.\"apellidoMaterno\")), ''), 'Cliente General') as \"clienteNombre\"",
      ])
      .where('ccv.id IS NOT NULL')
      .orderBy('v.createdat', 'DESC')
      .getRawMany();

    return ventas.map((v) => {
      const statusId = Number(v.statusid);
      return {
        id: v.id,
        folio: Number(v.folio),
        total: Number(v.total),
        metodopago: v.metodopago,
        createdat: v.createdat,
        clienteNombre: v.clienteNombre,
        statusId,
        cancelada: statusId === 2,
        cancelacion: this.parseCancelacion(
          v.observaciones,
          v.updatedat,
          statusId,
        ),
      };
    });
  }

  async getResumenCorte(
    corteId: string,
    usuario?: CorteUsuario,
  ): Promise<ResumenCorteCajaDto> {
    if (usuario) {
      await this.assertPuedeVerCorte(corteId, usuario);
    }

    const ventas = await this.getVentasDelCorte(corteId);
    const ventasActivas = ventas.filter((venta) => venta.statusId === 1);
    const ventasCanceladas = ventas.filter((venta) => venta.statusId === 2);

    const desgloseMetodosPago: Record<
      string,
      { total: number; cantidad: number }
    > = {};

    for (const venta of ventasActivas) {
      const metodo = venta.metodopago || 'OTRO';
      if (!desgloseMetodosPago[metodo]) {
        desgloseMetodosPago[metodo] = { total: 0, cantidad: 0 };
      }
      desgloseMetodosPago[metodo].total += venta.total;
      desgloseMetodosPago[metodo].cantidad += 1;
    }

    const impuestos = await this.getImpuestosDelCorte(corteId);
    const totalVentas = this.round2(
      ventasActivas.reduce((sum, venta) => sum + venta.total, 0),
    );
    const totalCanceladas = this.round2(
      ventasCanceladas.reduce((sum, venta) => sum + venta.total, 0),
    );

    return {
      totalVentas,
      cantidadVentas: ventasActivas.length,
      totalCanceladas,
      cantidadCanceladas: ventasCanceladas.length,
      ticketPromedio:
        ventasActivas.length > 0
          ? this.round2(totalVentas / ventasActivas.length)
          : 0,
      desgloseMetodosPago: Object.entries(desgloseMetodosPago).map(
        ([metodoPago, data]) => ({
          metodoPago,
          total: this.round2(data.total),
          cantidad: data.cantidad,
        }),
      ),
      impuestos,
    };
  }

  private async assertPuedeVerCorte(
    corteId: string,
    usuario: CorteUsuario,
  ): Promise<void> {
    const corte = await this.corteCajaRepository.findOne({
      where: { id: corteId },
    });

    if (!corte) {
      throw new NotFoundException('Corte de caja no encontrado');
    }

    if (usuario.tipo === 'admin') {
      return;
    }

    if (!usuario.id || corte.usuarioId !== usuario.id) {
      throw new ForbiddenException('No tienes acceso a este corte de caja');
    }
  }

  private parseCancelacion(
    observaciones: string | null,
    updatedAt: Date | string | null,
    statusId: number,
  ): CancelacionCorteDto | null {
    if (statusId !== 2) return null;

    const lineas = String(observaciones || '')
      .split(/\r?\n/)
      .map((linea) => linea.trim())
      .filter(Boolean);

    for (let i = lineas.length - 1; i >= 0; i -= 1) {
      const match = lineas[i].match(
        /^\[(.+?)\]\s+(.+?):\s+venta cancelada\s+-\s+(.+)$/i,
      );
      if (match) {
        return {
          fecha: match[1].trim(),
          motivo: match[3].trim(),
          detalle: match[2].trim(),
        };
      }
    }

    const fecha = updatedAt ? new Date(updatedAt) : null;
    return {
      fecha:
        fecha && !Number.isNaN(fecha.getTime()) ? fecha.toISOString() : null,
      motivo: null,
      detalle: null,
    };
  }

  private round2(value: number): number {
    return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
  }

  private async getImpuestosDelCorte(
    corteId: string,
  ): Promise<ImpuestosDesgloseDto> {
    const result = await this.dataSource.query(
      `
      SELECT
        COALESCE(ia.iva_cfdi, 0) as iva_tasa,
        SUM(dv.subtotal) as base_imponible
      FROM detalle_venta dv
      JOIN ventas v ON v.id = dv.ventaid
      JOIN lotes l ON l.id = dv.loteid
      JOIN (
        SELECT DISTINCT ON ("loteId") id, "loteId", iva_cfdi
        FROM inventario_almacen
        ORDER BY "loteId", id
      ) ia ON ia."loteId" = l.id
      JOIN corte_caja_venta ccv ON ccv.venta_id = dv.ventaid
      WHERE ccv.corte_caja_id = $1 AND v.statusid = 1
      GROUP BY ia.iva_cfdi
      `,
      [corteId],
    );

    let ivaCeroVentasGravadas = 0;
    let ivaDieciseisVentasGravadas = 0;
    let ivaDieciseisCobrado = 0;

    for (const row of result) {
      const tasa = Number(row.iva_tasa) || 0;
      const base = Number(row.base_imponible) || 0;

      if (tasa === 0) {
        ivaCeroVentasGravadas += base;
      } else if (tasa === 16) {
        ivaDieciseisVentasGravadas += base;
        ivaDieciseisCobrado += (base * tasa) / 100;
      }
    }

    return {
      ivaCero: {
        cobrado: 0,
        ventasGravadas: Math.round(ivaCeroVentasGravadas * 100) / 100,
      },
      ivaDieciseis: {
        cobrado: Math.round(ivaDieciseisCobrado * 100) / 100,
        ventasGravadas: Math.round(ivaDieciseisVentasGravadas * 100) / 100,
      },
    };
  }

  async vincularVentaACorte(
    ventaId: string,
    usuarioId: string,
    manager?: EntityManager,
  ): Promise<void> {
    const corteCajaRepo = manager
      ? manager.getRepository(CorteCaja)
      : this.corteCajaRepository;

    const ventaRepo = manager
      ? manager.getRepository(CorteCajaVenta)
      : this.corteCajaVentaRepository;

    const corte = await corteCajaRepo.findOne({
      where: { usuarioId, status: CorteCajaStatus.ABIERTA },
      order: { fechaApertura: 'DESC' },
    });

    if (!corte) {
      this.logger.warn(
        `No hay corte de caja activo para usuario ${usuarioId}, venta ${ventaId} no vinculada`,
      );
      return;
    }

    const existente = await ventaRepo.findOne({
      where: { ventaId },
    });

    if (existente) {
      return;
    }

    const link = ventaRepo.create({
      corteCajaId: corte.id,
      ventaId,
    });

    await ventaRepo.save(link);
  }

  async getHistorialCortes(
    usuarioId: string,
    limit = 10,
    filtroUsuarioId?: string,
  ): Promise<CorteCaja[]> {
    const where: any = {};
    if (filtroUsuarioId) {
      where.usuarioId = filtroUsuarioId;
    } else {
      where.usuarioId = usuarioId;
    }
    return this.corteCajaRepository.find({
      where,
      order: { fechaApertura: 'DESC' },
      take: limit,
    });
  }
}
