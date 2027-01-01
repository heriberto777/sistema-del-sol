import {
  crearClavesPortalPublico,
  resolverBannerAnuncioPortal,
  resolverPlantillaPortal,
  resolverTemaPortalPublico,
} from './resolver-config-portal-publico';

describe('resolverTemaPortalPublico', () => {
  it('sin insignias de ecommerce (vertical de solo-ficha), no incluye estiloInsignia*', () => {
    const tema = resolverTemaPortalPublico(undefined, '#ff0000', false);
    expect(tema.colorAcento).toBe('#ff0000');
    expect(tema.estiloInsigniaOferta).toBeUndefined();
    expect(tema.estiloInsigniaSinStock).toBeUndefined();
  });

  it('con insignias de ecommerce habilitadas, las incluye con sus defaults', () => {
    const tema = resolverTemaPortalPublico(undefined, undefined, true);
    expect(tema.estiloInsigniaOferta).toBe('CLASICO');
    expect(tema.estiloInsigniaSinStock).toBe('ETIQUETA');
  });

  it('con JSON corrupto, cae a los defaults sin lanzar', () => {
    expect(() => resolverTemaPortalPublico('{no es json', '#111111', false)).not.toThrow();
    expect(resolverTemaPortalPublico('{no es json', '#111111', false).colorAcento).toBe('#111111');
  });

  it('un campo inválido cae a su default sin afectar los demás', () => {
    const tema = resolverTemaPortalPublico(JSON.stringify({ colorAcento: '#c66b78', tamanoFuente: 'ENORME' }), undefined, false);
    expect(tema.colorAcento).toBe('#c66b78');
    expect(tema.tamanoFuente).toBe('MEDIANO');
  });
});

describe('resolverBannerAnuncioPortal', () => {
  it('sin valor guardado, no hay mensajes', () => {
    expect(resolverBannerAnuncioPortal(undefined)).toEqual({ mensajes: [], intervaloSegundos: 5 });
  });

  it('un string plano legado se trata como un único mensaje', () => {
    const banner = resolverBannerAnuncioPortal('Promo de lanzamiento');
    expect(banner.mensajes).toEqual([{ texto: 'Promo de lanzamiento', colorFondo: null, colorTexto: '#ffffff', tamanoFuente: 'NORMAL' }]);
  });
});

describe('resolverPlantillaPortal', () => {
  const CATALOGO = ['CLASICA', 'MODERNA', 'LUJO'] as const;

  it('un valor del catálogo se refleja tal cual', () => {
    expect(resolverPlantillaPortal('MODERNA', CATALOGO, 'CLASICA')).toBe('MODERNA');
  });

  it('un valor fuera del catálogo cae al default', () => {
    expect(resolverPlantillaPortal('INEXISTENTE', CATALOGO, 'CLASICA')).toBe('CLASICA');
  });

  it('sin valor guardado, cae al default', () => {
    expect(resolverPlantillaPortal(undefined, CATALOGO, 'CLASICA')).toBe('CLASICA');
  });
});

describe('crearClavesPortalPublico', () => {
  it('antepone el prefijo del vertical a cada clave, sin chocar entre verticales', () => {
    const tienda = crearClavesPortalPublico('TIENDA');
    const inmobiliaria = crearClavesPortalPublico('INMOBILIARIA');
    expect(tienda.PLANTILLA).toBe('TIENDA_PLANTILLA');
    expect(inmobiliaria.PLANTILLA).toBe('INMOBILIARIA_PLANTILLA');
    expect(tienda.PLANTILLA).not.toBe(inmobiliaria.PLANTILLA);
  });
});
