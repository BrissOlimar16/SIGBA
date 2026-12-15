import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DistintivoEstadoComponent } from '@compartido/interfaz/distintivo-estado';
import { IconoComponent } from '@nucleo/iconos/icono';
import { PanelComponent } from '@compartido/interfaz/panel';
import { TarjetaMetricaComponent } from '@compartido/interfaz/tarjeta-metrica';
import { EstadoCargaComponent } from '@compartido/interfaz/estado-carga';
import { EstadoErrorComponent } from '@compartido/interfaz/estado-error';
import { MENSAJES } from '@nucleo/mensajes.es';
import { MetricaMaqueta } from '@nucleo/modelos';
import {
  ApiError,
  Asistencia,
  Beca,
  Cafeteria,
  EstudianteOut,
  FaltaOut,
  IntentoVerificacion,
  Periodo,
  PeriodoCafeteria,
} from '@nucleo/dominio';
import {
  ASISTENCIA_REPOSITORY,
  BECAS_REPOSITORY,
  CAFETERIAS_REPOSITORY,
  ESTUDIANTES_REPOSITORY,
  FALTAS_REPOSITORY,
  INTENTOS_REPOSITORY,
  PERIODOS_REPOSITORY,
} from '@nucleo/repositorios';

const NOMBRE_SERVICIO: Record<number, string> = {
  1: 'Desayuno',
  2: 'Comida',
};

interface EntregaCafeteria {
  cafeteriaId: number;
  nombre: string;
  count: number;
  total: number;
  color: string;
}

interface Incidencia {
  id: number;
  fecha: string;
  alumno: string;
  detalle: string;
}

