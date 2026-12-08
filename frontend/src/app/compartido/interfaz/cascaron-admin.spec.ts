import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { CascaronAdmin } from './cascaron-admin';
import { AuthService, TokenStorage, crearTokensMock, provideAuth } from '@nucleo/auth';
import { provideMockData, NAVEGACION } from '@nucleo/datos';
import { MENSAJES } from '@nucleo/mensajes.es';

describe('CascaronAdmin', () => {
  it('renderiza shell, submenús, h1, fecha y router-outlet', async () => {
    await TestBed.configureTestingModule({
      imports: [CascaronAdmin],
      providers: [provideRouter([]), ...provideMockData(), ...provideAuth()],
    }).compileComponents();
    const f = TestBed.createComponent(CascaronAdmin);
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    expect(el.querySelector('app-barra-lateral')).toBeTruthy();
    expect(el.querySelector('app-barra-superior')).toBeTruthy();
    expect(el.querySelector('router-outlet')).toBeTruthy();
    expect(el.querySelector('h1')?.textContent).toBeTruthy();
    const labels = [...el.querySelectorAll('nav a span.flex-1')].map((n) => n.textContent?.trim());
    expect(labels.length).toBe(NAVEGACION.length);
    expect(labels).toContain(MENSAJES.navegacion[1]);
    expect(el.textContent).toContain(MENSAJES.nombreCompleto);
  });

  it('cerrar sesión usa AuthService.logout y navega /login sin bloquear por authGuard', async () => {
    await TestBed.configureTestingModule({
      imports: [CascaronAdmin],
      providers: [provideRouter([]), ...provideMockData(), ...provideAuth()],
    }).compileComponents();
    const f = TestBed.createComponent(CascaronAdmin);
    f.detectChanges();
    const auth = TestBed.inject(AuthService);
    const router = TestBed.inject(Router);
    const logout = vi.spyOn(auth, 'logout').mockResolvedValue();
    const nav = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const el = f.nativeElement as HTMLElement;
    const btn = [...el.querySelectorAll('button')].find(
      (b) => b.getAttribute('aria-label') === MENSAJES.cerrarSesion,
    );
    expect(btn).toBeTruthy();
    btn?.click();
    await f.whenStable();
    expect(logout).toHaveBeenCalled();
    expect(nav).toHaveBeenCalledWith(['/login']);
    expect(btn?.getAttribute('aria-label')).toBe(MENSAJES.cerrarSesion);
  });

  it('con rol cafeteria en modo autenticado oculta el menú de /admin', async () => {
    await TestBed.configureTestingModule({
      imports: [CascaronAdmin],
      providers: [provideRouter([]), ...provideMockData(), ...provideAuth()],
    }).compileComponents();
    TestBed.inject(AuthService).enabled.set(true);
    TestBed.inject(TokenStorage).set(crearTokensMock('cafeteria'));

    const f = TestBed.createComponent(CascaronAdmin);
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    expect(el.querySelectorAll('nav a span.flex-1')).toHaveLength(0);
    expect(el.querySelector('a[href="/terminal"]')).toBeTruthy();
  });
});
