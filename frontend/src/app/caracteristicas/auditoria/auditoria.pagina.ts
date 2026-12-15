import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { EstadoCargaComponent } from '@compartido/interfaz/estado-carga';
import { EstadoErrorComponent } from '@compartido/interfaz/estado-error';
import { PanelComponent } from '@compartido/interfaz/panel';
import { ApiError, Auditoria } from '@nucleo/dominio';
import { AUDITORIA_REPOSITORY } from '@nucleo/repositorios';

@Component({
  selector: 'app-auditoria-pagina',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, EstadoCargaComponent, EstadoErrorComponent, PanelComponent],
  template: `
    <div class="space-y-5">
      <div>
        <h2 class="text-lg font-bold text-texto">Bitácora de auditoría</h2>
        <p class="mt-1 text-sm text-texto-suave">
          Registro de altas, ediciones, bajas y atenciones realizadas en el sistema.
        </p>
      </div>

      <div class="rounded-tarjeta border border-borde bg-superficie p-4 shadow-card">
        <label class="flex max-w-md flex-col gap-1 text-sm font-semibold text-texto">
          Buscar
          <input
            class="h-10 rounded-control border border-borde-control bg-superficie px-3 font-normal"
            type="search"
            placeholder="Acción, entidad o usuario..."
            [value]="texto()"
            (input)="cambiarTexto($event)"
          />
        </label>
      </div>

      @if (cargando()) {
        <app-estado-carga />
      } @else if (error()) {
        <app-estado-error [mensaje]="error()!" (reintentar)="cargar()" />
      } @else {
        <app-panel titulo="Eventos recientes">
          <div class="overflow-x-auto">
            <table class="w-full min-w-[900px] text-left">
              <thead class="bg-fondo text-[11px] uppercase tracking-wider text-texto-suave">
                <tr>
                  <th class="px-5 py-3 font-bold">Fecha</th>
                  <th class="px-5 py-3 font-bold">Usuario</th>
                  <th class="px-5 py-3 font-bold">Acción</th>
                  <th class="px-5 py-3 font-bold">Entidad</th>
                  <th class="px-5 py-3 font-bold">Detalle</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-borde">
                @for (evento of eventosFiltrados(); track evento.id) {
                  <tr>
                    <td class="whitespace-nowrap px-5 py-4 text-sm text-texto-suave">
                      {{ fecha(evento.creado_en) }}
                    </td>
                    <td class="px-5 py-4 text-sm text-texto-suave">
                      {{ evento.usuario_id ?? 'Sistema' }}
                    </td>
                    <td class="px-5 py-4 text-sm font-semibold text-texto">{{ evento.accion }}</td>
                    <td class="px-5 py-4 text-sm text-texto-suave">
                      {{ evento.entidad }} {{ evento.entidad_id ?? '' }}
                    </td>
                    <td class="max-w-md px-5 py-4 text-xs text-texto-suave">
                      <code class="break-all">{{ detalle(evento) }}</code>
                    </td>
                  </tr>
                } @empty {
                  <tr>
                    <td class="px-5 py-10 text-center text-sm text-texto-suave" colspan="5">
                      No hay eventos para la búsqueda actual.
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </app-panel>
      }
    </div>
  `,
})
export class AuditoriaPagina {
  private readonly auditoriaRepo = inject(AUDITORIA_REPOSITORY);

  protected readonly cargando = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly eventos = signal<Auditoria[]>([]);
  protected readonly texto = signal('');

  protected readonly eventosFiltrados = computed(() => {
    const texto = this.texto().trim().toLowerCase();
    if (!texto) return this.eventos();
    return this.eventos().filter((evento) =>
      [evento.accion, evento.entidad, String(evento.usuario_id ?? '')]
        .join(' ')
        .toLowerCase()
        .includes(texto),
    );
  });

  constructor() {
    void this.cargar();
  }

  async cargar(): Promise<void> {
    this.cargando.set(true);
    this.error.set(null);
    try {
      this.eventos.set(await this.auditoriaRepo.listar({ limite: 500 }));
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.detail : 'No se pudo cargar la bitácora.');
    } finally {
      this.cargando.set(false);
    }
  }

  protected cambiarTexto(evento: Event): void {
    this.texto.set((evento.target as HTMLInputElement).value);
  }

  protected fecha(valor: string): string {
    return new Date(valor).toLocaleString('es-MX', {
      dateStyle: 'medium',
      timeStyle: 'medium',
    });
  }

  protected detalle(evento: Auditoria): string {
    return JSON.stringify(evento.detalle);
  }
}
