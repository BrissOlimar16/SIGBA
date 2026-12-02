import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { BotonComponent } from '@compartido/interfaz/boton';
import { DistintivoEstadoComponent, TipoDistintivo } from '@compartido/interfaz/distintivo-estado';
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
import { ApiError, Beca, Cafeteria, FaltaOut, FiltroEstudiantes, Rostro } from '@nucleo/dominio';
import { normalizarCodigo } from '@nucleo/teclado/codigo';
import { EstadoCargaComponent } from '@compartido/interfaz/estado-carga';
import { EstadoVacioComponent } from '@compartido/interfaz/estado-vacio';
import { EstadoErrorComponent } from '@compartido/interfaz/estado-error';

type AccionTipo = 'baja' | 'reactivar' | 'credencial';

interface Accion {
  tipo: AccionTipo;
  alumno: AlumnoVista;
}

interface FiltrosAlumno {
  matricula: string;
  codigo_lector: string;
  activo: string;
}

@Component({
  selector: 'app-lista-alumnos-pagina',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    ReactiveFormsModule,
    BotonComponent,
    DistintivoEstadoComponent,
    IconoComponent,
    PanelComponent,
    EstadoCargaComponent,
    EstadoVacioComponent,
    EstadoErrorComponent,
  ],
  templateUrl: './lista-alumnos.pagina.html',
})
export class ListaAlumnosPagina {
  protected readonly MENSAJES = MENSAJES;
  private readonly fb = inject(FormBuilder);
  private readonly repo = inject(ESTUDIANTES_REPOSITORY);
  private readonly becas = inject(BECAS_REPOSITORY);
  private readonly faltas = inject(FALTAS_REPOSITORY);
  private readonly rostros = inject(ROSTROS_REPOSITORY);
  private readonly cafeteriasRepo = inject(CAFETERIAS_REPOSITORY);
  private readonly periodos = inject(PERIODOS_REPOSITORY);

  protected readonly filtros = this.fb.nonNullable.group<FiltrosAlumno>({
    matricula: '',
    codigo_lector: '',
    activo: '',
  });

  protected readonly cargando = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly alumnos = signal<AlumnoVista[]>([]);
  protected readonly maxFaltas = signal(6);
  protected readonly accion = signal<Accion | null>(null);
  protected readonly motivo = signal('');
  protected readonly codigo = signal('');
  protected readonly accionError = signal<string | null>(null);
  protected readonly accionEnviando = signal(false);
  protected readonly aviso = signal<string | null>(null);

  protected readonly tituloPanel = computed(() => `Alumnos (${this.alumnos().length})`);
  protected readonly tituloAccion = computed(() => {
    const accion = this.accion();
    if (!accion) return '';
    if (accion.tipo === 'baja') return MENSAJES.alumnos.bajaTitulo;
    if (accion.tipo === 'reactivar') return MENSAJES.alumnos.reactivarTitulo;
    return MENSAJES.alumnos.credencialTitulo;
  });

  constructor() {
    void this.cargar();
  }

