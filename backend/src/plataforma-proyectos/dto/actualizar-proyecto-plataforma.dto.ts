import { ApiProperty } from '@nestjs/swagger';
import { EstadoProyectoPlataforma } from '@prisma/client';
import { IsDateString, IsEnum, IsNumber, IsOptional, IsString } from 'class-validator';

export class ActualizarProyectoPlataformaDto {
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
  cliente?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  responsable?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsNumber()
  presupuesto?: number;

  @ApiProperty({ required: false, enum: EstadoProyectoPlataforma })
  @IsOptional()
  @IsEnum(EstadoProyectoPlataforma)
  estado?: EstadoProyectoPlataforma;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsDateString()
  fechaInicio?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsDateString()
  fechaFinEstimada?: string;
}
