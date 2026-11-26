import { IsArray, IsOptional, IsEnum } from 'class-validator';
import { UserModule } from '../../common/enums/user-module.enum';

export class UpdateUserPermissionsDto {
  @IsArray()
  @IsEnum(UserModule, { each: true })
  @IsOptional()
  modules?: UserModule[];
}
