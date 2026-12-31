import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

export class CrearAplicacionDto {
  @ApiProperty()
  @IsString()
  nombre!: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  descripcion?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  repositorioUrl?: string;

  @ApiProperty({ required: false, description: 'Texto libre — nunca una lista cerrada de stacks soportados' })
  @IsOptional()
  @IsString()
  stackTecnico?: string;
}
