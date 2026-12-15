import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { BotonComponent } from '@compartido/interfaz/boton';
import { EstadoCargaComponent } from '@compartido/interfaz/estado-carga';
import { PanelComponent } from '@compartido/interfaz/panel';
import { ApiError, DiaInhabil, Periodo } from '@nucleo/dominio';
import { DIAS_INHABILES_REPOSITORY, PERIODOS_REPOSITORY } from '@nucleo/repositorios';

interface FormularioDia {
  fecha_inicio: string;
  fecha_fin: string;
  motivo: string;
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-calendario-pagina',
  imports: [FormsModule, BotonComponent, EstadoCargaComponent, PanelComponent],
  template: `
    <div class="space-y-5">
      <div>
        <h2 class="text-lg font-bold text-texto">Calendario de servicios</h2>
        <p class="mt-1 text-sm text-texto-suave">
          Registra días inhábiles y suspensiones para excluirlos de las faltas.
        </p>
      </div>

      <div class="rounded-tarjeta border border-borde bg-superficie p-4 shadow-card">
        <label class="flex max-w-sm flex-col gap-1 text-sm font-semibold text-texto">
          Periodo
          <select
            class="h-10 rounded-control border border-borde-control bg-superficie px-3 font-normal"
            [value]="periodoId() ?? ''"
            (change)="cambiarPeriodo($event)"
          >
            @for (periodo of periodos(); track periodo.id) {
              <option [value]="periodo.id">{{ periodo.nombre }}</option>
            }
          </select>
        </label>
      </div>

      @if (aviso()) {
        <p class="rounded-lg bg-exito-tinte p-3 text-sm text-exito-texto" role="status">
          {{ aviso() }}
        </p>
      }
      @if (error()) {
        <p class="rounded-lg bg-error-tinte p-3 text-sm text-error-texto" role="alert">
          {{ error() }}
        </p>
      }

      @if (cargando()) {
        <app-estado-carga />
      } @else if (periodo(); as p) {
        <app-panel titulo="Agregar día inhábil">
          <form class="grid grid-cols-1 gap-4 p-5 sm:grid-cols-3" (ngSubmit)="agregar()">
            <label class="flex flex-col gap-1 text-sm font-semibold text-texto">
              Desde
              <input
                type="date"
                class="h-10 rounded-control border border-borde-control bg-superficie px-3 font-normal"
                name="fecha_inicio"
                [(ngModel)]="formulario.fecha_inicio"
                [min]="p.fecha_inicio"
                [max]="p.fecha_fin"
                required
              />
            </label>
            <label class="flex flex-col gap-1 text-sm font-semibold text-texto">
              Hasta
              <input
                type="date"
                class="h-10 rounded-control border border-borde-control bg-superficie px-3 font-normal"
                name="fecha_fin"
                [(ngModel)]="formulario.fecha_fin"
                [min]="p.fecha_inicio"
                [max]="p.fecha_fin"
                required
              />
            </label>
            <label class="flex flex-col gap-1 text-sm font-semibold text-texto">
              Motivo
              <input
                class="h-10 rounded-control border border-borde-control bg-superficie px-3 font-normal"
                name="motivo"
                [(ngModel)]="formulario.motivo"
                placeholder="Vacaciones, suspensión..."
              />
            </label>
            <div class="sm:col-span-3">
              <app-boton tipo="submit" [cargando]="guardando()">Agregar al calendario</app-boton>
            </div>
          </form>
        </app-panel>

        <app-panel titulo="Días inhábiles del periodo">
          <div class="overflow-x-auto">
            <table class="w-full min-w-[620px] text-left">
              <thead class="bg-fondo text-[11px] uppercase tracking-wider text-texto-suave">
                <tr>
                  <th class="px-5 py-3 font-bold">Desde</th>
                  <th class="px-5 py-3 font-bold">Hasta</th>
                  <th class="px-5 py-3 font-bold">Motivo</th>
                  <th class="px-5 py-3 font-bold"></th>
                </tr>
              </thead>
              <tbody class="divide-y divide-borde">
                @for (dia of dias(); track dia.id) {
                  <tr>
                    <td class="px-5 py-4 text-sm font-semibold text-texto">
                      {{ dia.fecha_inicio }}
                    </td>
                    <td class="px-5 py-4 text-sm text-texto-suave">{{ dia.fecha_fin }}</td>
                    <td class="px-5 py-4 text-sm text-texto-suave">{{ dia.motivo || '—' }}</td>
                    <td class="px-5 py-4 text-right">
                      <app-boton
                        variante="peligro"
                        [cargando]="eliminando() === dia.id"
                        (activar)="eliminar(dia)"
                        >Eliminar</app-boton
                      >
                    </td>
                  </tr>
                } @empty {
                  <tr>
                    <td class="px-5 py-10 text-center text-sm text-texto-suave" colspan="4">
                      No hay días inhábiles registrados.
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </app-panel>
      } @else {
        <p class="rounded-lg bg-info-tinte p-3 text-sm text-info-texto">
          No hay periodos disponibles para configurar.
        </p>
      }
    </div>
  `,
})
export class CalendarioPagina {
  private readonly periodosRepo = inject(PERIODOS_REPOSITORY);
  private readonly diasRepo = inject(DIAS_INHABILES_REPOSITORY);

