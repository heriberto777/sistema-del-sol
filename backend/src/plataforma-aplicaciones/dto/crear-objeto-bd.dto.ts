import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

export class CrearObjetoBdDto {
  @ApiProperty()
  @IsString()
  nombre!: string;

  @ApiProperty({ description: 'Texto libre — tabla, vista, procedimiento almacenado, función, u otro que el usuario defina' })
  @IsString()
  tipo!: string;

  @ApiProperty({ description: 'Texto libre — ej. READ, WRITE, EXEC' })
  @IsString()
  uso!: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  esquema?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  descripcion?: string;
}
