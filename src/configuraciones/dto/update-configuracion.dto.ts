import { IsNumber } from 'class-validator';

export class UpdateConfiguracionDto {
  @IsNumber({ allowNaN: false, allowInfinity: false })
  valor: number;
}
