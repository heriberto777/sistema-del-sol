import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

export class CrearDocumentoDto {
  @ApiProperty()
  @IsString()
  titulo!: string;

  @ApiProperty({ description: 'Texto libre — manual, diagrama, runbook, u otro que el usuario defina' })
  @IsString()
  tipo!: string;

  @ApiProperty()
  @IsString()
  url!: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  notas?: string;
}
