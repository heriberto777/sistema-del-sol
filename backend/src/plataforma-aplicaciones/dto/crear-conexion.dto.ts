import { ApiProperty } from '@nestjs/swagger';
import { IsArray, IsBoolean, IsOptional, IsString } from 'class-validator';

export class CrearConexionDto {
  @ApiProperty()
  @IsString()
  nombre!: string;

  @ApiProperty({ description: 'Texto libre — nunca una lista cerrada (API REST, webhook, base de datos, mensajería, etc.)' })
  @IsString()
  tipo!: string;

  @ApiProperty({ description: 'Texto libre — producción, staging, desarrollo, u otro nombre que el usuario defina' })
  @IsString()
  entorno!: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  host?: string;

  @ApiProperty({ required: false, type: [String], description: 'Solo nombres de variables de entorno — nunca su valor' })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  variablesEntorno?: string[];

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  notas?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsBoolean()
  activo?: boolean;
}
