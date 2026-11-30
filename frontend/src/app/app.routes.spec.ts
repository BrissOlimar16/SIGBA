import { NAVEGACION } from '@nucleo/datos';
import { Rol } from '@nucleo/dominio';
import { routes } from './app.routes';

const admin = routes.find((ruta) => ruta.path === 'admin');
const hijos = admin?.children ?? [];

describe('app.routes', () => {
  it.each(NAVEGACION.map((enlace) => enlace.ruta))('%s existe en el router', (ruta) => {
    const path = ruta.replace('/admin/', '');
    expect(hijos.some((hijo) => hijo.path === path)).toBe(true);
  });

  it('todas las rutas de /admin declaran roles y no hay enlaces muertos', () => {
    for (const hijo of hijos) {
      const roles = hijo.data?.['roles'] as Rol[] | undefined;
      expect(Array.isArray(roles) && roles.length > 0).toBe(true);
    }
    expect(admin?.canActivate).toBeTruthy();
    expect(admin?.canActivateChild).toBeTruthy();
  });

  it('/login y /terminal siguen siendo públicas', () => {
    for (const path of ['login', 'terminal']) {
      const ruta = routes.find((item) => item.path === path);
      expect(ruta).toBeTruthy();
      expect(ruta?.canActivate).toBeUndefined();
    }
  });
});
