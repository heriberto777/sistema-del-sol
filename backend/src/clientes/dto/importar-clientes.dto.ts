import { ApiProperty } from '@nestjs/swagger';
import { CondicionPago, TipoCliente, TipoComprobanteFiscal } from '@prisma/client';
import { ArrayMinSize, IsArray, IsBoolean, IsEmail, IsEnum, IsInt, IsNumber, IsOptional, IsString, Min, MinLength, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

/**
 * `terminoPago`/`categoria` son nombres (no ids) — se resuelven por nombre
 * exacto y, si no existen todavía en el tenant, se CREAN al vuelo (mismo
 * criterio que `categoria` en la importación de Productos). `listaPrecio`
 * en cambio nunca se crea desde acá — si el nombre no existe, la fila
 * queda en error (tiene reglas propias de precios, no tiene sentido
 * improvisarla desde un Excel).
 */
export class FilaImportarClienteDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  nombre: string;

  @ApiProperty({ required: false, enum: TipoCliente, default: TipoCliente.PERSONA_FISICA })
  @IsOptional()
  @IsEnum(TipoCliente)
  tipo?: TipoCliente;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  rncCedula?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  telefono?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  direccion?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  nombreContacto?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  telefonoSecundario?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsNumber()
  @Min(0)
  limiteCredito?: number;

  @ApiProperty({ required: false, description: 'Nombre de Categoría de Cliente — se busca por nombre exacto y se crea si no existe' })
  @IsOptional()
  @IsString()
  categoria?: string;

  @ApiProperty({ required: false, description: 'Nombre de Lista de Precio — debe existir, nunca se crea desde el import' })
  @IsOptional()
  @IsString()
  listaPrecio?: string;

  @ApiProperty({ required: false, description: 'Nombre de Término de Pago — se busca por nombre exacto y se crea (con plazoPagoDias de la misma fila, o 30 si no viene) si no existe' })
  @IsOptional()
  @IsString()
  terminoPago?: string;

  @ApiProperty({ required: false, default: 30 })
  @IsOptional()
  @IsInt()
  @Min(1)
  plazoPagoDias?: number;

  @ApiProperty({ required: false, enum: TipoComprobanteFiscal })
  @IsOptional()
  @IsEnum(TipoComprobanteFiscal)
  comprobanteFiscalPorDefecto?: TipoComprobanteFiscal;

  @ApiProperty({ required: false, enum: CondicionPago })
  @IsOptional()
  @IsEnum(CondicionPago)
  condicionPagoPorDefecto?: CondicionPago;

  @ApiProperty({ required: false, default: true })
  @IsOptional()
  @IsBoolean()
  notificacionesEmailHabilitadas?: boolean;

  @ApiProperty({ required: false, default: true })
  @IsOptional()
  @IsBoolean()
  notificacionesWhatsappHabilitadas?: boolean;
}

export class ImportarClientesDto {
  @ApiProperty({ type: [FilaImportarClienteDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => FilaImportarClienteDto)
  clientes: FilaImportarClienteDto[];
}
