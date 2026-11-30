import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { MENSAJES } from '@nucleo/mensajes.es';
import { BotonComponent } from './boton';
import { DistintivoEstadoComponent, TipoDistintivo } from './distintivo-estado';
import { IconoComponent } from '@nucleo/iconos/icono';
import { EstadoCargaComponent } from './estado-carga';
import { EstadoVacioComponent } from './estado-vacio';
import { EstadoErrorComponent } from './estado-error';

/** Fila tabular genérica. */
export type FilaTabla = readonly string[];

@Component({
  selector: 'app-tabla-datos',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BotonComponent,
    DistintivoEstadoComponent,
    IconoComponent,
    EstadoCargaComponent,
    EstadoVacioComponent,
    EstadoErrorComponent,
  ],
  template: `<div
      class="flex flex-col gap-3 rounded-tarjeta border border-borde bg-superficie p-4 shadow-card sm:flex-row sm:items-center"
    >
      <label class="relative min-w-0 flex-1">
        <span class="absolute left-3 top-1/2 -translate-y-1/2 text-texto-suave"
          ><app-icono nombre="buscar" [tamano]="17"
        /></span>
        <input
          class="h-10 w-full rounded-control border border-borde-control bg-superficie pl-10 pr-3 text-sm text-texto outline-none focus:border-primario"
          type="search"
          [attr.aria-label]="'Buscar en ' + titulo()"
          [placeholder]="'Buscar en ' + titulo().toLowerCase() + '...'"
          [value]="busqueda()"
          (input)="busqueda.set(valor($event))"
        />
      </label>
      <div class="flex flex-wrap gap-2">
        <ng-content select="[filtros]" />
        @if (mostrarAcciones()) {
          <app-boton variante="secundario"
            ><app-icono nombre="filtros" [tamano]="16" />Filtros</app-boton
          >
          <app-boton variante="secundario"
            ><app-icono nombre="descargar" [tamano]="16" />Exportar</app-boton
          >
        }
      </div>
    </div>

    <section
      class="overflow-hidden rounded-tarjeta border border-borde bg-superficie shadow-card"
      [attr.aria-busy]="cargando()"
    >
      <header
        class="flex flex-col gap-3 border-b border-borde px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5"
      >
        <div class="flex min-w-0 items-center gap-3">
          <span
            class="grid size-12 shrink-0 place-items-center rounded-xl bg-primario-tinte text-primario"
            ><app-icono [nombre]="icono()" [tamano]="23"
          /></span>
          <div class="min-w-0">
            <h2 class="truncate text-xl font-bold text-texto">{{ titulo() }}</h2>
            <p class="mt-1 text-sm text-texto-suave">{{ descripcion() }}</p>
          </div>
        </div>
        <app-boton (activar)="accion.emit()"
          ><app-icono nombre="mas" [tamano]="16" />{{ accionTexto() }}</app-boton
        >
      </header>

      @if (cargando()) {
        <app-estado-carga />
      } @else if (error()) {
        <app-estado-error [mensaje]="error()!" (reintentar)="reintentar.emit()" />
      } @else {
        <div class="overflow-x-auto">
          <table class="w-full min-w-[720px] text-left">
            <thead class="bg-fondo text-[11px] uppercase tracking-wider text-texto-suave">
              <tr>
                @for (columna of columnas(); track columna) {
                  <th class="whitespace-nowrap px-5 py-3 font-bold" scope="col">{{ columna }}</th>
                }
                <th class="px-4 py-3"><span class="sr-only">Acciones</span></th>
              </tr>
            </thead>
            <tbody class="divide-y divide-borde">
              @for (fila of filasVisibles(); track trackFila($index, fila)) {
                <tr class="hover:bg-fondo">
                  @for (celda of fila; track celda) {
                    <td [class]="clasesCelda($index)">
                      @if (esEstado(celda)) {
                        <app-distintivo-estado [tipo]="tipoEstado(celda)">{{
                          celda
                        }}</app-distintivo-estado>
                      } @else {
                        {{ celda }}
                      }
                    </td>
                  }
                  <td class="px-4">
                    <button
                      type="button"
                      class="rounded-md p-2 text-texto-suave hover:bg-fondo"
                      [attr.aria-label]="'Opciones de ' + (fila[0] ?? '')"
                    >
                      <app-icono nombre="opciones" [tamano]="17" />
                    </button>
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td
                    class="px-5 py-10 text-center text-sm text-texto-suave"
                    [attr.colspan]="columnas().length + 1"
                  >
                    <app-estado-vacio [mensaje]="vacio()" />
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <footer
          class="flex flex-col gap-3 border-t border-borde px-5 py-3 text-xs text-texto-suave sm:flex-row sm:items-center sm:justify-between"
        >
          <span
            >Mostrando {{ filasVisibles().length }} de
            {{ total() ?? filas().length }} registros</span
          >
          @if (paginado()) {
            <div class="flex items-center gap-2">
              <app-boton
                variante="fantasma"
                [deshabilitado]="pagina() <= 1"
                (activar)="paginaChange.emit(pagina() - 1)"
                >{{ MENSAJES.alumnos.anterior }}</app-boton
              >
              <span
                class="grid size-8 place-items-center rounded-control bg-primario font-semibold text-white"
                >{{ pagina() }}</span
              >
              <app-boton
                variante="fantasma"
                [deshabilitado]="!haySiguiente()"
                (activar)="paginaChange.emit(pagina() + 1)"
                >{{ MENSAJES.alumnos.siguiente }}</app-boton
              >
            </div>
          }
        </footer>
      }
    </section>`,
})
export class TablaDatosComponent {
  readonly titulo = input.required<string>();
  readonly descripcion = input<string>('');
  readonly columnas = input.required<string[]>();
  readonly filas = input.required<readonly FilaTabla[]>();
  readonly icono = input<string>('tabla');
  readonly accionTexto = input<string>('Nuevo registro');
  readonly mostrarAcciones = input<boolean>(false);
  readonly cargando = input<boolean>(false);
  readonly error = input<string | null>(null);
  readonly vacio = input<string>('No hay registros para la búsqueda actual.');
  readonly paginado = input<boolean>(false);
  readonly pagina = input<number>(1);
  readonly total = input<number | null>(null);
  readonly haySiguiente = input<boolean>(false);