  protected readonly cargando = signal(true);
  protected readonly guardando = signal(false);
  protected readonly eliminando = signal<number | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly aviso = signal<string | null>(null);
  protected readonly periodos = signal<Periodo[]>([]);
  protected readonly periodoId = signal<number | null>(null);
  protected readonly dias = signal<DiaInhabil[]>([]);
  protected formulario: FormularioDia = { fecha_inicio: '', fecha_fin: '', motivo: '' };

  protected readonly periodo = computed(
    () => this.periodos().find((p) => p.id === this.periodoId()) ?? null,
  );

  constructor() {
    void this.cargar();
  }

  async cargar(): Promise<void> {
    this.cargando.set(true);
    this.error.set(null);
    try {
      const periodos = await this.periodosRepo.listar();
      this.periodos.set(periodos);
      const id = this.periodoId() ?? periodos.find((p) => p.activo)?.id ?? periodos[0]?.id ?? null;
      this.periodoId.set(id);
      await this.cargarDias();
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.detail : 'No se pudo cargar el calendario.');
    } finally {
      this.cargando.set(false);
    }
  }

  protected async cambiarPeriodo(evento: Event): Promise<void> {
    const id = Number((evento.target as HTMLSelectElement).value);
    this.periodoId.set(Number.isFinite(id) ? id : null);
    this.aviso.set(null);
    this.error.set(null);
    await this.cargarDias();
  }

  protected async agregar(): Promise<void> {
    const periodoId = this.periodoId();
    if (!periodoId || this.guardando()) return;
    if (!this.formulario.fecha_inicio || !this.formulario.fecha_fin) {
      this.error.set('Selecciona las fechas de inicio y fin.');
      return;
    }
    if (this.formulario.fecha_fin < this.formulario.fecha_inicio) {
      this.error.set('La fecha final no puede ser anterior a la inicial.');
      return;
    }
    this.guardando.set(true);
    this.error.set(null);
    this.aviso.set(null);
    try {
      const creado = await this.diasRepo.crear({
        periodo_id: periodoId,
        fecha_inicio: this.formulario.fecha_inicio,
        fecha_fin: this.formulario.fecha_fin,
        motivo: this.formulario.motivo || null,
      });
      this.dias.update((lista) => [...lista, creado].sort(compararDias));
      this.formulario = { fecha_inicio: '', fecha_fin: '', motivo: '' };
      this.aviso.set('Día inhábil agregado.');
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.detail : 'No se pudo agregar el día inhábil.');
    } finally {
      this.guardando.set(false);
    }
  }

  protected async eliminar(dia: DiaInhabil): Promise<void> {
    if (this.eliminando() !== null) return;
    this.eliminando.set(dia.id);
    this.error.set(null);
    this.aviso.set(null);
    try {
      await this.diasRepo.eliminar(dia.id);
      this.dias.update((lista) => lista.filter((d) => d.id !== dia.id));
      this.aviso.set('Día inhábil eliminado.');
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.detail : 'No se pudo eliminar el día inhábil.');
    } finally {
      this.eliminando.set(null);
    }
  }

  private async cargarDias(): Promise<void> {
    const id = this.periodoId();
    this.dias.set(id ? await this.diasRepo.listar(id) : []);
    const periodo = this.periodo();
    if (periodo) {
      this.formulario = {
        fecha_inicio: periodo.fecha_inicio,
        fecha_fin: periodo.fecha_inicio,
        motivo: '',
      };
    }
  }
}

function compararDias(a: DiaInhabil, b: DiaInhabil): number {
  return a.fecha_inicio.localeCompare(b.fecha_inicio);
}
