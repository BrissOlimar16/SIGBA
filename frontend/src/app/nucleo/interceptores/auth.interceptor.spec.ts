import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import {
  AUTH_ENABLED,
  AuthService,
  TokenStorage,
  crearTokensMock,
  provideAuth,
} from '@nucleo/auth';
import { authInterceptor } from './auth.interceptor';

const esperar = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe('authInterceptor', () => {
  let http: HttpTestingController;
  let cliente: HttpClient;
  let auth: AuthService;
  let storage: TokenStorage;
  let router: Router;

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
        ...provideAuth(),
        { provide: AUTH_ENABLED, useValue: true },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    cliente = TestBed.inject(HttpClient);
    auth = TestBed.inject(AuthService);
    storage = TestBed.inject(TokenStorage);
    router = TestBed.inject(Router);
    storage.set(crearTokensMock('admin'));
  });

  afterEach(() => http.verify());

  it('añade Authorization: Bearer a las peticiones de API', async () => {
    const promesa = firstValueFrom(cliente.get<unknown[]>('/api/estudiantes'));
    const peticion = http.expectOne('/api/estudiantes');
    expect(peticion.request.headers.get('Authorization')).toBe(`Bearer ${auth.accessToken()}`);
    peticion.flush([]);
    expect(await promesa).toEqual([]);
  });

  it('no añade el token a /api/auth/login', async () => {
    const promesa = firstValueFrom(cliente.post('/api/auth/login', {}));
    const peticion = http.expectOne('/api/auth/login');
    expect(peticion.request.headers.has('Authorization')).toBe(false);
    peticion.flush({});
    await promesa;
  });

  it('refresca una sola vez y reintenta una vez tras 401', async () => {
    const refresh = vi.spyOn(auth, 'refresh').mockResolvedValue(true);
    const primera = firstValueFrom(cliente.get('/api/estudiantes'));
    const segunda = firstValueFrom(cliente.get('/api/permisos'));

    http
      .match((r) => r.url === '/api/estudiantes' || r.url === '/api/permisos')
      .forEach((r) => r.flush('sin autorización', { status: 401, statusText: 'Unauthorized' }));
    await esperar();
    expect(refresh).toHaveBeenCalledTimes(1);

    const reintentos = http.match((r) => r.url === '/api/estudiantes' || r.url === '/api/permisos');
    expect(reintentos).toHaveLength(2);
    reintentos.forEach((r) => {
      expect(r.request.headers.get('Authorization')).toBe(`Bearer ${auth.accessToken()}`);
      r.flush([]);
    });
    await Promise.all([primera, segunda]);
  });

  it('limpia la sesión y redirige al login si el refresh falla', async () => {
    const refresh = vi.spyOn(auth, 'refresh').mockResolvedValue(false);
    const navegar = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const promesa = firstValueFrom(cliente.get('/api/estudiantes')).catch((e) => e);

    http.expectOne('/api/estudiantes').flush('sin autorización', {
      status: 401,
      statusText: 'Unauthorized',
    });
    await esperar();
    await promesa;
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(storage.tokens()).toBeNull();
    expect(navegar).toHaveBeenCalledWith(['/login'], { queryParams: { returnUrl: '/' } });
  });

  it('no refresca en errores distintos de 401', async () => {
    const refresh = vi.spyOn(auth, 'refresh');
    const promesa = firstValueFrom(cliente.get('/api/estudiantes')).catch((e) => e);
    http.expectOne('/api/estudiantes').flush('prohibido', { status: 403, statusText: 'Forbidden' });
    await esperar();
    await promesa;
    expect(refresh).not.toHaveBeenCalled();
  });
});
