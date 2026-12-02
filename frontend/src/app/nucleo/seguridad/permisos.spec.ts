import { Rol } from '@nucleo/dominio';
import { NAVEGACION, navegacionVisible } from '@nucleo/datos';
import { MENSAJES } from '@nucleo/mensajes.es';
import {
  RUTAS_POR_ROL,
  RUTAS_PUBLICAS,
  puedeAcceder,
  rolesDeRuta,
  rutaInicialParaRol,
  rutasPermitidas,
} from './permisos';

describe('permisos', () => {
  it('cafetería solo opera la terminal y empieza en ella', () => {
    expect(rutasPermitidas('cafeteria')).toEqual(['/terminal']);
    expect(rutaInicialParaRol('cafeteria')).toBe('/terminal');
    expect(puedeAcceder('cafeteria', '/terminal')).toBe(true);
    expect(puedeAcceder('cafeteria', '/admin/inicio')).toBe(false);
    expect(puedeAcceder('cafeteria', '/admin/alumnos/123')).toBe(false);
  });

  it('superadmin ve todo y admin excluye usuarios, configuración y bitácora', () => {
    expect(rutasPermitidas('superadmin')).toHaveLength(NAVEGACION.length);
    for (const ruta of ['/admin/usuarios', '/admin/configuracion', '/admin/bitacora']) {
      expect(puedeAcceder('admin', ruta)).toBe(false);
      expect(puedeAcceder('superadmin', ruta)).toBe(true);
    }
  });

  it('toda ruta del menú tiene al menos un rol asignado', () => {
    for (const enlace of NAVEGACION) {
      expect(rolesDeRuta(enlace.ruta).length).toBeGreaterThan(0);
    }
  });

  it('normaliza query, hash y compara por segmentos', () => {
    expect(puedeAcceder('admin', '/admin/alumnos/nuevo?x=1#hash')).toBe(true);
    expect(puedeAcceder('admin', '/admin/alumnos2')).toBe(false);
    expect(puedeAcceder('admin', '/admin/administracion')).toBe(false);
  });

  it('un rol nulo o desconocido no obtiene rutas protegidas', () => {
    expect(rutasPermitidas(null)).toEqual([]);
    expect(rutasPermitidas('invitado' as Rol)).toEqual([]);
    expect(puedeAcceder(null, '/admin/inicio')).toBe(false);
    expect(rutaInicialParaRol(null)).toBe('/login');
    expect(rutaInicialParaRol('invitado' as Rol)).toBe('/login');
  });

  it('la ruta inicial de cada rol es permitida para ese rol', () => {
    for (const rol of Object.keys(RUTAS_POR_ROL) as Rol[]) {
      const destino = rutaInicialParaRol(rol);
      const esPublica = RUTAS_PUBLICAS.some((publica) => publica === destino);
      expect(esPublica || puedeAcceder(rol, destino)).toBe(true);
    }
    expect(rutaInicialParaRol('admin')).toBe('/admin/inicio');
    expect(puedeAcceder('admin', rutaInicialParaRol('admin'))).toBe(true);
  });

  it('navegacionVisible conserva la maqueta y filtra en modo autenticado', () => {
    expect(navegacionVisible(null, false)).toHaveLength(NAVEGACION.length);
    expect(navegacionVisible('cafeteria', true)).toEqual([]);
    const admin = navegacionVisible('admin', true).map((enlace) => enlace.etiqueta);
    expect(admin).toContain(MENSAJES.navegacion[1]);
    expect(admin).toContain(MENSAJES.navegacion[2]);
    expect(admin).not.toContain(MENSAJES.navegacion[11]);
    expect(admin).not.toContain(MENSAJES.navegacion[12]);
    expect(admin).not.toContain(MENSAJES.navegacion[13]);
    expect(navegacionVisible(null, true)).toEqual([]);
  });
});