/** Inicio con métricas reales agregadas del periodo activo. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-inicio-pagina',
  imports: [
    RouterLink,
    DistintivoEstadoComponent,
    IconoComponent,
    PanelComponent,
    TarjetaMetricaComponent,
    EstadoCargaComponent,
    EstadoErrorComponent,
  ],
  templateUrl: './inicio.pagina.html',
})
export class InicioPagina {
  protected readonly MENSAJES = MENSAJES;
  private readonly periodosRepo = inject(PERIODOS_REPOSITORY);
  private readonly cafeteriasRepo = inject(CAFETERIAS_REPOSITORY);
  private readonly becasRepo = inject(BECAS_REPOSITORY);
  private readonly faltasRepo = inject(FALTAS_REPOSITORY);
  private readonly estudiantesRepo = inject(ESTUDIANTES_REPOSITORY);
  private readonly asistenciaRepo = inject(ASISTENCIA_REPOSITORY);
  private readonly intentosRepo = inject(INTENTOS_REPOSITORY);

  protected readonly cargando = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly periodo = signal<Periodo | null>(null);
  protected readonly cafeterias = signal<Cafeteria[]>([]);
  protected readonly becas = signal<Beca[]>([]);
  protected readonly faltas = signal<FaltaOut[]>([]);
  protected readonly estudiantes = signal<EstudianteOut[]>([]);
  protected readonly asistencia = signal<Asistencia[]>([]);
  protected readonly intentos = signal<IntentoVerificacion[]>([]);
  protected readonly cupos = signal<PeriodoCafeteria[]>([]);
  protected readonly servicio = signal<1 | 2>(1);

  private readonly becaPorId = computed(() => new Map(this.becas().map((b) => [b.id, b])));
  private readonly estudiantePorId = computed(
    () => new Map(this.estudiantes().map((e) => [e.id, e])),
  );
  private readonly hoy = this.fechaIso(new Date());

  private readonly becasActivas = computed(() =>
    this.becas().filter((b) => b.estatus === 'activa' || b.estatus === 'pendiente_baja'),
  );
  private readonly faltasVigentes = computed(() => this.faltas().filter((f) => !f.anulada));
  private readonly asistenciaHoy = computed(() =>
    this.asistencia().filter((a) => a.fecha === this.hoy && this.becaPorId().has(a.beca_id)),
  );
  protected readonly intentosFallidosHoy = computed(
    () => this.intentos().filter((intento) => intento.resultado !== 'exitoso').length,
  );

  protected readonly alumnosRiesgo = computed(() => {
    const umbral = this.periodo()?.umbral_alerta ?? 5;
    const porEstudiante = new Map<number, number>();
    for (const falta of this.faltasVigentes()) {
      const beca = this.becaPorId().get(falta.beca_id);
      if (!beca) continue;
      porEstudiante.set(beca.estudiante_id, (porEstudiante.get(beca.estudiante_id) ?? 0) + 1);
    }
    return [...porEstudiante.values()].filter((total) => total >= umbral).length;
  });

  protected readonly bajasPendientes = computed(
    () => this.becas().filter((b) => b.estatus === 'pendiente_baja').length,
  );

  protected readonly metricas = computed<MetricaMaqueta[]>(() => [
    {
      etiqueta: MENSAJES.inicio.entregasHoy,
      valor: this.asistenciaHoy().length.toLocaleString('es-MX'),
      detalle: `${this.becasActivas().length} ${MENSAJES.inicio.becasActivas.toLowerCase()}`,
      icono: 'utensilios',
      tono: 'azul',
    },
    {
      etiqueta: MENSAJES.inicio.alumnosRiesgo,
      valor: this.alumnosRiesgo().toLocaleString('es-MX'),
      detalle: `umbral ${this.periodo()?.umbral_alerta ?? 5} faltas`,
      icono: 'campana',
      tono: 'ambar',
    },
    {
      etiqueta: MENSAJES.inicio.bajasPendientes,
      valor: this.bajasPendientes().toLocaleString('es-MX'),
      detalle: MENSAJES.inicio.requierenRevision,
      icono: 'usuarios',
      tono: 'rojo',
    },
    {
      etiqueta: MENSAJES.inicio.becasActivas,
      valor: this.becasActivas().length.toLocaleString('es-MX'),
      detalle: `${this.cupoTotal()} cupo`,
      icono: 'credencial',
      tono: 'verde',
    },
  ]);

  protected readonly entregas = computed<EntregaCafeteria[]>(() => {
    const servicio = this.servicio();
    return this.cafeterias()
      .filter((c) => c.activa)
      .map((cafeteria, indice) => {
        const total = this.becasActivas().filter((b) => b.cafeteria_id === cafeteria.id).length;
        const count = this.asistenciaHoy().filter(
          (a) => a.cafeteria_id === cafeteria.id && a.tipo_servicio_id === servicio,
        ).length;
        return {
          cafeteriaId: cafeteria.id,
          nombre: cafeteria.nombre,
          count,
          total,
          color: indice % 2 === 0 ? 'bg-primario' : 'bg-acento',
        };
      });
  });

  protected readonly resumen = computed(() => {
    const ocupados = new Map<number, number>();
    for (const beca of this.becasActivas()) {
      ocupados.set(beca.cafeteria_id, (ocupados.get(beca.cafeteria_id) ?? 0) + 1);
    }
    const totalCupo = this.cupoTotal();
    const totalOcupado = this.becasActivas().length;
    return {
      alumnosActivos: totalOcupado,
      ocupacion: totalCupo > 0 ? Math.round((totalOcupado / totalCupo) * 100) : 0,
      totalCupo,
      cafeterias: this.cupos().map((cupo) => ({
        cafeteriaId: cupo.cafeteria_id,
        nombre:
          this.cafeterias().find((c) => c.id === cupo.cafeteria_id)?.nombre ??
          `Cafetería ${cupo.cafeteria_id}`,
        ocupados: ocupados.get(cupo.cafeteria_id) ?? 0,
        cupo: cupo.cupo,
      })),
    };
  });

  protected readonly incidencias = computed<Incidencia[]>(() => {
    return [...this.faltasVigentes()]
      .sort((a, b) => b.fecha.localeCompare(a.fecha))
      .slice(0, 5)
      .map((falta) => {
        const beca = this.becaPorId().get(falta.beca_id);
        const estudiante = beca ? this.estudiantePorId().get(beca.estudiante_id) : undefined;
        return {
          id: falta.id,
          fecha: falta.fecha,
          alumno: estudiante
            ? `${estudiante.nombres} ${estudiante.apellidos}`.trim()
            : `Beca ${falta.beca_id}`,
          detalle: `${NOMBRE_SERVICIO[falta.tipo_servicio_id] ?? 'Servicio'} · Falta registrada`,
        };
      });
  });

  constructor() {
    void this.cargar();
  }

  async cargar(): Promise<void> {
    this.cargando.set(true);
    this.error.set(null);
    try {
      const [periodo, cafeterias, estudiantes, asistencia, intentos] = await Promise.all([
        this.periodosRepo.periodoActivo(),
        this.cafeteriasRepo.listar(true),
        this.estudiantesRepo.listar(),
        this.asistenciaRepo.listar({ fecha: this.hoy }),
        this.intentosRepo.listar({
          fecha_desde: this.hoy,
          fecha_hasta: this.hoy,
          limite: 500,
        }),
      ]);
      this.periodo.set(periodo);
      this.cafeterias.set(cafeterias);
      this.estudiantes.set(estudiantes);
      this.asistencia.set(asistencia);
      this.intentos.set(intentos);
      if (periodo) {
        const [becas, faltas, cupos] = await Promise.all([
          this.becasRepo.listar({ periodo_id: periodo.id }),
          this.faltasRepo.listar({ periodo_id: periodo.id }),
          this.periodosRepo.cafeterias(periodo.id),
        ]);
        this.becas.set(becas);
        this.faltas.set(faltas);
        this.cupos.set(cupos);
      } else {
        this.becas.set([]);
        this.faltas.set([]);
        this.cupos.set([]);
      }
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.detail : 'No se pudo cargar el inicio.');
    } finally {
      this.cargando.set(false);
    }
  }

  protected cambiarServicio(valor: 1 | 2): void {
    this.servicio.set(valor);
  }

  protected porcentaje(count: number, total: number): number {
    return total > 0 ? Math.round((count / total) * 100) : 0;
  }

  private cupoTotal(): number {
    return this.cupos().reduce((total, cupo) => total + cupo.cupo, 0);
  }

  private fechaIso(fecha: Date): string {
    const mes = String(fecha.getMonth() + 1).padStart(2, '0');
    const dia = String(fecha.getDate()).padStart(2, '0');
    return `${fecha.getFullYear()}-${mes}-${dia}`;
  }
}
