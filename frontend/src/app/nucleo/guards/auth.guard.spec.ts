import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  GuardResult,
  Router,
  RouterStateSnapshot,
  UrlTree,
  provideRouter,
} from '@angular/router';
import { Rol } from '@nucleo/dominio';
import { AuthService, TokenStorage, crearTokensMock } from '@nucleo/auth';
import { authGuard } from './auth.guard';

const RUTA = {} as ActivatedRouteSnapshot;
const ESTADO = { url: '/admin/inicio' } as RouterStateSnapshot;

function iniciarSesion(rol: Rol): void {
  TestBed.inject(TokenStorage).set(crearTokensMock(rol));
}

function ejecutar(): GuardResult {
  return TestBed.runInInjectionContext(() => authGuard(RUTA, ESTADO)) as GuardResult;
}

describe('authGuard', () => {
  beforeEach(() => sessionStorage.clear());

  it('con enabled=false no bloquea aunque no haya sesión', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    expect(ejecutar()).toBe(true);
  });

  it('con enabled=true y sin sesión redirige a /login con returnUrl', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    TestBed.inject(TokenStorage).set(null);
    TestBed.inject(AuthService).enabled.set(true);

    const resultado = ejecutar();
    expect(resultado).toBeInstanceOf(UrlTree);
    expect(TestBed.inject(Router).serializeUrl(resultado as UrlTree)).toBe(
      '/login?returnUrl=%2Fadmin%2Finicio',
    );
  });

  it('con enabled=true y sesión válida permite el paso', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    TestBed.inject(AuthService).enabled.set(true);
    iniciarSesion('admin');

    expect(ejecutar()).toBe(true);
  });
});
