import { ApiProperty } from '@nestjs/swagger';
import { IsArray, IsOptional, IsString } from 'class-validator';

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

  @ApiProperty({
    required: false,
    type: [String],
    description: 'Lista de texto libre — nunca una lista cerrada de stacks soportados',
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  stackTecnico?: string[];
}
