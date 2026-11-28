export class AperturaCajaDto {
  usuarioId: string;
}

export class ImpuestosDesgloseDto {
  ivaCero: {
    cobrado: number;
    ventasGravadas: number;
  };
  ivaDieciseis: {
    cobrado: number;
    ventasGravadas: number;
  };
}

export class CancelacionCorteDto {
  fecha: string | null;
  motivo: string | null;
  detalle: string | null;
}

export class ResumenCorteCajaDto {
  totalVentas: number;
  cantidadVentas: number;
  totalCanceladas: number;
  cantidadCanceladas: number;
  ticketPromedio: number;
  desgloseMetodosPago: {
    metodoPago: string;
    total: number;
    cantidad: number;
  }[];
  impuestos: ImpuestosDesgloseDto;
}

export class VentaDelCorteDto {
  id: string;
  folio: number;
  total: number;
  metodopago: string;
  createdat: Date;
  clienteNombre: string;
  statusId: number;
  cancelada: boolean;
  cancelacion: CancelacionCorteDto | null;
}
