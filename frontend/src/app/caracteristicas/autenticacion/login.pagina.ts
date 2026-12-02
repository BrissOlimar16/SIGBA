import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { BotonComponent } from '@compartido/interfaz/boton';
import { IconoComponent } from '@nucleo/iconos/icono';
import { PanelComponent } from '@compartido/interfaz/panel';
import { MENSAJES } from '@nucleo/mensajes.es';
import { AuthService } from '@nucleo/auth';
import { ApiError } from '@nucleo/dominio';
import { rutaInicialParaRol } from '@nucleo/seguridad';

/** `/login`. Pública. `AuthService` llama a `POST /api/auth/login`; respeta `returnUrl`. */
@Component({
  selector: 'app-login-pagina',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, BotonComponent, IconoComponent, PanelComponent],
  templateUrl: './login.pagina.html',
})
export class LoginPagina {
  protected readonly MENSAJES = MENSAJES;
  protected readonly mostrarContrasena = signal(false);
  protected readonly cargando = signal(false);
  protected readonly errorCredenciales = signal<string | null>(null);
  protected readonly errorConexion = signal<string | null>(null);
  protected readonly sesionNoDisponible = signal<string | null>(null);

  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly ruta = inject(ActivatedRoute);

  protected readonly form = this.fb.nonNullable.group({
    username: ['', [Validators.required, Validators.minLength(1), Validators.maxLength(80)]],
    password: ['', [Validators.required, Validators.minLength(1), Validators.maxLength(200)]],
  });

  protected async enviar(): Promise<void> {
    this.errorCredenciales.set(null);
    this.errorConexion.set(null);
    this.sesionNoDisponible.set(null);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.cargando.set(true);
    const { username, password } = this.form.getRawValue();
    try {
      await this.auth.login(username, password);
      if (!this.auth.accessToken()) {
        this.sesionNoDisponible.set(MENSAJES.autenticacion.sesionNoDisponible);
        return;
      }
      const destino = this.ruta.snapshot.queryParamMap.get('returnUrl');
      if (destino?.startsWith('/') && !destino.startsWith('//')) {
        await this.router.navigateByUrl(destino);
      } else {
        await this.router.navigate([rutaInicialParaRol(this.auth.rol())]);
      }
    } catch (e) {
      this.clasificarError(e);
    } finally {
      this.cargando.set(false);
    }
  }

  protected alternarContrasena(): void {
    this.mostrarContrasena.update((v) => !v);
  }

  private clasificarError(e: unknown): void {
    const status = (e instanceof ApiError ? e.status : (e as { status?: number }).status) ?? -1;
    if (status === 401 || status === 403) {
      this.errorCredenciales.set(MENSAJES.autenticacion.credencialesInvalidas);
      return;
    }
    if (status === 0 || status === 503 || status === -1) {
      // `AuthService` `Sesión no disponible` vs red `HttpErrorResponse status 0`.
      const msg = (e instanceof Error ? e.message : '') || '';
      if (msg.includes('Sesión no disponible') || msg.includes('Auth no activado')) {
        this.sesionNoDisponible.set(MENSAJES.autenticacion.sesionNoDisponible);
        return;
      }
      this.errorConexion.set(MENSAJES.autenticacion.errorConexion);
      return;
    }
    this.errorConexion.set(MENSAJES.autenticacion.errorConexion);
  }
}
