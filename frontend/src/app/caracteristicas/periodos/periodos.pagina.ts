import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { BotonComponent } from '@compartido/interfaz/boton';
import { DistintivoEstadoComponent } from '@compartido/interfaz/distintivo-estado';
import { PanelComponent } from '@compartido/interfaz/panel';
import { MENSAJES } from '@nucleo/mensajes.es';
import { BECAS_REPOSITORY, CAFETERIAS_REPOSITORY, PERIODOS_REPOSITORY } from '@nucleo/repositorios';
import { ApiError, Beca, Cafeteria, Parcial, Periodo, PeriodoCafeteria } from '@nucleo/dominio';
import { EstadoCargaComponent } from '@compartido/interfaz/estado-carga';
import { EstadoErrorComponent } from '@compartido/interfaz/estado-error';
import { AuthService } from '@nucleo/auth';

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
  private readonly auth = inject(AuthService);

  protected readonly cargando = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly aviso = signal<string | null>(null);
  protected readonly periodos = signal<Periodo[]>([]);
  protected readonly seleccionado = signal<number | null>(null);
  protected readonly cafeterias = signal<Cafeteria[]>([]);
  protected readonly cupos = signal<PeriodoCafeteria[]>([]);
  protected readonly parciales = signal<Parcial[]>([]);
  protected readonly becas = signal<Beca[]>([]);
  protected readonly borradores = signal<Record<number, number>>({});
  protected readonly guardando = signal<number | null>(null);
  protected readonly nombre = signal('');
  protected readonly fechaInicio = signal('');
  protected readonly fechaFin = signal('');
  protected readonly maxFaltas = signal(6);
  protected readonly umbral = signal(5);
  protected readonly guardandoPeriodo = signal(false);
  protected readonly nuevoNombre = signal('');
  protected readonly nuevoInicio = signal('');
  protected readonly nuevoFin = signal('');
  protected readonly nuevoMaxFaltas = signal(6);
  protected readonly nuevoUmbral = signal(5);
  protected readonly creando = signal(false);
  protected readonly activando = signal(false);
  protected readonly cerrando = signal(false);
  protected readonly parcialNumero = signal(1);
  protected readonly parcialInicio = signal('');
  protected readonly parcialFin = signal('');
  protected readonly guardandoParcial = signal(false);
  protected readonly editandoParcial = signal<number | null>(null);
  protected readonly borradorParcial = signal<{ numero: number; fecha_inicio: string; fecha_fin: string } | null>(null);
  protected readonly esSuperadmin = this.auth.esSuperadmin;

  protected readonly periodo = computed(
    () => this.periodos().find((p) => p.id === this.seleccionado()) ?? null,
  );
  protected readonly cerrado = computed(() => !!this.periodo()?.cerrado_en);
  protected readonly estadoPeriodo = computed(() => {
    const p = this.periodo();
    if (!p) return '';
    if (p.activo) return this.MENSAJES.periodos.activo;
    if (p.cerrado_en) return this.MENSAJES.periodos.cerrado;
    return this.MENSAJES.periodos.borrador;
  });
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
    this.editandoParcial.set(null);
    this.borradorParcial.set(null);
    if (!id) {
      this.cupos.set([]);
      this.parciales.set([]);
      this.becas.set([]);
      return;
    }
    this.cargando.set(true);
    try {
      const [cupos, becas, parciales] = await Promise.all([
        this.periodosRepo.cafeterias(id),
        this.becasRepo.listar({ periodo_id: id }),
        this.periodosRepo.parciales(id),
      ]);
      this.cupos.set(cupos);
      this.becas.set(becas);
      this.parciales.set(parciales);
      this.borradores.set({});
      const periodo = this.periodos().find((p) => p.id === id);
      if (periodo) {
        this.nombre.set(periodo.nombre);
        this.fechaInicio.set(periodo.fecha_inicio);
        this.fechaFin.set(periodo.fecha_fin);
        this.maxFaltas.set(periodo.max_faltas);
        this.umbral.set(periodo.umbral_alerta);
      }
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

  protected actualizarNumero(evento: Event): void {
    const valor = (evento.target as HTMLInputElement).valueAsNumber;
    this.maxFaltas.set(Number.isFinite(valor) ? valor : 1);
  }

  protected actualizarUmbral(evento: Event): void {
    const valor = (evento.target as HTMLInputElement).valueAsNumber;
    this.umbral.set(Number.isFinite(valor) ? valor : 1);
  }

  protected valorCupo(cupo: PeriodoCafeteria): number {
    return this.borradores()[cupo.cafeteria_id] ?? cupo.cupo;
  }

  protected async crearPeriodo(): Promise<void> {
    if (this.creando()) return;
    if (!this.nuevoNombre().trim() || !this.nuevoInicio() || !this.nuevoFin()) {
      this.error.set('Completa nombre y fechas del periodo.');
      return;
    }
    this.creando.set(true);
    this.error.set(null);
    this.aviso.set(null);
    try {
      const periodo = await this.periodosRepo.crear({
        nombre: this.nuevoNombre().trim(),
        fecha_inicio: this.nuevoInicio(),
        fecha_fin: this.nuevoFin(),
        max_faltas: this.nuevoMaxFaltas(),
        umbral_alerta: this.nuevoUmbral(),
      });
      this.periodos.update((lista) => [periodo, ...lista].sort((a, b) => b.fecha_inicio.localeCompare(a.fecha_inicio)));
      this.nuevoNombre.set('');
      this.nuevoInicio.set('');
      this.nuevoFin.set('');
      this.nuevoMaxFaltas.set(6);
      this.nuevoUmbral.set(5);
      this.aviso.set(MENSAJES.periodos.creado);
      await this.seleccionar(periodo.id);
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.detail : 'No se pudo crear el periodo.');
    } finally {
      this.creando.set(false);
    }
  }

  protected async guardarPeriodo(): Promise<void> {
    const id = this.seleccionado();
    const periodo = this.periodo();
    if (!id || !periodo || this.guardandoPeriodo() || this.cerrado()) return;
    if (this.fechaInicio() > this.fechaFin()) {
      this.error.set('La fecha de inicio no puede ser posterior a la fecha fin.');
      return;
    }
    if (this.umbral() > this.maxFaltas()) {
      this.error.set('El umbral de alerta no puede superar el máximo de faltas.');
      return;
    }
    this.guardandoPeriodo.set(true);
    this.error.set(null);
    this.aviso.set(null);
    try {
      const actualizado = await this.periodosRepo.actualizar(id, {
        nombre: this.nombre().trim(),
        fecha_inicio: this.fechaInicio(),
        fecha_fin: this.fechaFin(),
        max_faltas: this.maxFaltas(),
        umbral_alerta: this.umbral(),
      });
      this.periodos.update((lista) => lista.map((p) => (p.id === actualizado.id ? actualizado : p)));
      this.aviso.set(MENSAJES.periodos.periodoActualizado);
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.detail : 'No se pudo actualizar el periodo.');
    } finally {
      this.guardandoPeriodo.set(false);
    }
  }

  protected async activarPeriodo(): Promise<void> {
    const id = this.seleccionado();
    if (!id || this.activando() || !this.esSuperadmin()) return;
    if (!window.confirm(MENSAJES.periodos.activarConfirmacion)) return;
    this.activando.set(true);
    this.error.set(null);
    this.aviso.set(null);
    try {
      const resultado = await this.periodosRepo.activar(id);
      await this.cargar();
      await this.seleccionar(resultado.periodo.id);
      const cierre = resultado.cierre_anterior;
      this.aviso.set(
        cierre
          ? `${MENSAJES.periodos.activado} ${MENSAJES.periodos.resumenCierre}: ${cierre.becas_finalizadas} becas finalizadas, ${cierre.alertas_atendidas} alertas atendidas, ${cierre.lista_espera_descartada} en lista de espera descartados.`
          : MENSAJES.periodos.activado,
      );
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.detail : 'No se pudo activar el periodo.');
    } finally {
      this.activando.set(false);
    }
  }

  protected async cerrarPeriodo(): Promise<void> {
    const id = this.seleccionado();
    if (!id || this.cerrando() || !this.esSuperadmin()) return;
    if (!window.confirm(MENSAJES.periodos.cerrarConfirmacion)) return;
    this.cerrando.set(true);
    this.error.set(null);
    this.aviso.set(null);
    try {
      const resumen = await this.periodosRepo.cerrar(id);
      await this.cargar();
      await this.seleccionar(id);
      this.aviso.set(
        `${MENSAJES.periodos.periodoCerrado} ${MENSAJES.periodos.becasFinalizadas}: ${resumen.becas_finalizadas}. ${MENSAJES.periodos.alertasAtendidas}: ${resumen.alertas_atendidas}. ${MENSAJES.periodos.listaEsperaDescartada}: ${resumen.lista_espera_descartada}.`,
      );
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.detail : 'No se pudo cerrar el periodo.');
    } finally {
      this.cerrando.set(false);
    }
  }

  protected async crearParcial(): Promise<void> {
    const id = this.seleccionado();
    if (!id || this.guardandoParcial() || this.cerrado()) return;
    this.guardandoParcial.set(true);
    this.error.set(null);
    this.aviso.set(null);
    try {
      const parcial = await this.periodosRepo.crearParcial(id, {
        numero: this.parcialNumero(),
        fecha_inicio: this.parcialInicio(),
        fecha_fin: this.parcialFin(),
      });
      this.parciales.update((lista) => [...lista, parcial].sort((a, b) => a.numero - b.numero));
      this.parcialInicio.set('');
      this.parcialFin.set('');
      this.aviso.set(MENSAJES.periodos.parcialCreado);
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.detail : 'No se pudo crear el parcial.');
    } finally {
      this.guardandoParcial.set(false);
    }
  }

  protected editarParcial(parcial: Parcial): void {
    this.editandoParcial.set(parcial.id);
    this.borradorParcial.set({
      numero: parcial.numero,
      fecha_inicio: parcial.fecha_inicio,
      fecha_fin: parcial.fecha_fin,
    });
  }

  protected cancelarEdicionParcial(): void {
    this.editandoParcial.set(null);
    this.borradorParcial.set(null);
  }

  protected cambiarBorradorParcial(campo: 'numero' | 'fecha_inicio' | 'fecha_fin', evento: Event): void {
    const actual = this.borradorParcial();
    if (!actual) return;
    const valor = (evento.target as HTMLInputElement).value;
    this.borradorParcial.set({
      ...actual,
      [campo]: campo === 'numero' ? Number(valor) : valor,
    });
  }

  protected async guardarParcial(parcial: Parcial): Promise<void> {
    const id = this.seleccionado();
    const borrador = this.borradorParcial();
    if (!id || !borrador || this.guardandoParcial()) return;
    this.guardandoParcial.set(true);
    this.error.set(null);
    this.aviso.set(null);
    try {
      const actualizado = await this.periodosRepo.actualizarParcial(id, parcial.id, borrador);
      this.parciales.update((lista) => lista.map((p) => (p.id === actualizado.id ? actualizado : p)).sort((a, b) => a.numero - b.numero));
      this.editandoParcial.set(null);
      this.borradorParcial.set(null);
      this.aviso.set(MENSAJES.periodos.parcialActualizado);
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.detail : 'No se pudo actualizar el parcial.');
    } finally {
      this.guardandoParcial.set(false);
    }
  }

  protected async eliminarParcial(parcial: Parcial): Promise<void> {
    const id = this.seleccionado();
    if (!id || this.guardandoParcial()) return;
    if (!window.confirm(MENSAJES.periodos.confirmarEliminarParcial)) return;
    this.guardandoParcial.set(true);
    this.error.set(null);
    this.aviso.set(null);
    try {
      await this.periodosRepo.eliminarParcial(id, parcial.id);
      this.parciales.update((lista) => lista.filter((p) => p.id !== parcial.id));
      this.aviso.set(MENSAJES.periodos.parcialEliminado);
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.detail : 'No se pudo eliminar el parcial.');
    } finally {
      this.guardandoParcial.set(false);
    }
  }

  protected async guardar(cupo: PeriodoCafeteria): Promise<void> {
    const id = this.seleccionado();
    if (!id || this.guardando() !== null || this.cerrado()) return;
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
