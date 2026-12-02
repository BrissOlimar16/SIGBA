import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { BotonComponent } from '@compartido/interfaz/boton';
import { DistintivoEstadoComponent, TipoDistintivo } from '@compartido/interfaz/distintivo-estado';
import { PanelComponent } from '@compartido/interfaz/panel';
import { EstadoCargaComponent } from '@compartido/interfaz/estado-carga';
import { EstadoErrorComponent } from '@compartido/interfaz/estado-error';
import { MENSAJES } from '@nucleo/mensajes.es';
import { AuthService } from '@nucleo/auth';
import { EstatusPermiso, PermisoOut } from '@nucleo/dominio';
import { PERMISOS_REPOSITORY } from '@nucleo/repositorios';
import { ApiError } from '@nucleo/dominio';

/**
 * Justificaciones. `GET /api/permisos` y `POST /api/permisos/{id}/autorizar`
 * (solo superadmin, como exige el backend). `OnPush`.
 */
@Component({
  selector: 'app-justificaciones-pagina',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    BotonComponent,
    DistintivoEstadoComponent,
    PanelComponent,
    EstadoCargaComponent,
    EstadoErrorComponent,
  ],
  template: `<app-panel
    titulo="Justificaciones"
    descripcion="Registra permisos y revisa faltas que pueden justificarse."
  >
    <div class="space-y-4 p-4">
      @if (cargando()) {
        <app-estado-carga />
      } @else if (error()) {
        <app-estado-error [mensaje]="error()!" (reintentar)="cargar()" />
      } @else {
        <table class="w-full text-left text-sm">
          <thead class="text-[11px] uppercase text-texto-suave">
            <tr>
              <th scope="col">Falta</th>
              <th scope="col">Motivo</th>
              <th scope="col">Estatus</th>
              <th scope="col">Acción</th>
            </tr>
          </thead>
          <tbody>
            @for (p of permisos(); track p.id) {
              <tr>
                <td>{{ p.falta_id }}</td>
                <td>{{ p.motivo ?? '—' }}</td>
                <td>
                  <app-distintivo-estado [tipo]="tipo(p.estatus)">{{
                    p.estatus
                  }}</app-distintivo-estado>
                </td>
                <td>
                  @if (p.estatus === 'pendiente' && auth.esSuperadmin()) {
                    <app-boton variante="secundario" (activar)="autorizar(p.id)"
                      >Autorizar</app-boton
                    >
                  }
                </td>
              </tr>
            } @empty {
              <tr>
                <td colspan="4" class="p-6 text-center text-texto-suave">
                  No hay justificaciones.
                </td>
              </tr>
            }
          </tbody>
        </table>
      }
    </div>
  </app-panel>`,
})
export class JustificacionesPagina {
  protected readonly MENSAJES = MENSAJES;
  protected readonly auth = inject(AuthService);
  private readonly repo = inject(PERMISOS_REPOSITORY);
  protected readonly cargando = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly permisos = signal<PermisoOut[]>([]);

  constructor() {
    void this.cargar();
  }

  async cargar(): Promise<void> {
    this.cargando.set(true);
    this.error.set(null);
    try {
      this.permisos.set(await this.repo.listar());
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.detail : 'Error');
    } finally {
      this.cargando.set(false);
    }
  }
  async autorizar(id: number): Promise<void> {
    try {
      const p = await this.repo.autorizar(id);
      this.permisos.update((l) => l.map((x) => (x.id === id ? p : x)));
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.detail : 'Error');
    }
  }
  protected tipo(e: EstatusPermiso): TipoDistintivo {
    return e;
  }
}
