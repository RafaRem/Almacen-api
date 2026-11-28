import {
  IsDateString,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { TipoDocumento } from '../../common/enums/tipo-documento.enum';

export class CreateDocumentoClienteDto {
  @IsEnum(TipoDocumento)
  tipoDocumento: TipoDocumento;

  @IsUUID()
  clienteId: string;

  @IsString()
  @MaxLength(255)
  nombreArchivo: string;

  @IsString()
  @MaxLength(500)
  rutaArchivo: string;

  @IsString()
  @MaxLength(100)
  mimeType: string;

  @IsOptional()
  @IsDateString()
  vigencia?: string;
}

export class UpdateDocumentoClienteDto {
  @IsOptional()
  @IsDateString()
  vigencia?: string;

  @IsOptional()
  @IsEnum(TipoDocumento)
  tipoDocumento?: TipoDocumento;
}
