import { ApiProperty } from '@nestjs/swagger';
import { ArrayUnique, IsArray, IsOptional, IsString } from 'class-validator';

export class RegistrarCambioDto {
  @ApiProperty({ required: false, description: 'Opcional — el historial siempre ordena por fecha, nunca por versión' })
  @IsOptional()
  @IsString()
  version?: string;

  @ApiProperty({ description: 'Texto libre — ej. feature, fix, hotfix, refactor' })
  @IsString()
  tipo!: string;

  @ApiProperty()
  @IsString()
  resumen!: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  detalle?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  notasRollback?: string;

  @ApiProperty({ required: false, type: [String], description: 'IDs de AplicacionObjetoBd tocados — puede ser un arreglo vacío' })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  objetosBdIds?: string[];

  @ApiProperty({ required: false, type: [String], description: 'IDs de AplicacionConexion tocadas — puede ser un arreglo vacío' })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  conexionesIds?: string[];
}
