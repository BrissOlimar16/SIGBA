import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { BotonComponent } from '@compartido/interfaz/boton';
import { DistintivoEstadoComponent } from '@compartido/interfaz/distintivo-estado';
import { EstadoCargaComponent } from '@compartido/interfaz/estado-carga';
import { EstadoErrorComponent } from '@compartido/interfaz/estado-error';
import { PanelComponent } from '@compartido/interfaz/panel';
import { ApiError, Alerta, Beca, EstatusAlerta, EstudianteOut } from '@nucleo/dominio';
import {
  ALERTAS_REPOSITORY,
  BECAS_REPOSITORY,
  ESTUDIANTES_REPOSITORY,
} from '@nucleo/repositorios';

@Component({
  selector: 'app-alertas-pagina',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BotonComponent,
    DistintivoEstadoComponent,
    EstadoCargaComponent,
    EstadoErrorComponent,
    PanelComponent,
  ],
  template: `
    <div class="space-y-5">
      <div class="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 class="text-lg font-bold text-texto">Bajas y alertas</h2>
          <p class="mt-1 text-sm text-texto-suave">
            Revisa alumnos en riesgo y confirma las bajas sugeridas por faltas.
          </p>
        </div>
        <select
          class="h-10 rounded-control border border-borde-control bg-superficie px-3 text-sm text-texto"
          aria-label="Filtrar alertas"
          [value]="filtro()"
          (change)="cambiarFiltro($event)"
        >
          <option value="pendiente">Pendientes</option>
          <option value="atendida">Atendidas</option>
          <option value="">Todas</option>
        </select>
      </div>

      @if (cargando()) {
        <app-estado-carga />
      } @else if (error()) {
        <app-estado-error [mensaje]="error()!" (reintentar)="cargar()" />
      } @else {
        <app-panel [titulo]="'Alertas ' + etiquetaFiltro()">
          <div class="overflow-x-auto">
            <table class="w-full min-w-[760px] text-left">
              <thead class="bg-fondo text-[11px] uppercase tracking-wider text-texto-suave">
                <tr>
                  <th class="px-5 py-3 font-bold">Alumno</th>
                  <th class="px-5 py-3 font-bold">Matrícula</th>
                  <th class="px-5 py-3 font-bold">Tipo</th>
                  <th class="px-5 py-3 font-bold">Estado</th>
                  <th class="px-5 py-3 font-bold">Creada</th>
                  <th class="px-5 py-3 font-bold"></th>
                </tr>
              </thead>
              <tbody class="divide-y divide-borde">
                @for (alerta of alertasFiltradas(); track alerta.id) {
                  <tr>
                    <td class="px-5 py-4 text-sm font-semibold text-texto">
                      {{ alumnoDe(alerta) }}
                    </td>
                    <td class="px-5 py-4 text-sm text-texto-suave">{{ matriculaDe(alerta) }}</td>
                    <td class="px-5 py-4 text-sm">
                      <app-distintivo-estado [tipo]="alerta.tipo">{{
                        alerta.tipo
                      }}</app-distintivo-estado>
                    </td>
                    <td class="px-5 py-4 text-sm">
                      <app-distintivo-estado [tipo]="alerta.estatus">{{
                        alerta.estatus
                      }}</app-distintivo-estado>
                    </td>
                    <td class="px-5 py-4 text-sm text-texto-suave">
                      {{ fecha(alerta.creada_en) }}
                    </td>
                    <td class="px-5 py-4 text-right">
                      @if (alerta.estatus === 'pendiente') {
                        <div class="flex justify-end gap-2">
                          @if (alerta.tipo === 'baja') {
                            <app-boton
                              variante="peligro"
                              [deshabilitado]="atendiendo() !== null || bajaEnviando()"
                              (activar)="abrirBaja(alerta)"
                              >Confirmar baja</app-boton
                            >
                            <app-boton
                              variante="secundario"
                              [cargando]="atendiendo() === alerta.id"
                              [deshabilitado]="bajaEnviando()"
                              (activar)="atender(alerta)"
                              >Descartar</app-boton
                            >
                          } @else {
                            <app-boton
                              variante="secundario"
                              [cargando]="atendiendo() === alerta.id"
                              [deshabilitado]="bajaEnviando()"
                              (activar)="atender(alerta)"
                              >Marcar atendida</app-boton
                            >
                          }
                        </div>
                      }
                    </td>
                  </tr>
                } @empty {
                  <tr>
                    <td class="px-5 py-10 text-center text-sm text-texto-suave" colspan="6">
                      No hay alertas para este filtro.
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </app-panel>
      }

      @if (aviso()) {
        <p class="rounded-lg bg-exito-tinte p-3 text-sm text-exito-texto" role="status">
          {{ aviso() }}
        </p>
      }

      @if (alertaBaja(); as alerta) {
        <div
          class="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Confirmar baja"
          (click)="cerrarBaja()"
        >
          <div
            class="w-full max-w-lg space-y-4 rounded-panel bg-superficie p-6 shadow-xl"
            (click)="$event.stopPropagation()"
          >
            <div>
              <h3 class="text-lg font-bold text-texto">Confirmar baja</h3>
              <p class="mt-1 text-sm text-texto-suave">
                Se cancelará la beca de
                <span class="font-semibold text-texto">{{ alumnoDe(alerta) }}</span> y la alerta
                quedará atendida.
              </p>
            </div>

            <label class="block text-sm font-semibold text-texto">
              Motivo
              <textarea
                class="mt-1 min-h-24 w-full rounded-control border border-borde-control bg-superficie px-3 py-2 text-sm text-texto"
                [value]="motivoBaja()"
                [disabled]="bajaEnviando()"
                (input)="actualizarMotivo($event)"
                placeholder="Describe el motivo de la baja"
              ></textarea>
            </label>

            @if (errorBaja()) {
              <p class="rounded-lg bg-error-tinte p-3 text-sm text-error-texto" role="alert">
                {{ errorBaja() }}
              </p>
            }

            <div class="flex justify-end gap-2">
              <app-boton
                variante="secundario"
                [deshabilitado]="bajaEnviando()"
                (activar)="cerrarBaja()"
                >Cancelar</app-boton
              >
              <app-boton
                variante="peligro"
                [cargando]="bajaEnviando()"
                [deshabilitado]="!motivoBaja().trim()"
                (activar)="confirmarBaja()"
                >Confirmar baja</app-boton
              >
            </div>
          </div>
        </div>
      }
    </div>
  `,
})
export class AlertasPagina {
  private readonly alertasRepo = inject(ALERTAS_REPOSITORY);
  private readonly becasRepo = inject(BECAS_REPOSITORY);
  private readonly estudiantesRepo = inject(ESTUDIANTES_REPOSITORY);

