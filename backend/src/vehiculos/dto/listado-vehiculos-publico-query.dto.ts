import { Transform, Type } from 'class-transformer';
import { IsArray, IsEnum, IsInt, IsOptional, IsString, IsUUID, Min } from 'class-validator';
import { CombustibleVehiculo, CondicionVehiculo, TipoVehiculo } from '@prisma/client';
import { ListadoQueryDto } from '../../common/dto/listado-query.dto';

export class ListadoVehiculosPublicoQueryDto extends ListadoQueryDto {
  @IsOptional()
  @IsString()
  marca?: string;

  @IsOptional()
  @IsEnum(TipoVehiculo)
  tipo?: TipoVehiculo;

  @IsOptional()
  @IsEnum(CondicionVehiculo)
  condicion?: CondicionVehiculo;

  @IsOptional()
  @IsEnum(CombustibleVehiculo)
  combustible?: CombustibleVehiculo;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  precioMin?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  precioMax?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1900)
  anioMin?: number;

  /** Favoritos/comparador — lista de ids separados por coma, ej. `?ids=a,b,c`. */
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.split(',').filter(Boolean) : value))
  @IsArray()
  @IsUUID('4', { each: true })
  ids?: string[];
}
