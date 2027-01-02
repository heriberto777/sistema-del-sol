import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

export class ActualizarVinculoDto {
  @ApiProperty({ required: false, description: 'Texto libre — ej. "vía su API", "vía base de datos compartida"' })
  @IsOptional()
  @IsString()
  nota?: string;
}
