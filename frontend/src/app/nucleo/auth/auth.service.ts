import { computed, inject, Injectable, signal } from '@angular/core';
import { Rol, UsuarioOut } from '@nucleo/dominio';
import { AUTH_ENABLED, AUTH_REPOSITORY } from './auth.repository';
import { decodeJwt, isExpired } from './jwt';
import { TokenStorage } from './token-storage';

/**
 * Autenticación contra `POST /api/auth/*` cuando `provideAuth({ http: true })`.
 * Por defecto usa el repositorio mock y queda deshabilitada para tests.
 * No hay `/api/auth/me`; `rol` se lee del JWT `rol`, `sub` = id usuario.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly repo = inject(AUTH_REPOSITORY, { optional: true });
  private readonly storage = inject(TokenStorage);

  readonly enabled = signal(inject(AUTH_ENABLED, { optional: true }) ?? false);

  readonly tokens = this.storage.tokens;
  readonly accessToken = computed(() => this.storage.tokens()?.access_token ?? null);

  readonly payload = computed(() => {
    const t = this.storage.tokens()?.access_token;
    return t ? decodeJwt(t) : null;
  });

  readonly rol = computed<Rol | null>(() => this.payload()?.rol ?? null);
  readonly usuarioId = computed<number | null>(() => {
    const sub = this.payload()?.sub;
    return sub !== undefined && sub !== '' ? Number(sub) : null;
  });

  /** Sin llamada `/me`, `usuario` se completa luego. Hoy placeholder honesto. */
  readonly usuario = computed<UsuarioOut | null>(() => null);

  readonly autenticado = computed(() => !!this.accessToken() && !isExpired(this.payload()));

  readonly esSuperadmin = computed(() => this.rol() === 'superadmin');
  readonly puedeAdministrar = computed(() => this.rol() === 'superadmin' || this.rol() === 'admin');

  async login(username: string, password: string): Promise<void> {
    if (!this.repo) throw new Error('Sesión no disponible');
    const tokens = await this.repo.login({ username, password });
    this.storage.set(tokens);
  }

  async refresh(): Promise<boolean> {
    const refresh = this.storage.tokens()?.refresh_token;
    if (!this.enabled() || !this.repo || !refresh) return false;
    try {
      const tokens = await this.repo.refresh({ refresh_token: refresh });
      this.storage.set(tokens); // rotación single-use
      return true;
    } catch {
      this.storage.clear();
      return false;
    }
  }

  async logout(): Promise<void> {
    const refresh = this.storage.tokens()?.refresh_token;
    try {
      if (this.enabled() && this.repo && refresh)
        await this.repo.logout({ refresh_token: refresh });
    } finally {
      this.storage.clear();
    }
  }

  limpiarSesion(): void {
    this.storage.clear();
  }
}
