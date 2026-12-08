import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  OnInit,
  signal,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { BotonComponent } from '@compartido/interfaz/boton';
import { DistintivoEstadoComponent } from '@compartido/interfaz/distintivo-estado';
import { IconoComponent } from '@nucleo/iconos/icono';
import { PanelComponent } from '@compartido/interfaz/panel';
import { MENSAJES } from '@nucleo/mensajes.es';
import { AlumnoVista } from '@nucleo/modelos';
import { aAlumnoVista } from '@nucleo/alumno-mapper';
import {
  BECAS_REPOSITORY,
  CAFETERIAS_REPOSITORY,
  ESTUDIANTES_REPOSITORY,
  FALTAS_REPOSITORY,
  PERIODOS_REPOSITORY,
  ROSTROS_REPOSITORY,
} from '@nucleo/repositorios';
import {
  ApiError,
  Beca,
  Cafeteria,
  ConsentimientoOut,
  FaltaOut,
  Periodo,
  Rostro,
} from '@nucleo/dominio';
import { normalizarCodigo } from '@nucleo/teclado/codigo';
import { EstadoCargaComponent } from '@compartido/interfaz/estado-carga';
import { EstadoErrorComponent } from '@compartido/interfaz/estado-error';

@Component({
  selector: 'app-detalle-alumno-pagina',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    ReactiveFormsModule,
    BotonComponent,
    DistintivoEstadoComponent,
    IconoComponent,
    PanelComponent,
    EstadoCargaComponent,
    EstadoErrorComponent,
  ],
  templateUrl: './detalle-alumno.pagina.html',
})
export class DetalleAlumnoPagina implements OnInit {
  protected readonly MENSAJES = MENSAJES;
  readonly id = input.required<string>();

  protected readonly pestanas = [
    MENSAJES.alumnos.entregas,
    MENSAJES.alumnos.faltasPeriodo,
    MENSAJES.alumnos.intentos,
    MENSAJES.alumnos.justificarFaltas,
    MENSAJES.alumnos.bitacora,
  ];
  protected readonly pestanaActiva = signal(0);
  protected readonly periodo = signal<Periodo | null>(null);
  protected readonly maxFaltas = computed(() => this.periodo()?.max_faltas ?? 6);

  protected readonly cargando = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly alumno = signal<AlumnoVista | null>(null);
  protected readonly beca = signal<Beca | null>(null);
  protected readonly cafeteria = signal<string>('—');
  protected readonly cafeterias = signal<Cafeteria[]>([]);
  protected readonly periodos = signal<Periodo[]>([]);
  protected readonly consentimiento = signal<ConsentimientoOut | null>(null);
  protected readonly editando = signal(false);
  protected readonly enviando = signal(false);
  protected readonly accionError = signal<string | null>(null);
  protected readonly aviso = signal<string | null>(null);
  protected readonly codigo = signal('');
  protected readonly guardandoCodigo = signal(false);
  protected readonly reasignando = signal(false);
  protected readonly cancelando = signal(false);
  protected readonly periodoBecaId = signal<number | null>(null);
  protected readonly cafeteriaBecaId = signal<number | null>(null);
  protected readonly motivoCancelacion = signal('');
  protected readonly becaCancelable = computed(() => {
    const beca = this.beca();
    return beca?.estatus === 'activa' || beca?.estatus === 'pendiente_baja';
  });

  private readonly fb = inject(FormBuilder);
  private readonly repo = inject(ESTUDIANTES_REPOSITORY);
  private readonly becas = inject(BECAS_REPOSITORY);
  private readonly faltas = inject(FALTAS_REPOSITORY);
  private readonly rostros = inject(ROSTROS_REPOSITORY);
  private readonly cafeteriasRepo = inject(CAFETERIAS_REPOSITORY);
  private readonly periodosRepo = inject(PERIODOS_REPOSITORY);

  protected readonly form = this.fb.nonNullable.group({
    nombres: ['', [Validators.required, Validators.maxLength(200)]],
    apellidos: ['', [Validators.maxLength(200)]],
    carrera_codigo: ['', [Validators.maxLength(20)]],
    carrera_nombre: ['', [Validators.maxLength(160)]],
    contacto: ['', [Validators.maxLength(200)]],
  });