  readonly accion = output<void>();
  readonly reintentar = output<void>();
  readonly paginaChange = output<number>();

  protected readonly MENSAJES = MENSAJES;
  protected readonly busqueda = signal('');

  protected readonly filasVisibles = computed(() => {
    const texto = this.busqueda().trim().toLowerCase();
    const base = this.filas();
    if (!texto) return base;
    return base.filter((fila) => fila.join(' ').toLowerCase().includes(texto));
  });

  protected valor(evento: Event): string {
    return (evento.target as HTMLInputElement).value;
  }
  protected trackFila(indice: number, fila: FilaTabla): string | number {
    return fila[0] ?? indice;
  }
  protected clasesCelda(indice: number): string {
    return `whitespace-nowrap px-5 py-4 text-sm ${indice === 0 ? 'font-semibold text-texto' : 'text-texto-suave'}`;
  }
  protected esEstado(valor: string): boolean {
    return ESTADOS.has(valor);
  }
  protected tipoEstado(valor: string): TipoDistintivo {
    return MAPA_ESTADO[valor] ?? 'neutro';
  }
}

const ESTADOS = new Set([
  'En espera',
  'Activo',
  'En línea',
  'Activa',
  'Suspendida',
  'pendiente',
  'autorizado',
  'rechazado',
  'pendiente_baja',
  'cancelada',
  'finalizada',
  'esperando',
  'promovido',
  'descartado',
  'pendiente',
  'atendida',
  'riesgo',
  'baja',
]);
const MAPA_ESTADO: Record<string, TipoDistintivo> = {
  'En espera': 'esperando',
  Activo: 'activa',
  'En línea': 'activa',
  Activa: 'activa',
  Suspendida: 'suspendida',
  pendiente: 'pendiente',
  autorizado: 'autorizado',
  rechazado: 'rechazado',
  pendiente_baja: 'pendiente_baja',
  cancelada: 'cancelada',
  finalizada: 'finalizada',
  esperando: 'esperando',
  promovido: 'promovido',
  descartado: 'descartado',
  atendida: 'atendida',
  riesgo: 'riesgo',
  baja: 'baja',
};
