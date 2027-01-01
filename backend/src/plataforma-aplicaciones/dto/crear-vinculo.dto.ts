import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

export class CrearVinculoDto {
  @ApiProperty({ description: 'id de la otra aplicación del catálogo de la que depende esta' })
  @IsString()
  destinoId!: string;

  @ApiProperty({ required: false, description: 'Texto libre — ej. "vía su API", "vía base de datos compartida"' })
  @IsOptional()
  @IsString()
  nota?: string;
}