  ngOnInit(): void {
    void this.cargar();
  }

  async cargar(): Promise<void> {
    this.cargando.set(true);
    this.error.set(null);
    const id = Number(this.id());
    try {
      const [estudiante, becas, cafeterias, periodos, consentimiento] = await Promise.all([
        this.repo.obtener(id),
        this.seguro(() => this.becas.porEstudiante(id), [] as Beca[]),
        this.seguro(() => this.cafeteriasRepo.listar(), [] as Cafeteria[]),
        this.seguro(() => this.periodosRepo.listar(), [] as Periodo[]),
        this.seguro(() => this.repo.obtenerConsentimiento(id), null as ConsentimientoOut | null),
      ]);
      const periodo = periodos.find((p) => p.activo) ?? periodos[0] ?? null;
      const [faltas, rostros] = await Promise.all([
        this.seguro(
          () => this.faltas.listar({ estudiante_id: id, periodo_id: periodo?.id }),
          [] as FaltaOut[],
        ),
        this.seguro(() => this.rostros.porEstudiante(id), [] as Rostro[]),
      ]);
      const beca =
        becas.find((b) => b.estatus === 'activa') ??
        becas.find((b) => b.estatus === 'pendiente_baja') ??
        becas[0] ??
        null;
      const cafeteria = beca
        ? (cafeterias.find((c) => c.id === beca.cafeteria_id)?.nombre ??
          `Cafetería ${beca.cafeteria_id}`)
        : '—';
      this.periodo.set(periodo);
      this.periodos.set(periodos);
      this.cafeterias.set(cafeterias);
      this.beca.set(beca);
      this.cafeteria.set(cafeteria);
      this.periodoBecaId.set(beca?.periodo_id ?? periodo?.id ?? null);
      this.cafeteriaBecaId.set(beca?.cafeteria_id ?? cafeterias[0]?.id ?? null);
      this.motivoCancelacion.set('');
      this.consentimiento.set(consentimiento);
      this.alumno.set(
        aAlumnoVista(estudiante, {
          cafeteria,
          faltas: faltas.filter((f) => !f.anulada).length,
          rostro: rostros.length > 0,
        }),
      );
      this.form.reset({
        nombres: estudiante.nombres,
        apellidos: estudiante.apellidos,
        carrera_codigo: estudiante.carrera_codigo ?? '',
        carrera_nombre: estudiante.carrera_nombre ?? '',
        contacto: estudiante.contacto ?? '',
      });
      this.codigo.set(estudiante.codigo_lector ?? '');
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.detail : 'No se pudo cargar la ficha.');
    } finally {
      this.cargando.set(false);
    }
  }

  protected alternarEdicion(): void {
    this.editando.update((v) => !v);
    this.accionError.set(null);
    this.aviso.set(null);
  }

  protected actualizarCodigo(evento: Event): void {
    const entrada = evento.target as HTMLInputElement;
    const valor = normalizarCodigo(entrada.value);
    entrada.value = valor;
    this.codigo.set(valor);
  }

  protected async guardar(): Promise<void> {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.enviando.set(true);
    this.accionError.set(null);
    const v = this.form.getRawValue();
    try {
      await this.repo.actualizar(Number(this.id()), {
        nombres: v.nombres,
        apellidos: v.apellidos,
        carrera_codigo: v.carrera_codigo || null,
        carrera_nombre: v.carrera_nombre || null,
        contacto: v.contacto || null,
      });
      this.aviso.set(MENSAJES.alumnos.guardado);
      this.editando.set(false);
      await this.cargar();
    } catch (e) {
      this.accionError.set(
        e instanceof ApiError ? e.detail : 'No se pudieron guardar los cambios.',
      );
    } finally {
      this.enviando.set(false);
    }
  }

  protected async cambiarEstado(): Promise<void> {
    const alumno = this.alumno();
    if (!alumno || this.enviando()) return;
    this.enviando.set(true);
    this.accionError.set(null);
    try {
      if (alumno.activo) {
        const motivo = MENSAJES.alumnos.bajaTitulo;
        await this.repo.darBaja(alumno.id, { motivo });
        this.aviso.set(MENSAJES.alumnos.bajaOk);
      } else {
        await this.repo.reactivar(alumno.id);
        this.aviso.set(MENSAJES.alumnos.reactivarOk);
      }
      await this.cargar();
    } catch (e) {
      this.accionError.set(e instanceof ApiError ? e.detail : 'No se pudo cambiar el estado.');
    } finally {
      this.enviando.set(false);
    }
  }

  protected async guardarCredencial(): Promise<void> {
    if (this.codigo().length !== 10) {
      this.accionError.set(MENSAJES.alumnos.codigoInvalido);
      return;
    }
    this.guardandoCodigo.set(true);
    this.accionError.set(null);
    try {
      await this.repo.registrarCredencial(Number(this.id()), { codigo_lector: this.codigo() });
      this.aviso.set(MENSAJES.alumnos.credencialOk);
      await this.cargar();
    } catch (e) {
      this.accionError.set(
        e instanceof ApiError ? e.detail : 'No se pudo registrar la credencial.',
      );
    } finally {
      this.guardandoCodigo.set(false);
    }
  }

  protected async registrarConsentimiento(): Promise<void> {
    this.enviando.set(true);
    this.accionError.set(null);
    try {
      const consentimiento = await this.repo.registrarConsentimiento(Number(this.id()), {
        aceptado: true,
        version_politica: 'v1',
      });
      this.consentimiento.set(consentimiento);
      this.aviso.set(MENSAJES.alumnos.consentimientoRegistrado);
    } catch (e) {
      this.accionError.set(
        e instanceof ApiError ? e.detail : 'No se pudo registrar el consentimiento.',
      );
    } finally {
      this.enviando.set(false);
    }
  }

  protected nombrePeriodo(id: number | null | undefined): string {
    return this.periodos().find((p) => p.id === id)?.nombre ?? '—';
  }

  protected cambiarPeriodoBeca(evento: Event): void {
    const valor = Number((evento.target as HTMLSelectElement).value);
    this.periodoBecaId.set(Number.isFinite(valor) && valor > 0 ? valor : null);
  }

  protected cambiarCafeteriaBeca(evento: Event): void {
    const valor = Number((evento.target as HTMLSelectElement).value);
    this.cafeteriaBecaId.set(Number.isFinite(valor) && valor > 0 ? valor : null);
  }

  protected cambiarMotivoCancelacion(evento: Event): void {
    this.motivoCancelacion.set((evento.target as HTMLInputElement).value);
  }

  protected async reasignarBeca(): Promise<void> {
    const periodoId = this.periodoBecaId();
    const cafeteriaId = this.cafeteriaBecaId();
    this.accionError.set(null);
    this.aviso.set(null);
    if (!periodoId || !cafeteriaId) {
      this.accionError.set(MENSAJES.alumnos.seleccionBecaRequerida);
      return;
    }
    this.reasignando.set(true);
    try {
      await this.becas.reasignar(Number(this.id()), {
        periodo_id: periodoId,
        cafeteria_id: cafeteriaId,
      });
      this.aviso.set(MENSAJES.alumnos.becaReasignada);
      await this.cargar();
    } catch (e) {
      this.accionError.set(e instanceof ApiError ? e.detail : 'No se pudo guardar la beca.');
    } finally {
      this.reasignando.set(false);
    }
  }

  protected async cancelarBeca(): Promise<void> {
    const beca = this.beca();
    this.accionError.set(null);
    this.aviso.set(null);
    if (!beca || !this.becaCancelable()) return;
    const motivo = this.motivoCancelacion().trim();
    if (!motivo) {
      this.accionError.set(MENSAJES.alumnos.motivoBecaRequerido);
      return;
    }
    this.cancelando.set(true);
    try {
      await this.becas.cancelar(beca.id, motivo);
      this.aviso.set(MENSAJES.alumnos.becaCancelada);
      await this.cargar();
    } catch (e) {
      this.accionError.set(e instanceof ApiError ? e.detail : 'No se pudo cancelar la beca.');
    } finally {
      this.cancelando.set(false);
    }
  }

  private async seguro<T>(fn: () => Promise<T>, respaldo: T): Promise<T> {
    try {
      return await fn();
    } catch {
      return respaldo;
    }
  }
}
