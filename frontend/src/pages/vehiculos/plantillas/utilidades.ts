import { VehiculoPublico } from '../../../types/vehiculos';

export function precioFormateado(v: Pick<VehiculoPublico, 'precio' | 'moneda'>): string {
  const simbolo = v.moneda === 'DOP' ? 'RD$' : 'US$';
  return `${simbolo} ${Number(v.precio).toLocaleString('es-DO')}`;
}

/** Mismo criterio simple que BotonWhatsAppProducto/pages/inmobiliaria/plantillas/utilidades.ts — sin librería de formato de teléfono en el repo. */
export function telefonoWhatsapp(telefono: string): string {
  const digitos = telefono.replace(/\D/g, '');
  return digitos.length === 10 ? `1${digitos}` : digitos;
}

export function mensajeWhatsappVehiculo(v: Pick<VehiculoPublico, 'titulo' | 'precio' | 'moneda'>): string {
  const simbolo = v.moneda === 'DOP' ? 'RD$' : 'US$';
  return `Hola! Me interesa *${v.titulo}* (${simbolo} ${Number(v.precio).toLocaleString('es-DO')}): ${window.location.href}`;
}

export const MAX_COMPARAR = 4;
