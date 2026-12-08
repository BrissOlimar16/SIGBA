import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService, TokenStorage, crearTokensMock } from '@nucleo/auth';
import { redirigirSegunRol } from './redireccion.guard';

describe('redirigirSegunRol', () => {
  it('en la maqueta mantiene /admin/inicio', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    expect(TestBed.runInInjectionContext(() => redirigirSegunRol())).toBe('/admin/inicio');
  });

  it.each([
    ['superadmin', '/admin/inicio'],
    ['admin', '/admin/inicio'],
    ['cafeteria', '/terminal'],
    [null, '/login'],
  ] as const)('con enabled=true redirige %s a %s', (rol, esperado) => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    TestBed.inject(AuthService).enabled.set(true);
    TestBed.inject(TokenStorage).set(rol ? crearTokensMock(rol) : null);

    expect(TestBed.runInInjectionContext(() => redirigirSegunRol())).toBe(esperado);
  });
});
