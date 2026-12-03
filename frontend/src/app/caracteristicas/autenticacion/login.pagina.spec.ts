import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { LoginPagina } from './login.pagina';
import { MENSAJES } from '@nucleo/mensajes.es';
import {
  AUTH_REPOSITORY,
  AuthRepository,
  MockAuthRepository,
  provideAuth,
  TokenStorage,
} from '@nucleo/auth';
import { TokenPar } from '@nucleo/dominio';
import { provideMockData } from '@nucleo/datos';

const TOKENS: TokenPar = { access_token: 'a.b.c', refresh_token: 'r', token_type: 'bearer' };

function setup(auth?: Partial<AuthRepository>, returnUrl?: string) {
  const providers = [
    provideRouter([]),
    ...provideMockData(),
    ...provideAuth(),
    {
      provide: ActivatedRoute,
      useValue: { snapshot: { queryParamMap: convertToParamMap(returnUrl ? { returnUrl } : {}) } },
    },
  ];
  if (auth)
    providers.push({
      provide: AUTH_REPOSITORY,
      useValue: {
        login: async () => TOKENS,
        refresh: async () => TOKENS,
        logout: async () => ({ mensaje: 'x' }),
        ...auth,
      },
    });
  TestBed.configureTestingModule({ imports: [LoginPagina], providers });
  const fixture = TestBed.createComponent(LoginPagina);
  fixture.detectChanges();
  return fixture;
}

describe('LoginPagina', () => {
  it('renderiza textos centralizados + reactive form', () => {
    const f = setup();
    const el = f.nativeElement as HTMLElement;
    expect(el.textContent).toContain(MENSAJES.autenticacion.titulo);
    expect(el.textContent).toContain(MENSAJES.universidad);
    expect(el.querySelector('form')).toBeTruthy();
    expect(el.querySelector('input[formControlName="username"]')).toBeTruthy();
    expect(el.querySelector('input[formControlName="password"]')).toBeTruthy();
  });

  it('form invalid no llama AuthService', async () => {
    const spy = vi.fn();
    const f = setup({ login: spy });
    await (f.componentInstance as unknown as { enviar: () => Promise<void> }).enviar();
    expect(spy).not.toHaveBeenCalled();
  });

  it('success usa AuthService/TokenStorage + navega admin/inicio', async () => {
    const f = setup();
    const router = TestBed.inject(Router);
    const nav = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const c = f.componentInstance as unknown as {
      form: { setValue: (v: { username: string; password: string }) => void };
      enviar: () => Promise<void>;
    };
    c.form.setValue({ username: 'admin', password: 'secret' });
    await c.enviar();
    expect(TestBed.inject(TokenStorage).tokens()?.access_token).toBeTruthy();
    expect(nav).toHaveBeenCalledWith(['/admin/inicio']);
  });

  it('respeta el returnUrl interno de authGuard', async () => {
    const f = setup(undefined, '/admin/alumnos');
    const router = TestBed.inject(Router);
    const nav = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    const c = f.componentInstance as unknown as {
      form: { setValue: (v: { username: string; password: string }) => void };
      enviar: () => Promise<void>;
    };
    c.form.setValue({ username: 'admin', password: 'secret' });
    await c.enviar();
    expect(nav).toHaveBeenCalledWith('/admin/alumnos');
  });

  it('ignora un returnUrl externo y usa el destino por rol', async () => {
    const f = setup(undefined, 'https://ejemplo.com');
    const router = TestBed.inject(Router);
    const nav = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const porUrl = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    const c = f.componentInstance as unknown as {
      form: { setValue: (v: { username: string; password: string }) => void };
      enviar: () => Promise<void>;
    };
    c.form.setValue({ username: 'admin', password: 'secret' });
    await c.enviar();
    expect(porUrl).not.toHaveBeenCalled();
    expect(nav).toHaveBeenCalledWith(['/admin/inicio']);
  });

  it('un usuario cafetería navega a /terminal', async () => {
    const repo = new MockAuthRepository();
    const f = setup({
      login: async () => repo.login({ username: 'cafeteria', password: 'x' }),
    });
    const router = TestBed.inject(Router);
    const nav = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const c = f.componentInstance as unknown as {
      form: { setValue: (v: { username: string; password: string }) => void };
      enviar: () => Promise<void>;
    };
    c.form.setValue({ username: 'cafeteria', password: 'x' });
    await c.enviar();

    expect(nav).toHaveBeenCalledWith(['/terminal']);
  });

  it('MockAuthRepository sin backend', async () => {
    const r = new MockAuthRepository();
    const t = await r.login({ username: 'u', password: 'p' });
    expect(t.token_type).toBe('bearer');
    expect(t.access_token).toBeTruthy();
    expect(t.refresh_token).toBeTruthy();
    await expect(r.login({ username: '', password: 'p' })).rejects.toMatchObject({ status: 401 });
  });

  it('credenciales invalidas 401', async () => {
    const f = setup({
      login: async () => {
        throw Object.assign(new Error('x'), { status: 401 });
      },
    });
    const c = f.componentInstance as unknown as {
      form: { setValue: (v: { username: string; password: string }) => void };
      enviar: () => Promise<void>;
      errorCredenciales: () => string | null;
    };
    c.form.setValue({ username: 'u', password: 'p' });
    await c.enviar();
    expect(c.errorCredenciales()).toBe(MENSAJES.autenticacion.credencialesInvalidas);
  });

  it('error conexion status 0', async () => {
    const f = setup({
      login: async () => {
        throw Object.assign(new Error('x'), { status: 0 });
      },
    });
    const c = f.componentInstance as unknown as {
      form: { setValue: (v: { username: string; password: string }) => void };
      enviar: () => Promise<void>;
      errorConexion: () => string | null;
    };
    c.form.setValue({ username: 'u', password: 'p' });
    await c.enviar();
    expect(c.errorConexion()).toBe(MENSAJES.autenticacion.errorConexion);
  });
});
