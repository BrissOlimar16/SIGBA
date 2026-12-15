import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { DistintivoEstadoComponent, TipoDistintivo } from '@compartido/interfaz/distintivo-estado';
import { EstadoCargaComponent } from '@compartido/interfaz/estado-carga';
import { EstadoErrorComponent } from '@compartido/interfaz/estado-error';
import { EstadoVacioComponent } from '@compartido/interfaz/estado-vacio';
import { PanelComponent } from '@compartido/interfaz/panel';
import { MENSAJES } from '@nucleo/mensajes.es';
import {
  ApiError,
  Cafeteria,
  EstudianteOut,
  IntentoVerificacion,
  ResultadoVerificacion,
} from '@nucleo/dominio';
import {
  CAFETERIAS_REPOSITORY,
  ESTUDIANTES_REPOSITORY,
  INTENTOS_REPOSITORY,
} from '@nucleo/repositorios';

const RESULTADOS: ResultadoVerificacion[] = ['fallido', 'no_encontrado', 'duplicado', 'exitoso'];

@Component({
  selector: 'app-casos-pagina',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DistintivoEstadoComponent,
    EstadoCargaComponent,
    EstadoErrorComponent,
    EstadoVacioComponent,
    PanelComponent,
  ],
  templateUrl: './casos.pagina.html',
})
export class CasosPagina {
  protected readonly MENSAJES = MENSAJES;
  protected readonly resultados = RESULTADOS;
  private readonly intentosRepo = inject(INTENTOS_REPOSITORY);
  private readonly estudiantesRepo = inject(ESTUDIANTES_REPOSITORY);
  private readonly cafeteriasRepo = inject(CAFETERIAS_REPOSITORY);

  protected readonly cargando = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly intentos = signal<IntentoVerificacion[]>([]);
  protected readonly estudiantes = signal<EstudianteOut[]>([]);
  protected readonly cafeterias = signal<Cafeteria[]>([]);
  protected readonly cafeteriaId = signal<number | null>(null);
  protected readonly resultado = signal<ResultadoVerificacion | ''>('');
  protected readonly fechaDesde = signal('');
  protected readonly fechaHasta = signal('');

  private readonly estudiantePorId = computed(
    () => new Map(this.estudiantes().map((e) => [e.id, e])),
  );
  private readonly cafeteriaPorId = computed(
    () => new Map(this.cafeterias().map((c) => [c.id, c.nombre])),
  );

  constructor() {
    void this.cargar();
  }

  async cargar(): Promise<void> {
    this.cargando.set(true);
    this.error.set(null);
    try {
      const [estudiantes, cafeterias] = await Promise.all([
        this.estudiantesRepo.listar(),
        this.cafeteriasRepo.listar(true),
      ]);
      this.estudiantes.set(estudiantes);
      this.cafeterias.set(cafeterias);
      await this.cargarIntentos();
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.detail : 'No se pudieron cargar los casos.');
    } finally {
      this.cargando.set(false);
    }
  }

  protected cambiarCafeteria(evento: Event): void {
    const valor = (evento.target as HTMLSelectElement).value;
    this.cafeteriaId.set(valor ? Number(valor) : null);
    void this.aplicar();
  }

  protected cambiarResultado(evento: Event): void {
    this.resultado.set((evento.target as HTMLSelectElement).value as ResultadoVerificacion | '');
    void this.aplicar();
  }

  protected cambiarFecha(tipo: 'desde' | 'hasta', evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    if (tipo === 'desde') this.fechaDesde.set(valor);
    else this.fechaHasta.set(valor);
    void this.aplicar();
  }

  protected async aplicar(): Promise<void> {
    this.cargando.set(true);
    this.error.set(null);
    try {
      await this.cargarIntentos();
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.detail : 'No se pudieron cargar los casos.');
    } finally {
      this.cargando.set(false);
    }
  }

  protected alumnoDe(intento: IntentoVerificacion): string {
    if (intento.estudiante_id === null) return MENSAJES.casos.noIdentificado;
    const estudiante = this.estudiantePorId().get(intento.estudiante_id);
    return estudiante
      ? `${estudiante.nombres} ${estudiante.apellidos}`.trim()
      : `Alumno ${intento.estudiante_id}`;
  }

  protected matriculaDe(intento: IntentoVerificacion): string {
    if (intento.estudiante_id === null) return '—';
    return this.estudiantePorId().get(intento.estudiante_id)?.matricula ?? '—';
  }

  protected cafeteriaDe(intento: IntentoVerificacion): string {
    return this.cafeteriaPorId().get(intento.cafeteria_id) ?? `Cafetería ${intento.cafeteria_id}`;
  }

  protected fecha(intento: IntentoVerificacion): string {
    return new Date(intento.fecha_hora).toLocaleString('es-MX', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  }

  protected similitud(intento: IntentoVerificacion): string {
    return intento.similitud === null ? '—' : `${Math.round(intento.similitud * 100)}%`;
  }

  protected tipoResultado(resultado: ResultadoVerificacion): TipoDistintivo {
    if (resultado === 'exitoso') return 'exito';
    if (resultado === 'duplicado') return 'informacion';
    if (resultado === 'no_encontrado') return 'advertencia';
    return 'error';
  }

  private async cargarIntentos(): Promise<void> {
    const filtros = {
      cafeteria_id: this.cafeteriaId() ?? undefined,
      resultado: this.resultado() || undefined,
      fecha_desde: this.fechaDesde() || undefined,
      fecha_hasta: this.fechaHasta() || undefined,
      limite: 200,
    };
    this.intentos.set(await this.intentosRepo.listar(filtros));
  }
}
