export interface ImagenVehiculo {
  id: string;
  imagen: string;
  orden: number;
}

export interface AgenteOpcion {
  id: string;
  nombre: string;
}

/** Shape del agente en el catálogo PÚBLICO — sin id, con teléfono para el link de WhatsApp (ver VehiculosPublicaService). */
export interface AgentePublico {
  nombre: string;
  telefono: string | null;
}

export interface Vehiculo {
  id: string;
  codigo: string;
  titulo: string;
  marca: string;
  modelo: string;
  anio: number;
  tipo: string;
  condicion: string;
  transmision: string;
  combustible: string;
  kilometraje: number | null;
  color: string | null;
  placa: string | null;
  chasis: string | null;
  estado: string;
  precio: string;
  moneda: string;
  ubicacion: string;
  descripcion: string | null;
  caracteristicas: string[];
  agenteId: string | null;
  agente: AgenteOpcion | null;
  destacado: boolean;
  visibleEnPortal: boolean;
  imagenes: ImagenVehiculo[];
}

/** Shape que devuelve el catálogo PÚBLICO (`VehiculosPublicaService`) — mismos campos salvo `agente`/sin `agenteId`, ver AgentePublico. */
export interface VehiculoPublico extends Omit<Vehiculo, 'agenteId' | 'agente'> {
  agente: AgentePublico | null;
}

export const TIPOS_VEHICULO = ['AUTOMOVIL', 'SUV', 'PICKUP', 'VAN', 'MOTOCICLETA', 'CAMION', 'BUS'] as const;
export const ETIQUETA_TIPO_VEHICULO: Record<string, string> = {
  AUTOMOVIL: 'Automóvil',
  SUV: 'SUV',
  PICKUP: 'Pickup',
  VAN: 'Van',
  MOTOCICLETA: 'Motocicleta',
  CAMION: 'Camión',
  BUS: 'Bus',
};

export const CONDICIONES_VEHICULO = ['NUEVO', 'USADO'] as const;
export const ETIQUETA_CONDICION_VEHICULO: Record<string, string> = { NUEVO: 'Nuevo', USADO: 'Usado' };

export const TRANSMISIONES_VEHICULO = ['MANUAL', 'AUTOMATICA'] as const;
export const ETIQUETA_TRANSMISION_VEHICULO: Record<string, string> = { MANUAL: 'Manual', AUTOMATICA: 'Automática' };

export const COMBUSTIBLES_VEHICULO = ['GASOLINA', 'DIESEL', 'HIBRIDO', 'ELECTRICO', 'GAS'] as const;
export const ETIQUETA_COMBUSTIBLE_VEHICULO: Record<string, string> = {
  GASOLINA: 'Gasolina',
  DIESEL: 'Diésel',
  HIBRIDO: 'Híbrido',
  ELECTRICO: 'Eléctrico',
  GAS: 'Gas',
};

export const ESTADOS_VEHICULO = ['ACTIVO', 'PAUSADO', 'RESERVADO', 'VENDIDO'] as const;
export const ETIQUETA_ESTADO_VEHICULO: Record<string, string> = {
  ACTIVO: 'Activo',
  PAUSADO: 'Pausado',
  RESERVADO: 'Reservado',
  VENDIDO: 'Vendido',
};

/** Sugeridas en el formulario — el campo real (`Vehiculo.caracteristicas`) acepta cualquier texto libre, ver schema.prisma. */
export const CARACTERISTICAS_SUGERIDAS = ['Aire acondicionado', 'Cámara de reversa', 'Sensores de parqueo', 'Vidrios eléctricos', 'Llantas nuevas', 'Sunroof', 'Bluetooth', 'Alarma'];