  async cargar(): Promise<void> {
    this.cargando.set(true);
    this.error.set(null);
    const valores = this.filtros.getRawValue();
    const filtro: FiltroEstudiantes = {};
    if (valores.matricula.trim()) filtro.matricula = valores.matricula.trim();
    if (valores.codigo_lector.trim()) filtro.codigo_lector = valores.codigo_lector.trim();
    if (valores.activo) filtro.activo = valores.activo === 'true';

    try {
      const [lista, becas, cafeterias, periodo] = await Promise.all([
        this.repo.listar(filtro),
        this.seguro(() => this.becas.listar(), [] as Beca[]),
        this.seguro(() => this.cafeteriasRepo.listar(), [] as Cafeteria[]),
        this.seguro(() => this.periodos.periodoActivo(), null),
      ]);
      const nombresCafeteria = new Map(cafeterias.map((c) => [c.id, c.nombre]));
      const becasPorEstudiante = new Map<number, Beca[]>();
      for (const beca of becas) {
        const actuales = becasPorEstudiante.get(beca.estudiante_id) ?? [];
        actuales.push(beca);
        becasPorEstudiante.set(beca.estudiante_id, actuales);
      }
      this.maxFaltas.set(periodo?.max_faltas ?? 6);

      const vistas = await Promise.all(
        lista.map(async (estudiante) => {
          const [faltas, rostros] = await Promise.all([
            this.seguro(
              () =>
                this.faltas.listar({
                  estudiante_id: estudiante.id,
                  periodo_id: periodo?.id,
                }),
              [] as FaltaOut[],
            ),
            this.seguro(() => this.rostros.porEstudiante(estudiante.id), [] as Rostro[]),
          ]);
          const becasAlumno = becasPorEstudiante.get(estudiante.id) ?? [];
          const beca = becasAlumno.find((b) => b.estatus === 'activa') ?? becasAlumno[0];
          return aAlumnoVista(estudiante, {
            cafeteria: beca
              ? (nombresCafeteria.get(beca.cafeteria_id) ?? `Cafetería ${beca.cafeteria_id}`)
              : '—',
            faltas: faltas.filter((f) => !f.anulada).length,
            rostro: rostros.length > 0,
          });
        }),
      );
      this.alumnos.set(vistas);
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.detail : 'No se pudo cargar el directorio.');
    } finally {
      this.cargando.set(false);
    }
  }

  protected limpiar(): void {
    this.filtros.reset({ matricula: '', codigo_lector: '', activo: '' });
    void this.cargar();
  }

  protected abrirAccion(tipo: AccionTipo, alumno: AlumnoVista, evento: Event): void {
    evento.stopPropagation();
    this.accion.set({ tipo, alumno });
    this.motivo.set('');
    this.codigo.set(alumno.codigoLector ?? '');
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

  protected actualizarCodigo(evento: Event): void {
    const entrada = evento.target as HTMLInputElement;
    const valor = normalizarCodigo(entrada.value);
    entrada.value = valor;
    this.codigo.set(valor);
  }

  protected async confirmarAccion(): Promise<void> {
    const accion = this.accion();
    if (!accion || this.accionEnviando()) return;
    this.accionError.set(null);

    if (accion.tipo === 'credencial' && this.codigo().length !== 10) {
      this.accionError.set(MENSAJES.alumnos.codigoInvalido);
      return;
    }
    if (accion.tipo === 'baja' && !this.motivo().trim()) {
      this.accionError.set(MENSAJES.alumnos.motivoRequerido);
      return;
    }

    this.accionEnviando.set(true);
    try {
      if (accion.tipo === 'baja') {
        await this.repo.darBaja(accion.alumno.id, { motivo: this.motivo().trim() });
        this.aviso.set(MENSAJES.alumnos.bajaOk);
      } else if (accion.tipo === 'reactivar') {
        await this.repo.reactivar(accion.alumno.id);
        this.aviso.set(MENSAJES.alumnos.reactivarOk);
      } else {
        await this.repo.registrarCredencial(accion.alumno.id, {
          codigo_lector: this.codigo(),
        });
        this.aviso.set(MENSAJES.alumnos.credencialOk);
      }
      this.accion.set(null);
      await this.cargar();
    } catch (e) {
      this.accionError.set(e instanceof ApiError ? e.detail : 'No se pudo completar la acción.');
    } finally {
      this.accionEnviando.set(false);
    }
  }

  protected exportar(): void {
    const filas = [
      ['Matrícula', 'Nombre', 'Carrera', 'Cafetería', 'Estado', 'Faltas', 'Rostro'],
      ...this.alumnos().map((a) => [
        a.matricula,
        a.nombre,
        a.carrera,
        a.cafeteria,
        a.estado,
        String(a.faltas),
        a.rostro ? 'Sí' : 'No',
      ]),
    ];
    const csv = filas
      .map((fila) => fila.map((valor) => `"${valor.replaceAll('"', '""')}"`).join(','))
      .join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = 'alumnos.csv';
    enlace.click();
    URL.revokeObjectURL(url);
  }

  protected tipoEstado(estado: string): TipoDistintivo {
    return estado === 'Activa' ? 'activa' : estado === 'Suspendida' ? 'suspendida' : 'neutro';
  }

  /** Tooltip de la acción de credencial: muestra el código si ya existe. */
  protected tituloCredencial(alumno: AlumnoVista): string {
    return alumno.codigoLector
      ? `${MENSAJES.alumnos.credencial}: ${alumno.codigoLector}`
      : MENSAJES.alumnos.credencialTitulo;
  }

  private async seguro<T>(fn: () => Promise<T>, respaldo: T): Promise<T> {
    try {
      return await fn();
    } catch {
      return respaldo;
    }
  }
}
