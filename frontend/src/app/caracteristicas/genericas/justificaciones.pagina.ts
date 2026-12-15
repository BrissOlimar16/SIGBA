import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { BotonComponent } from '@compartido/interfaz/boton';
import { DistintivoEstadoComponent, TipoDistintivo } from '@compartido/interfaz/distintivo-estado';
import { PanelComponent } from '@compartido/interfaz/panel';
import { EstadoCargaComponent } from '@compartido/interfaz/estado-carga';
import { EstadoVacioComponent } from '@compartido/interfaz/estado-vacio';
import { MENSAJES } from '@nucleo/mensajes.es';
import { AuthService } from '@nucleo/auth';
import {
  ApiError,
  Beca,
  Cafeteria,
  EstudianteOut,
  FaltaOut,
  Periodo,
  PermisoOut,
} from '@nucleo/dominio';
import {
  BECAS_REPOSITORY,
  CAFETERIAS_REPOSITORY,
  ESTUDIANTES_REPOSITORY,
  FALTAS_REPOSITORY,
  PERIODOS_REPOSITORY,
  PERMISOS_REPOSITORY,
} from '@nucleo/repositorios';

type AccionTipo = 'anular' | 'permiso';

interface AccionFalta {
  tipo: AccionTipo;
  falta: FaltaOut;
}

const NOMBRE_SERVICIO: Record<number, string> = {
  1: 'Desayuno',
  2: 'Comida',
};

/**
 * Faltas y justificaciones. Usa `GET /api/faltas`, `POST /api/faltas/{id}/anular`,
 * `GET/POST /api/permisos`, `POST /api/permisos/{id}/autorizar` y
 * `POST /api/permisos/{id}/rechazar` (solo superadmin).
 */
@Component({
  selector: 'app-justificaciones-pagina',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BotonComponent,
    DistintivoEstadoComponent,
    PanelComponent,
    EstadoCargaComponent,
    EstadoVacioComponent,
  ],
  templateUrl: './justificaciones.pagina.html',
})
export class JustificacionesPagina {
  protected readonly MENSAJES = MENSAJES;
  protected readonly auth = inject(AuthService);
  private readonly faltasRepo = inject(FALTAS_REPOSITORY);
  private readonly permisosRepo = inject(PERMISOS_REPOSITORY);
  private readonly becasRepo = inject(BECAS_REPOSITORY);
  private readonly estudiantesRepo = inject(ESTUDIANTES_REPOSITORY);
  private readonly cafeteriasRepo = inject(CAFETERIAS_REPOSITORY);
  private readonly periodosRepo = inject(PERIODOS_REPOSITORY);

  protected readonly cargando = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly aviso = signal<string | null>(null);
  protected readonly periodos = signal<Periodo[]>([]);
  protected readonly seleccionado = signal<number | null>(null);
  protected readonly faltas = signal<FaltaOut[]>([]);
  protected readonly permisos = signal<PermisoOut[]>([]);
  protected readonly becas = signal<Beca[]>([]);
  protected readonly estudiantes = signal<EstudianteOut[]>([]);
  protected readonly cafeterias = signal<Cafeteria[]>([]);

  protected readonly accion = signal<AccionFalta | null>(null);
  protected readonly motivo = signal('');
  protected readonly accionError = signal<string | null>(null);
  protected readonly accionEnviando = signal(false);
  protected readonly autorizando = signal<number | null>(null);
  protected readonly rechazando = signal<number | null>(null);

  private readonly becaPorId = computed(() => new Map(this.becas().map((b) => [b.id, b])));
  private readonly estudiantePorId = computed(
    () => new Map(this.estudiantes().map((e) => [e.id, e])),
  );
  private readonly cafeteriaPorId = computed(
    () => new Map(this.cafeterias().map((c) => [c.id, c.nombre])),
  );
  private readonly permisoPorFalta = computed(() => {
    const mapa = new Map<number, PermisoOut>();
    for (const permiso of this.permisos()) mapa.set(permiso.falta_id, permiso);
    return mapa;
  });

  protected readonly tituloAccion = computed(() => {
    const accion = this.accion();
    if (!accion) return '';
    return accion.tipo === 'anular' ? MENSAJES.faltas.anularTitulo : MENSAJES.faltas.permisoTitulo;
  });

  constructor() {
    void this.cargar();
  }

