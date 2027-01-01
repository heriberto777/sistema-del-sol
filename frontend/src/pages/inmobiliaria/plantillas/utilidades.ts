import { PropiedadPublica } from '../../../types/inmobiliaria';

export function precioFormateado(p: Pick<PropiedadPublica, 'precio' | 'moneda' | 'operacion'>): string {
  const simbolo = p.moneda === 'DOP' ? 'RD$' : 'US$';
  const sufijo = p.operacion === 'ALQUILER' ? '/mes' : '';
  return `${simbolo} ${Number(p.precio).toLocaleString('es-DO')}${sufijo}`;
}

/** Mismo criterio simple que BotonWhatsAppProducto/PedidosTiendaPanel — sin librería de formato de teléfono en el repo. */
export function telefonoWhatsapp(telefono: string): string {
  const digitos = telefono.replace(/\D/g, '');
  return digitos.length === 10 ? `1${digitos}` : digitos;
}

export function mensajeWhatsappPropiedad(p: Pick<PropiedadPublica, 'titulo' | 'precio' | 'moneda'>): string {
  const simbolo = p.moneda === 'DOP' ? 'RD$' : 'US$';
  return `Hola! Me interesa *${p.titulo}* (${simbolo} ${Number(p.precio).toLocaleString('es-DO')}): ${window.location.href}`;
}

export const MAX_COMPARAR = 4;
