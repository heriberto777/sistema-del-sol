import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsEnum, IsInt, IsNumber, IsOptional, IsString, IsUUID, Matches, MaxLength, Min, ValidateNested } from 'class-validator';
import { CombustibleVehiculo, CondicionVehiculo, EstadoVehiculo, TipoVehiculo, TransmisionVehiculo } from '@prisma/client';

/** Mismo criterio de validación que ImagenPropiedadDto — data URI, tope de peso. */
export class ImagenVehiculoDto {
  @ApiProperty({ description: 'Data URI completa (data:image/...;base64,...)' })
  @IsString()
  @Matches(/^data:image\/(jpeg|jpg|png|webp);base64,/, { message: 'imagen debe ser una data URI de imagen (jpeg/png/webp)' })
  @MaxLength(2_000_000, { message: 'La imagen es demasiado pesada — comprimila antes de subirla' })
  imagen: string;
}

export class CrearVehiculoDto {
  @ApiProperty()
  @IsString()
  @MaxLength(40)
  codigo: string;

  @ApiProperty()
  @IsString()
  @MaxLength(160)
  titulo: string;

  @ApiProperty()
  @IsString()
  @MaxLength(60)
  marca: string;

  @ApiProperty()
  @IsString()
  @MaxLength(60)
  modelo: string;

  @ApiProperty()
  @IsInt()
  @Min(1900)
  anio: number;

  @ApiProperty({ enum: TipoVehiculo })
  @IsEnum(TipoVehiculo)
  tipo: TipoVehiculo;

  @ApiProperty({ enum: CondicionVehiculo })
  @IsEnum(CondicionVehiculo)
  condicion: CondicionVehiculo;

  @ApiProperty({ enum: TransmisionVehiculo })
  @IsEnum(TransmisionVehiculo)
  transmision: TransmisionVehiculo;

  @ApiProperty({ enum: CombustibleVehiculo })
  @IsEnum(CombustibleVehiculo)
  combustible: CombustibleVehiculo;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsInt()
  @Min(0)
  kilometraje?: number;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  color?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  placa?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  chasis?: string;

  @ApiProperty({ enum: EstadoVehiculo, required: false, default: EstadoVehiculo.ACTIVO })
  @IsOptional()
  @IsEnum(EstadoVehiculo)
  estado?: EstadoVehiculo;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  precio: number;

  @ApiProperty({ required: false, default: 'USD' })
  @IsOptional()
  @IsString()
  @MaxLength(3)
  moneda?: string;

  @ApiProperty()
  @IsString()
  @MaxLength(200)
  ubicacion: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  descripcion?: string;

  @ApiProperty({ required: false, type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @ArrayMaxSize(20)
  caracteristicas?: string[];

  @ApiProperty({ required: false, description: 'Empleado (agente) asignado' })
  @IsOptional()
  @IsUUID()
  agenteId?: string | null;

  @ApiProperty({ required: false, default: false })
  @IsOptional()
  @IsBoolean()
  destacado?: boolean;

  @ApiProperty({ required: false, default: true })
  @IsOptional()
  @IsBoolean()
  visibleEnPortal?: boolean;

  @ApiProperty({ required: false, type: [ImagenVehiculoDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => ImagenVehiculoDto)
  imagenes?: ImagenVehiculoDto[];
}
