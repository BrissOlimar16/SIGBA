import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { BotonComponent } from '@compartido/interfaz/boton';
import { DistintivoEstadoComponent } from '@compartido/interfaz/distintivo-estado';
import { PanelComponent } from '@compartido/interfaz/panel';
import { MENSAJES } from '@nucleo/mensajes.es';
import {
  BECAS_REPOSITORY,
  CAFETERIAS_REPOSITORY,
  ESTUDIANTES_REPOSITORY,
  PERIODOS_REPOSITORY,
} from '@nucleo/repositorios';
import {
  ApiError,
  Beca,
  Cafeteria,
  EstatusBeca,
  EstudianteOut,
  Periodo,
  PeriodoCafeteria,
} from '@nucleo/dominio';
import { EstadoCargaComponent } from '@compartido/interfaz/estado-carga';
import { EstadoErrorComponent } from '@compartido/interfaz/estado-error';
import { EstadoVacioComponent } from '@compartido/interfaz/estado-vacio';

@Component({
  selector: 'app-becas-pagina',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    ReactiveFormsModule,
    BotonComponent,
    DistintivoEstadoComponent,
    PanelComponent,
    EstadoCargaComponent,
    EstadoErrorComponent,
    EstadoVacioComponent,
  ],
  templateUrl: './becas.pagina.html',
})
export class BecasPagina {
  protected readonly MENSAJES = MENSAJES;
  private readonly fb = inject(FormBuilder);
  private readonly becasRepo = inject(BECAS_REPOSITORY);
  private readonly periodosRepo = inject(PERIODOS_REPOSITORY);
  private readonly cafeteriasRepo = inject(CAFETERIAS_REPOSITORY);
  private readonly estudiantesRepo = inject(ESTUDIANTES_REPOSITORY);

  protected readonly filtros = this.fb.nonNullable.group({
    periodo_id: [''],
    cafeteria_id: [''],
    estatus: [''],
  });
  protected readonly asignacion = this.fb.nonNullable.group({
    matricula: [''],
    estudiante_id: [''],
    cafeteria_id: [''],
  });

  protected readonly cargando = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly becas = signal<Beca[]>([]);
  protected readonly todas = signal<Beca[]>([]);
  protected readonly periodos = signal<Periodo[]>([]);
  protected readonly cafeterias = signal<Cafeteria[]>([]);
  protected readonly cupos = signal<PeriodoCafeteria[]>([]);
  protected readonly estudiantes = signal<EstudianteOut[]>([]);
  protected readonly candidatos = signal<EstudianteOut[]>([]);
  protected readonly buscando = signal(false);
  protected readonly asignando = signal(false);
  protected readonly errorAsignacion = signal<string | null>(null);
  protected readonly aviso = signal<string | null>(null);
  protected readonly listaEsperaId = signal<number | null>(null);
  protected readonly intentado = signal(false);

  protected readonly estatus: EstatusBeca[] = [
    'activa',
    'pendiente_baja',
    'cancelada',
    'finalizada',
  ];
  protected readonly nombreCafeteria = computed(() => {
    const mapa = new Map(this.cafeterias().map((c) => [c.id, c.nombre]));
    return (id: number) => mapa.get(id) ?? `Cafetería ${id}`;
  });
  protected readonly nombreAlumno = computed(() => {
    const mapa = new Map(this.estudiantes().map((e) => [e.id, `${e.nombres} ${e.apellidos}`]));
    return (id: number) => mapa.get(id) ?? `Alumno ${id}`;
  });
  protected readonly ocupacion = computed(() => {
    const porCafeteria = new Map<number, number>();
    for (const beca of this.todas()) {
      if (beca.estatus === 'activa' || beca.estatus === 'pendiente_baja')
        porCafeteria.set(beca.cafeteria_id, (porCafeteria.get(beca.cafeteria_id) ?? 0) + 1);
    }
    return this.cupos().map((cupo) => ({
      cafeteriaId: cupo.cafeteria_id,
      nombre: this.nombreCafeteria()(cupo.cafeteria_id),
      ocupados: porCafeteria.get(cupo.cafeteria_id) ?? 0,
      cupo: cupo.cupo,
    }));
  });

