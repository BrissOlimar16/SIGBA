import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map } from 'rxjs';
import { MENSAJES } from '@nucleo/mensajes.es';
import { navegacionVisible } from '@nucleo/datos';
import { AuthService } from '@nucleo/auth';
import { BarraLateralComponent } from './barra-lateral';
import { BarraSuperiorComponent } from './barra-superior';
import { PieComponent } from './pie';
import { IconoComponent } from '@nucleo/iconos/icono';

const FECHA_LARGA = new Intl.DateTimeFormat('es-MX', { dateStyle: 'full' });
const FECHA_CORTA = new Intl.DateTimeFormat('es-MX', { dateStyle: 'short' });

@Component({
  selector: 'app-cascaron-admin',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterOutlet,
    BarraLateralComponent,
    BarraSuperiorComponent,
    PieComponent,
    IconoComponent,
  ],
  template: `<div class="flex min-h-screen flex-col bg-fondo text-texto">
    <app-barra-lateral
      [abierta]="menuAbierto()"
      (cerrar)="menuAbierto.set(false)"
      (cerrarSesion)="alCerrarSesion()"
    />
    @if (menuAbierto()) {
      <button
        type="button"
        class="fixed inset-0 z-30 bg-black/30 lg:hidden"
        aria-label="Cerrar menú"
        (click)="menuAbierto.set(false)"
      ></button>
    }
    <div class="flex min-w-0 flex-1 flex-col lg:pl-72">
      <app-barra-superior (abrirMenu)="menuAbierto.set(true)" />
      <main class="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-5 lg:px-8 lg:py-7">
        <div class="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div class="min-w-0">
            <div class="mb-2 flex items-center gap-2 text-xs font-semibold text-primario">
              <span class="size-1.5 rounded-full bg-acento"></span>{{ MENSAJES.nombreCompleto }}
            </div>
            <h1 class="text-2xl font-bold tracking-tight text-texto sm:text-[26px]">
              {{ titulo() }}
            </h1>
            <p class="mt-1.5 text-sm text-texto-suave">
              {{ fechaLarga() }}
            </p>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <span
              class="flex h-10 items-center gap-2 rounded-control border border-borde bg-superficie px-3 text-sm font-medium text-texto-suave"
            >
              <app-icono nombre="calendario" [tamano]="16" />{{ fechaCorta() }}
            </span>
            <span
              class="flex h-10 items-center gap-2 rounded-control border border-borde bg-superficie px-3 text-sm font-medium text-texto-suave"
            >
              {{ periodo() }}
            </span>
          </div>
        </div>
        <router-outlet />
      </main>
      <app-pie />
    </div>
  </div>`,
})
export class CascaronAdmin {
  protected readonly MENSAJES = MENSAJES;
  protected readonly menuAbierto = signal(false);
  protected readonly ahora = new Date();
  protected readonly fechaLarga = computed(() => FECHA_LARGA.format(this.ahora));
  protected readonly fechaCorta = computed(() => FECHA_CORTA.format(this.ahora));
  /** Periodo activo. Sin endpoint, placeholder honesto. */
  protected readonly periodo = signal<string>(MENSAJES.periodoPendiente);
  private readonly auth = inject(AuthService);

  private readonly router = inject(Router);
  private readonly eventos = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );

  protected readonly navegacion = computed(() =>
    navegacionVisible(this.auth.enabled() ? this.auth.rol() : null, this.auth.enabled()),
  );

  protected readonly titulo = computed(() => this.obtenerTitulo(this.eventos()));

  protected async alCerrarSesion(): Promise<void> {
    this.menuAbierto.set(false);
    await this.auth.logout();
    await this.router.navigate(['/login']);
  }

  private obtenerTitulo(url: string): string {
    if (url.startsWith('/admin/alumnos/nuevo')) return 'Registrar alumno';
    if (/\/admin\/alumnos\/\d+/.test(url)) return MENSAJES.alumnos.detalle;
    const ruta = this.navegacion().find((e) => url.startsWith(e.ruta));
    return ruta?.etiqueta ?? MENSAJES.layout.tituloPendiente;
  }
}
