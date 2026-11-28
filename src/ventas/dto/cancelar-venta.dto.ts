import { IsOptional, IsString, MaxLength } from 'class-validator';

export class CancelarVentaDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  motivo?: string;
}