  constructor() {
    void this.cargar();
  }

  async cargar(): Promise<void> {
    this.cargando.set(true);
    this.error.set(null);
    const valores = this.filtros.getRawValue();
    try {
      const [periodos, cafeterias, estudiantes] = await Promise.all([
        this.periodosRepo.listar(),
        this.cafeteriasRepo.listar(true),
        this.estudiantesRepo.listar(),
      ]);
      this.periodos.set(periodos);
      this.cafeterias.set(cafeterias);
      this.estudiantes.set(estudiantes);

      const periodoId =
        Number(valores.periodo_id) || periodos.find((p) => p.activo)?.id || periodos[0]?.id;
      if (!valores.periodo_id && periodoId) {
        this.filtros.patchValue({ periodo_id: String(periodoId) }, { emitEvent: false });
      }
      if (!this.asignacion.controls.cafeteria_id.value && cafeterias[0])
        this.asignacion.patchValue(
          { cafeteria_id: String(cafeterias[0].id) },
          { emitEvent: false },
        );

      const filtro = {
        periodo_id: periodoId,
        cafeteria_id: Number(valores.cafeteria_id) || undefined,
        estatus: (valores.estatus as EstatusBeca | '') || undefined,
      };
      const [becas, todas, cupos] = await Promise.all([
        this.becasRepo.listar(filtro),
        periodoId ? this.becasRepo.listar({ periodo_id: periodoId }) : Promise.resolve([]),
        periodoId ? this.periodosRepo.cafeterias(periodoId) : Promise.resolve([]),
      ]);
      this.becas.set(becas);
      this.todas.set(todas);
      this.cupos.set(cupos);
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.detail : 'No se pudieron cargar las becas.');
    } finally {
      this.cargando.set(false);
    }
  }

  protected async buscarCandidatos(): Promise<void> {
    const matricula = this.asignacion.controls.matricula.value.trim();
    if (!matricula) return;
    this.buscando.set(true);
    this.errorAsignacion.set(null);
    this.listaEsperaId.set(null);
    try {
      const encontrados = await this.estudiantesRepo.listar({ matricula, activo: true });
      this.candidatos.set(encontrados);
      this.asignacion.patchValue({
        estudiante_id: encontrados[0] ? String(encontrados[0].id) : '',
      });
      if (!encontrados.length)
        this.errorAsignacion.set('No se encontró un alumno activo con esa matrícula.');
    } catch (e) {
      this.errorAsignacion.set(e instanceof ApiError ? e.detail : 'No se pudo buscar al alumno.');
    } finally {
      this.buscando.set(false);
    }
  }

  protected async asignar(): Promise<void> {
    const valores = this.asignacion.getRawValue();
    const periodoId = Number(this.filtros.controls.periodo_id.value);
    const estudianteId = Number(valores.estudiante_id);
    const cafeteriaId = Number(valores.cafeteria_id);
    this.intentado.set(true);
    this.errorAsignacion.set(null);
    this.aviso.set(null);
    this.listaEsperaId.set(null);
    if (!estudianteId || !periodoId || !cafeteriaId) {
      this.errorAsignacion.set(MENSAJES.becas.seleccionaAlumno);
      return;
    }

    this.asignando.set(true);
    try {
      await this.becasRepo.crear({
        estudiante_id: estudianteId,
        periodo_id: periodoId,
        cafeteria_id: cafeteriaId,
      });
      this.aviso.set(MENSAJES.becas.creada);
      await this.cargar();
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        const detalle = e.estructurado as { lista_espera_id?: number; mensaje?: string } | null;
        if (detalle?.lista_espera_id) {
          this.listaEsperaId.set(detalle.lista_espera_id);
          this.errorAsignacion.set(MENSAJES.becas.cupoLleno);
        } else {
          this.errorAsignacion.set(e.detail);
        }
      } else {
        this.errorAsignacion.set(e instanceof ApiError ? e.detail : 'No se pudo asignar la beca.');
      }
    } finally {
      this.asignando.set(false);
    }
  }
}
