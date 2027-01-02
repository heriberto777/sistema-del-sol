import { ApiProperty } from '@nestjs/swagger';
import { ArrayMinSize, IsArray, IsBoolean, IsOptional, IsString, MinLength, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

/**
 * El navegador ya parseó y validó el .xlsx (`parsearYValidarExcelAplicaciones`)
 * antes de llegar acá — `stackTecnico` ya viene partido por coma y `activo`
 * ya viene convertido de "SI"/"NO" a booleano.
 */
export class FilaImportarAplicacionDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  nombre: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  descripcion?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  repositorioUrl?: string;

  @ApiProperty({ required: false, type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  stackTecnico?: string[];

  @ApiProperty({ required: false })
  @IsOptional()
  @IsBoolean()
  activo?: boolean;
}

export class ImportarAplicacionesDto {
  @ApiProperty({ type: [FilaImportarAplicacionDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => FilaImportarAplicacionDto)
  aplicaciones: FilaImportarAplicacionDto[];
}
