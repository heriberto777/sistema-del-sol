import { ApiProperty } from '@nestjs/swagger';
import { IsArray, IsBoolean, IsOptional, IsString } from 'class-validator';

export class ActualizarAplicacionDto {
  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  nombre?: string;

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

  @ApiProperty({ required: false, description: 'Marcar inactiva no borra el catálogo ni el historial — solo cambia su visibilidad en el listado' })
  @IsOptional()
  @IsBoolean()
  activo?: boolean;
}