  protected readonly cargando = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly aviso = signal<string | null>(null);
  protected readonly alertas = signal<Alerta[]>([]);
  protected readonly becas = signal<Beca[]>([]);
  protected readonly estudiantes = signal<EstudianteOut[]>([]);
  protected readonly filtro = signal<EstatusAlerta | ''>('pendiente');
  protected readonly atendiendo = signal<number | null>(null);
  protected readonly alertaBaja = signal<Alerta | null>(null);
  protected readonly motivoBaja = signal('');
  protected readonly errorBaja = signal<string | null>(null);
  protected readonly bajaEnviando = signal(false);

  private readonly becaPorId = computed(() => new Map(this.becas().map((b) => [b.id, b])));
  private readonly estudiantePorId = computed(
    () => new Map(this.estudiantes().map((e) => [e.id, e])),
  );
  protected readonly alertasFiltradas = computed(() => {
    const estatus = this.filtro();
    return estatus ? this.alertas().filter((a) => a.estatus === estatus) : this.alertas();
  });
  protected readonly etiquetaFiltro = computed(() => {
    const estatus = this.filtro();
    return estatus === 'pendiente' ? 'pendientes' : estatus === 'atendida' ? 'atendidas' : 'todas';
  });

  constructor() {
    void this.cargar();
  }

  async cargar(): Promise<void> {
    this.cargando.set(true);
    this.error.set(null);
    try {
      const [alertas, becas, estudiantes] = await Promise.all([
        this.alertasRepo.listar(),
        this.becasRepo.listar(),
        this.estudiantesRepo.listar(),
      ]);
      this.alertas.set(alertas);
      this.becas.set(becas);
      this.estudiantes.set(estudiantes);
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.detail : 'No se pudieron cargar las alertas.');
    } finally {
      this.cargando.set(false);
    }
  }

  protected cambiarFiltro(evento: Event): void {
    const valor = (evento.target as HTMLSelectElement).value as EstatusAlerta | '';
    this.filtro.set(valor);
  }

  protected alumnoDe(alerta: Alerta): string {
    const beca = this.becaPorId().get(alerta.beca_id);
    const estudiante = beca ? this.estudiantePorId().get(beca.estudiante_id) : null;
    return estudiante
      ? `${estudiante.nombres} ${estudiante.apellidos}`.trim()
      : `Beca ${alerta.beca_id}`;
  }

  protected matriculaDe(alerta: Alerta): string {
    const beca = this.becaPorId().get(alerta.beca_id);
    const estudiante = beca ? this.estudiantePorId().get(beca.estudiante_id) : null;
    return estudiante?.matricula ?? '—';
  }

  protected fecha(valor: string): string {
    return new Date(valor).toLocaleString('es-MX', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  }

  protected async atender(alerta: Alerta): Promise<void> {
    if (this.atendiendo() !== null) return;
    this.atendiendo.set(alerta.id);
    this.aviso.set(null);
    try {
      const actualizada = await this.alertasRepo.marcarAtendida(alerta.id);
      this.actualizarAlerta(actualizada);
      this.aviso.set('Alerta atendida.');
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.detail : 'No se pudo atender la alerta.');
    } finally {
      this.atendiendo.set(null);
    }
  }

  protected abrirBaja(alerta: Alerta): void {
    this.alertaBaja.set(alerta);
    this.motivoBaja.set('');
    this.errorBaja.set(null);
  }

  protected cerrarBaja(): void {
    if (this.bajaEnviando()) return;
    this.alertaBaja.set(null);
    this.errorBaja.set(null);
  }

  protected actualizarMotivo(evento: Event): void {
    this.motivoBaja.set((evento.target as HTMLTextAreaElement).value);
  }

  protected async confirmarBaja(): Promise<void> {
    const alerta = this.alertaBaja();
    const motivo = this.motivoBaja().trim();
    if (!alerta || !motivo || this.bajaEnviando()) return;

    this.bajaEnviando.set(true);
    this.errorBaja.set(null);
    this.aviso.set(null);
    try {
      const actualizada = await this.alertasRepo.confirmarBaja(alerta.id, motivo);
      this.actualizarAlerta(actualizada);
      this.alertaBaja.set(null);
      this.aviso.set('Baja confirmada y beca cancelada.');
    } catch (e) {
      this.errorBaja.set(e instanceof ApiError ? e.detail : 'No se pudo confirmar la baja.');
    } finally {
      this.bajaEnviando.set(false);
    }
  }

  private actualizarAlerta(actualizada: Alerta): void {
    this.alertas.update((lista) => lista.map((a) => (a.id === actualizada.id ? actualizada : a)));
  }
}
