import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  GuardResult,
  Router,
  UrlTree,
  provideRouter,
} from '@angular/router';
import { Rol } from '@nucleo/dominio';
import { AuthService, TokenStorage, crearTokensMock } from '@nucleo/auth';
import { rolGuard } from './rol.guard';

function ruta(roles: Rol[] | null, ...segmentos: string[]): ActivatedRouteSnapshot {
  return {
    data: roles ? { roles } : {},
    pathFromRoot: segmentos.map((path) => ({ url: [{ path }] })),
  } as unknown as ActivatedRouteSnapshot;
}

function iniciarSesion(rol: Rol | null): void {
  TestBed.inject(TokenStorage).set(rol ? crearTokensMock(rol) : null);
}

function destino(resultado: GuardResult): string {
  if (resultado === true) return 'ok';
  if (resultado instanceof UrlTree) return TestBed.inject(Router).serializeUrl(resultado);
  return 'redirección diferida';
}

function ejecutar(snapshot: ActivatedRouteSnapshot): GuardResult {
  return TestBed.runInInjectionContext(() => rolGuard(snapshot, {} as never)) as GuardResult;
}

describe('rolGuard', () => {
  it('con enabled=false no bloquea', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const snapshot = ruta(['superadmin'], 'admin', 'inicio');
    expect(ejecutar(snapshot)).toBe(true);
  });

  it.each<Rol>(['superadmin', 'admin', 'cafeteria'])(
    'con enabled=true respeta los data.roles para %s',
    (rol) => {
      TestBed.configureTestingModule({ providers: [provideRouter([])] });
      TestBed.inject(AuthService).enabled.set(true);
      iniciarSesion(rol);
      const permitidos = rol === 'cafeteria' ? [] : (['superadmin', 'admin'] as Rol[]);
      const snapshot = ruta(permitidos, 'admin', 'inicio');

      const resultado = ejecutar(snapshot);

      expect(destino(resultado)).toBe(rol === 'cafeteria' ? '/terminal' : 'ok');
    },
  );

  it('un rol sin permiso vuelve a su ruta inicial sin bucle', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    TestBed.inject(AuthService).enabled.set(true);
    iniciarSesion('admin');
    const snapshot = ruta(['superadmin'], 'admin', 'usuarios');

    const resultado = ejecutar(snapshot);

    expect(destino(resultado)).toBe('/admin/inicio');
  });

  it('sin roles declarados o sin rol falla cerrado', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    TestBed.inject(AuthService).enabled.set(true);
    iniciarSesion(null);

    const sinRoles = ruta(null, 'admin', 'inicio');
    expect(destino(ejecutar(sinRoles))).toBe('/login');
  });
});
