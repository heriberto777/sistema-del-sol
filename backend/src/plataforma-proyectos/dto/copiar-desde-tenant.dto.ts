import { ApiProperty } from '@nestjs/swagger';
import { IsString, MinLength } from 'class-validator';

export class CopiarDesdeTenantDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  tenantId: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  proyectoId: string;
}