  async cargar(): Promise<void> {
    this.cargando.set(true);
    this.error.set(null);
    try {
      const [periodos, estudiantes, cafeterias] = await Promise.all([
        this.periodosRepo.listar(),
        this.estudiantesRepo.listar(),
        this.cafeteriasRepo.listar(true),
      ]);
      this.periodos.set(periodos);
      this.estudiantes.set(estudiantes);
      this.cafeterias.set(cafeterias);
      const id =
        this.seleccionado() ?? periodos.find((p) => p.activo)?.id ?? periodos[0]?.id ?? null;
      await this.seleccionar(id);
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.detail : 'No se pudieron cargar las faltas.');
    } finally {
      this.cargando.set(false);
    }
  }

  protected cambiarPeriodo(evento: Event): void {
    const id = Number((evento.target as HTMLSelectElement).value);
    this.seleccionado.set(Number.isFinite(id) ? id : null);
    void this.cargarPeriodo();
  }

  private async seleccionar(id: number | null): Promise<void> {
    this.seleccionado.set(id);
    await this.cargarPeriodo();
  }

  private async cargarPeriodo(): Promise<void> {
    const id = this.seleccionado();
    this.aviso.set(null);
    if (!id) {
      this.faltas.set([]);
      this.permisos.set([]);
      this.becas.set([]);
      return;
    }
    this.cargando.set(true);
    try {
      const [faltas, permisos, becas] = await Promise.all([
        this.faltasRepo.listar({ periodo_id: id }),
        this.permisosRepo.listar(),
        this.becasRepo.listar({ periodo_id: id }),
      ]);
      this.faltas.set(faltas);
      this.permisos.set(permisos);
      this.becas.set(becas);
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.detail : 'No se pudieron cargar las faltas.');
    } finally {
      this.cargando.set(false);
    }
  }

  protected nombreAlumno(falta: FaltaOut): string {
    const beca = this.becaPorId().get(falta.beca_id);
    if (!beca) return `Beca ${falta.beca_id}`;
    const estudiante = this.estudiantePorId().get(beca.estudiante_id);
    return estudiante
      ? `${estudiante.nombres} ${estudiante.apellidos}`.trim()
      : `Alumno ${beca.estudiante_id}`;
  }

  protected nombreCafeteria(falta: FaltaOut): string {
    const beca = this.becaPorId().get(falta.beca_id);
    if (!beca) return '—';
    return this.cafeteriaPorId().get(beca.cafeteria_id) ?? `Cafetería ${beca.cafeteria_id}`;
  }

  protected nombreServicio(falta: FaltaOut): string {
    return NOMBRE_SERVICIO[falta.tipo_servicio_id] ?? `Servicio ${falta.tipo_servicio_id}`;
  }

  protected permisoDe(falta: FaltaOut): PermisoOut | null {
    return this.permisoPorFalta().get(falta.id) ?? null;
  }

  protected estadoFalta(falta: FaltaOut): { texto: string; tipo: TipoDistintivo } {
    if (falta.anulada) return { texto: MENSAJES.faltas.anulada, tipo: 'neutro' };
    if (falta.justificada) return { texto: MENSAJES.faltas.justificada, tipo: 'exito' };
    return { texto: MENSAJES.faltas.vigente, tipo: 'advertencia' };
  }

  protected abrirAccion(tipo: AccionTipo, falta: FaltaOut): void {
    this.accion.set({ tipo, falta });
    this.motivo.set('');
    this.accionError.set(null);
    this.aviso.set(null);
  }

  protected cerrarAccion(): void {
    this.accion.set(null);
    this.accionError.set(null);
  }

  protected actualizarMotivo(evento: Event): void {
    this.motivo.set((evento.target as HTMLTextAreaElement).value);
  }

  protected async confirmarAccion(): Promise<void> {
    const accion = this.accion();
    if (!accion || this.accionEnviando()) return;
    if (!this.motivo().trim()) {
      this.accionError.set(MENSAJES.faltas.motivoRequerido);
      return;
    }
    this.accionEnviando.set(true);
    this.accionError.set(null);
    try {
      if (accion.tipo === 'anular') {
        await this.faltasRepo.anular(accion.falta.id, this.motivo().trim());
        this.aviso.set(MENSAJES.faltas.anularOk);
      } else {
        await this.permisosRepo.crear(accion.falta.id, { motivo: this.motivo().trim() });
        this.aviso.set(MENSAJES.faltas.crearOk);
      }
      this.accion.set(null);
      await this.cargarPeriodo();
    } catch (e) {
      this.accionError.set(e instanceof ApiError ? e.detail : 'No se pudo completar la acción.');
    } finally {
      this.accionEnviando.set(false);
    }
  }

  protected async autorizar(permiso: PermisoOut): Promise<void> {
    if (this.autorizando() !== null) return;
    this.autorizando.set(permiso.id);
    this.error.set(null);
    this.aviso.set(null);
    try {
      const actualizado = await this.permisosRepo.autorizar(permiso.id);
      this.permisos.update((lista) =>
        lista.map((p) => (p.id === actualizado.id ? actualizado : p)),
      );
      this.aviso.set(MENSAJES.faltas.autorizadoOk);
      const periodo = this.seleccionado();
      if (periodo) this.faltas.set(await this.faltasRepo.listar({ periodo_id: periodo }));
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.detail : 'No se pudo autorizar el permiso.');
    } finally {
      this.autorizando.set(null);
    }
  }

  protected async rechazar(permiso: PermisoOut): Promise<void> {
    if (this.rechazando() !== null) return;
    this.rechazando.set(permiso.id);
    this.error.set(null);
    this.aviso.set(null);
    try {
      const actualizado = await this.permisosRepo.rechazar(permiso.id);
      this.permisos.update((lista) =>
        lista.map((p) => (p.id === actualizado.id ? actualizado : p)),
      );
      this.aviso.set(MENSAJES.faltas.rechazadoOk);
      const periodo = this.seleccionado();
      if (periodo) this.faltas.set(await this.faltasRepo.listar({ periodo_id: periodo }));
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.detail : 'No se pudo rechazar el permiso.');
    } finally {
      this.rechazando.set(null);
    }
  }
}
