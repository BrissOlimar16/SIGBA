import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { BotonComponent } from '@compartido/interfaz/boton';
import { DistintivoEstadoComponent } from '@compartido/interfaz/distintivo-estado';
import { PanelComponent } from '@compartido/interfaz/panel';
import { MENSAJES } from '@nucleo/mensajes.es';
import { BECAS_REPOSITORY, CAFETERIAS_REPOSITORY, PERIODOS_REPOSITORY } from '@nucleo/repositorios';
import { ApiError, Beca, Cafeteria, Periodo, PeriodoCafeteria } from '@nucleo/dominio';
import { EstadoCargaComponent } from '@compartido/interfaz/estado-carga';
import { EstadoErrorComponent } from '@compartido/interfaz/estado-error';

@Component({
  selector: 'app-periodos-pagina',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    BotonComponent,
    DistintivoEstadoComponent,
    PanelComponent,
    EstadoCargaComponent,
    EstadoErrorComponent,
  ],
  templateUrl: './periodos.pagina.html',
})
export class PeriodosPagina {
  protected readonly MENSAJES = MENSAJES;
  private readonly periodosRepo = inject(PERIODOS_REPOSITORY);
  private readonly cafeteriasRepo = inject(CAFETERIAS_REPOSITORY);
  private readonly becasRepo = inject(BECAS_REPOSITORY);

  protected readonly cargando = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly aviso = signal<string | null>(null);
  protected readonly periodos = signal<Periodo[]>([]);
  protected readonly seleccionado = signal<number | null>(null);
  protected readonly cafeterias = signal<Cafeteria[]>([]);
  protected readonly cupos = signal<PeriodoCafeteria[]>([]);
  protected readonly becas = signal<Beca[]>([]);
  protected readonly borradores = signal<Record<number, number>>({});
  protected readonly guardando = signal<number | null>(null);

  protected readonly periodo = computed(
    () => this.periodos().find((p) => p.id === this.seleccionado()) ?? null,
  );
  protected readonly ocupados = computed(() => {
    const mapa = new Map<number, number>();
    for (const beca of this.becas()) {
      if (beca.estatus === 'activa' || beca.estatus === 'pendiente_baja')
        mapa.set(beca.cafeteria_id, (mapa.get(beca.cafeteria_id) ?? 0) + 1);
    }
    return mapa;
  });
  protected readonly nombreCafeteria = computed(() => {
    const mapa = new Map(this.cafeterias().map((c) => [c.id, c.nombre]));
    return (id: number) => mapa.get(id) ?? `Cafetería ${id}`;
  });

  constructor() {
    void this.cargar();
  }

  async cargar(): Promise<void> {
    this.cargando.set(true);
    this.error.set(null);
    try {
      const [periodos, cafeterias] = await Promise.all([
        this.periodosRepo.listar(),
        this.cafeteriasRepo.listar(true),
      ]);
      this.periodos.set(periodos);
      this.cafeterias.set(cafeterias);
      const id =
        this.seleccionado() ?? periodos.find((p) => p.activo)?.id ?? periodos[0]?.id ?? null;
      await this.seleccionar(id);
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.detail : 'No se pudieron cargar los periodos.');
    } finally {
      this.cargando.set(false);
    }
  }

  protected async seleccionar(id: number | null): Promise<void> {
    this.seleccionado.set(id);
    this.aviso.set(null);
    if (!id) {
      this.cupos.set([]);
      this.becas.set([]);
      return;
    }
    this.cargando.set(true);
    try {
      const [cupos, becas] = await Promise.all([
        this.periodosRepo.cafeterias(id),
        this.becasRepo.listar({ periodo_id: id }),
      ]);
      this.cupos.set(cupos);
      this.becas.set(becas);
      this.borradores.set({});
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.detail : 'No se pudieron cargar los cupos.');
    } finally {
      this.cargando.set(false);
    }
  }

  protected cambiarPeriodo(evento: Event): void {
    const id = Number((evento.target as HTMLSelectElement).value);
    void this.seleccionar(Number.isFinite(id) ? id : null);
  }

  protected actualizarBorrador(cafeteriaId: number, evento: Event): void {
    const valor = Number((evento.target as HTMLInputElement).value);
    this.borradores.update((actual) => ({
      ...actual,
      [cafeteriaId]: Number.isFinite(valor) ? Math.max(0, valor) : 0,
    }));
  }

  protected valorCupo(cupo: PeriodoCafeteria): number {
    return this.borradores()[cupo.cafeteria_id] ?? cupo.cupo;
  }

  protected async guardar(cupo: PeriodoCafeteria): Promise<void> {
    const id = this.seleccionado();
    if (!id || this.guardando() !== null) return;
    const nuevo = this.valorCupo(cupo);
    this.guardando.set(cupo.cafeteria_id);
    this.error.set(null);
    this.aviso.set(null);
    try {
      const actualizado = await this.periodosRepo.actualizarCupo(id, cupo.cafeteria_id, nuevo);
      this.cupos.update((lista) =>
        lista.map((c) => (c.cafeteria_id === actualizado.cafeteria_id ? actualizado : c)),
      );
      this.borradores.update((actual) => {
        const copia = { ...actual };
        delete copia[cupo.cafeteria_id];
        return copia;
      });
      this.aviso.set(MENSAJES.periodos.actualizado);
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.detail : 'No se pudo actualizar el cupo.');
    } finally {
      this.guardando.set(null);
    }
  }
}
