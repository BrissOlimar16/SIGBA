import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { BotonComponent } from '@compartido/interfaz/boton';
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
  FaltaOut,
  Periodo,
  PeriodoCafeteria,
} from '@nucleo/dominio';
import {
  ASISTENCIA_REPOSITORY,
  BECAS_REPOSITORY,
  CAFETERIAS_REPOSITORY,
  FALTAS_REPOSITORY,
  PERIODOS_REPOSITORY,
} from '@nucleo/repositorios';

const NOMBRE_SERVICIO: Record<number, string> = {
  1: 'Desayuno',
  2: 'Comida',
};

interface SerieDia {
  fecha: string;
  etiqueta: string;
  valor: number;
  porcentaje: number;
}

/** Reportes con datos reales agregados y exportación CSV / impresión del navegador. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-reportes-pagina',
  imports: [
    BotonComponent,
    IconoComponent,
    PanelComponent,
    TarjetaMetricaComponent,
    EstadoCargaComponent,
    EstadoErrorComponent,
  ],
  templateUrl: './reportes.pagina.html',
})
export class ReportesPagina {
  protected readonly MENSAJES = MENSAJES;
  private readonly periodosRepo = inject(PERIODOS_REPOSITORY);
  private readonly cafeteriasRepo = inject(CAFETERIAS_REPOSITORY);
  private readonly becasRepo = inject(BECAS_REPOSITORY);
  private readonly faltasRepo = inject(FALTAS_REPOSITORY);
  private readonly asistenciaRepo = inject(ASISTENCIA_REPOSITORY);

  protected readonly cargando = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly aviso = signal<string | null>(null);
  protected readonly periodos = signal<Periodo[]>([]);
  protected readonly cafeterias = signal<Cafeteria[]>([]);
  protected readonly becas = signal<Beca[]>([]);
  protected readonly faltas = signal<FaltaOut[]>([]);
  protected readonly asistencia = signal<Asistencia[]>([]);
  protected readonly cupos = signal<PeriodoCafeteria[]>([]);

  protected readonly periodoId = signal<number | null>(null);
  protected readonly cafeteriaId = signal<number | null>(null);
  protected readonly servicioId = signal<0 | 1 | 2>(0);

  private readonly becaPorId = computed(() => new Map(this.becas().map((b) => [b.id, b])));
  private readonly becasPeriodo = computed(() => this.becas());
  private readonly becasFiltradas = computed(() => {
    const cafeteria = this.cafeteriaId();
    return cafeteria
      ? this.becasPeriodo().filter((b) => b.cafeteria_id === cafeteria)
      : this.becasPeriodo();
  });
  private readonly faltasPeriodo = computed(() => {
    const cafeteria = this.cafeteriaId();
    return this.faltas().filter((f) => {
      const beca = this.becaPorId().get(f.beca_id);
      return !!beca && (!cafeteria || beca.cafeteria_id === cafeteria);
    });
  });
  private readonly asistenciaPeriodo = computed(() => {
    const cafeteria = this.cafeteriaId();
    const servicio = this.servicioId();
    return this.asistencia().filter((a) => {
      if (!this.becaPorId().get(a.beca_id)) return false;
      if (cafeteria && a.cafeteria_id !== cafeteria) return false;
      if (servicio && a.tipo_servicio_id !== servicio) return false;
      return true;
    });
  });

  protected readonly totalAsistencia = computed(() => this.asistenciaPeriodo().length);
  protected readonly becasActivas = computed(
    () =>
      this.becasFiltradas().filter((b) => b.estatus === 'activa' || b.estatus === 'pendiente_baja')
        .length,
  );
  protected readonly faltasVigentes = computed(
    () => this.faltasPeriodo().filter((f) => !f.anulada).length,
  );
  protected readonly faltasJustificadas = computed(
    () => this.faltasPeriodo().filter((f) => f.justificada && !f.anulada).length,
  );

  protected readonly metricas = computed<MetricaMaqueta[]>(() => [
    {
      etiqueta: MENSAJES.reportes.entregasPeriodo,
      valor: this.totalAsistencia().toLocaleString('es-MX'),
      detalle: `${this.becasActivas()} ${MENSAJES.reportes.becasActivas.toLowerCase()}`,
      icono: 'utensilios',
      tono: 'azul',
    },
    {
      etiqueta: MENSAJES.reportes.faltasRegistradas,
      valor: this.faltasVigentes().toLocaleString('es-MX'),
      detalle: `${this.faltasJustificadas()} justificadas`,
      icono: 'campana',
      tono: 'ambar',
    },
    {
      etiqueta: MENSAJES.reportes.becasActivas,
      valor: this.becasActivas().toLocaleString('es-MX'),
      detalle: MENSAJES.reportes.delPeriodo,
      icono: 'credencial',
      tono: 'verde',
    },
    {
      etiqueta: MENSAJES.reportes.intentosFallidos,
      valor: '—',
      detalle: MENSAJES.reportes.intentosPendiente,
      icono: 'incorrecto',
      tono: 'rojo',
    },
  ]);

  protected readonly serieDiaria = computed<SerieDia[]>(() => {
    const conteo = new Map<string, number>();
    for (const registro of this.asistenciaPeriodo()) {
      conteo.set(registro.fecha, (conteo.get(registro.fecha) ?? 0) + 1);
    }
    const dias: SerieDia[] = [];
    const hoy = new Date();
    for (let i = 6; i >= 0; i--) {
      const fecha = new Date(hoy);
      fecha.setDate(hoy.getDate() - i);
      const iso = fecha.toISOString().slice(0, 10);
      dias.push({
        fecha: iso,
        etiqueta: fecha.toLocaleDateString('es-MX', { weekday: 'short' }),
        valor: conteo.get(iso) ?? 0,
        porcentaje: 0,
      });
    }
    const maximo = Math.max(...dias.map((d) => d.valor), 1);
    return dias.map((d) => ({ ...d, porcentaje: Math.round((d.valor / maximo) * 100) }));
  });

  protected readonly nombreCafeteria = computed(() => {
    const mapa = new Map(this.cafeterias().map((c) => [c.id, c.nombre]));
    return (id: number) => mapa.get(id) ?? `Cafetería ${id}`;
  });

  protected readonly resumenCafeterias = computed(() => {
    const ocupados = new Map<number, number>();
    for (const beca of this.becasPeriodo()) {
      if (beca.estatus === 'activa' || beca.estatus === 'pendiente_baja')
        ocupados.set(beca.cafeteria_id, (ocupados.get(beca.cafeteria_id) ?? 0) + 1);
    }
    return this.cupos().map((cupo) => ({
      cafeteriaId: cupo.cafeteria_id,
      nombre: this.nombreCafeteria()(cupo.cafeteria_id),
      ocupados: ocupados.get(cupo.cafeteria_id) ?? 0,
      cupo: cupo.cupo,
    }));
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
      const id = this.periodoId() ?? periodos.find((p) => p.activo)?.id ?? periodos[0]?.id ?? null;
      this.periodoId.set(id);
      await this.cargarPeriodo();
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.detail : 'No se pudieron cargar los reportes.');
    } finally {
      this.cargando.set(false);
    }
  }

  private async cargarPeriodo(): Promise<void> {
    const id = this.periodoId();
    if (!id) {
      this.becas.set([]);
      this.faltas.set([]);
      this.asistencia.set([]);
      this.cupos.set([]);
      return;
    }
    const [becas, faltas, asistencia, cupos] = await Promise.all([
      this.becasRepo.listar({ periodo_id: id }),
      this.faltasRepo.listar({ periodo_id: id }),
      this.asistenciaRepo.listar(),
      this.periodosRepo.cafeterias(id),
    ]);
    this.becas.set(becas);
    this.faltas.set(faltas);
    this.asistencia.set(asistencia);
    this.cupos.set(cupos);
  }

  protected cambiarPeriodo(evento: Event): void {
    const id = Number((evento.target as HTMLSelectElement).value);
    this.periodoId.set(Number.isFinite(id) ? id : null);
    void this.aplicar();
  }

  protected cambiarCafeteria(evento: Event): void {
    const valor = (evento.target as HTMLSelectElement).value;
    this.cafeteriaId.set(valor ? Number(valor) : null);
  }

  protected cambiarServicio(evento: Event): void {
    const valor = Number((evento.target as HTMLSelectElement).value);
    this.servicioId.set(valor === 1 || valor === 2 ? valor : 0);
  }

  protected async aplicar(): Promise<void> {
    this.cargando.set(true);
    this.error.set(null);
    this.aviso.set(null);
    try {
      await this.cargarPeriodo();
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.detail : 'No se pudieron aplicar los filtros.');
    } finally {
      this.cargando.set(false);
    }
  }

  protected exportarCsv(): void {
    const filas: string[][] = [
      ['Reporte SIGBA'],
      ['Periodo', this.periodos().find((p) => p.id === this.periodoId())?.nombre ?? '—'],
      ['Cafetería', this.cafeteriaId() ? this.nombreCafeteria()(this.cafeteriaId()!) : 'Todas'],
      ['Servicio', this.servicioId() ? NOMBRE_SERVICIO[this.servicioId()] : 'Ambos'],
      [],
      ['Métrica', 'Valor'],
      ...this.metricas().map((m) => [m.etiqueta, m.valor]),
      [],
      ['Fecha', 'Entregas'],
      ...this.serieDiaria().map((d) => [d.fecha, String(d.valor)]),
    ];
    const csv = filas
      .map((fila) => fila.map((valor) => `"${valor.replaceAll('"', '""')}"`).join(','))
      .join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = 'reporte-sigba.csv';
    enlace.click();
    URL.revokeObjectURL(url);
    this.aviso.set(MENSAJES.reportes.exportado);
  }

  protected imprimir(): void {
    window.print();
  }
}
