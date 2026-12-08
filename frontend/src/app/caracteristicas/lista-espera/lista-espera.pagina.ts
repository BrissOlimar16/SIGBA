import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { BotonComponent } from '@compartido/interfaz/boton';
import { DistintivoEstadoComponent } from '@compartido/interfaz/distintivo-estado';
import { PanelComponent } from '@compartido/interfaz/panel';
import { MENSAJES } from '@nucleo/mensajes.es';
import {
  CAFETERIAS_REPOSITORY,
  LISTA_ESPERA_REPOSITORY,
  PERIODOS_REPOSITORY,
} from '@nucleo/repositorios';
import { ApiError, Cafeteria, EstatusLista, ListaEspera, Periodo } from '@nucleo/dominio';
import { EstadoCargaComponent } from '@compartido/interfaz/estado-carga';
import { EstadoVacioComponent } from '@compartido/interfaz/estado-vacio';

interface BorradorLista {
  posicion: number;
  estatus: EstatusLista;
}

@Component({
  selector: 'app-lista-espera-pagina',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    BotonComponent,
    DistintivoEstadoComponent,
    PanelComponent,
    EstadoCargaComponent,
    EstadoVacioComponent,
  ],
  templateUrl: './lista-espera.pagina.html',
})
export class ListaEsperaPagina {
  protected readonly MENSAJES = MENSAJES;
  private readonly fb = inject(FormBuilder);
  private readonly repo = inject(LISTA_ESPERA_REPOSITORY);
  private readonly periodosRepo = inject(PERIODOS_REPOSITORY);
  private readonly cafeteriasRepo = inject(CAFETERIAS_REPOSITORY);

  protected readonly cargando = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly aviso = signal<string | null>(null);
  protected readonly periodos = signal<Periodo[]>([]);
  protected readonly cafeterias = signal<Cafeteria[]>([]);
  protected readonly seleccionado = signal<number | null>(null);
  protected readonly entradas = signal<ListaEspera[]>([]);
  protected readonly borradores = signal<Record<number, BorradorLista>>({});
  protected readonly cafeteriasElegidas = signal<Record<number, number>>({});
  protected readonly actualizando = signal<number | null>(null);
  protected readonly promoviendo = signal<number | null>(null);
  protected readonly creando = signal(false);

  protected readonly estatus: EstatusLista[] = ['esperando', 'promovido', 'descartado'];

  protected readonly form = this.fb.nonNullable.group({
    nombres: ['', [Validators.required, Validators.maxLength(200)]],
    apellidos: ['', [Validators.maxLength(200)]],
    matricula: ['', [Validators.maxLength(40)]],
    contacto: ['', [Validators.maxLength(200)]],
    posicion: [''],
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
        this.cafeteriasRepo.listar(),
      ]);
      this.periodos.set(periodos);
      this.cafeterias.set(cafeterias);
      const id =
        this.seleccionado() ?? periodos.find((p) => p.activo)?.id ?? periodos[0]?.id ?? null;
      await this.seleccionar(id);
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.detail : 'No se pudo cargar la lista de espera.');
    } finally {
      this.cargando.set(false);
    }
  }

  protected async seleccionar(id: number | null): Promise<void> {
    this.seleccionado.set(id);
    this.aviso.set(null);
    if (!id) {
      this.entradas.set([]);
      return;
    }
    this.cargando.set(true);
    try {
      this.entradas.set(await this.repo.listar(id));
      this.borradores.set({});
      this.cafeteriasElegidas.set({});
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.detail : 'No se pudo cargar la lista de espera.');
    } finally {
      this.cargando.set(false);
    }
  }

  protected cambiarPeriodo(evento: Event): void {
    const id = Number((evento.target as HTMLSelectElement).value);
    void this.seleccionar(Number.isFinite(id) ? id : null);
  }

  protected borrador(entrada: ListaEspera): BorradorLista {
    return (
      this.borradores()[entrada.id] ?? { posicion: entrada.posicion, estatus: entrada.estatus }
    );
  }

  protected cambiarPosicion(entrada: ListaEspera, evento: Event): void {
    const valor = Number((evento.target as HTMLInputElement).value);
    this.actualizarBorrador(entrada, {
      posicion: Number.isFinite(valor) ? Math.max(1, valor) : entrada.posicion,
    });
  }

  protected cambiarEstatus(entrada: ListaEspera, evento: Event): void {
    const estatus = (evento.target as HTMLSelectElement).value as EstatusLista;
    this.actualizarBorrador(entrada, { estatus });
  }

  protected async guardar(entrada: ListaEspera): Promise<void> {
    const borrador = this.borrador(entrada);
    this.actualizando.set(entrada.id);
    this.error.set(null);
    this.aviso.set(null);
    try {
      const actualizada = await this.repo.actualizar(entrada.id, {
        posicion: borrador.posicion,
        estatus: borrador.estatus,
      });
      this.entradas.update((lista) =>
        lista
          .map((e) => (e.id === actualizada.id ? actualizada : e))
          .sort((a, b) => a.posicion - b.posicion),
      );
      this.borradores.update((actual) => {
        const copia = { ...actual };
        delete copia[entrada.id];
        return copia;
      });
      this.aviso.set(MENSAJES.listaEspera.actualizado);
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.detail : 'No se pudo actualizar la solicitud.');
    } finally {
      this.actualizando.set(null);
    }
  }

  protected cafeteriaElegida(entrada: ListaEspera): number | null {
    return this.cafeteriasElegidas()[entrada.id] ?? this.cafeterias()[0]?.id ?? null;
  }

  protected cambiarCafeteria(entrada: ListaEspera, evento: Event): void {
    const valor = Number((evento.target as HTMLSelectElement).value);
    if (!Number.isFinite(valor) || valor <= 0) return;
    this.cafeteriasElegidas.update((mapa) => ({ ...mapa, [entrada.id]: valor }));
  }

  protected async promover(entrada: ListaEspera): Promise<void> {
    if (entrada.estatus !== 'esperando' || this.promoviendo() !== null) return;
    const cafeteriaId = this.cafeteriaElegida(entrada);
    this.error.set(null);
    this.aviso.set(null);
    if (!cafeteriaId) {
      this.error.set(MENSAJES.listaEspera.seleccionaCafeteria);
      return;
    }
    const periodoId = this.seleccionado();
    this.promoviendo.set(entrada.id);
    try {
      await this.repo.promover(entrada.id, cafeteriaId);
      if (periodoId) await this.seleccionar(periodoId);
      this.aviso.set(MENSAJES.listaEspera.promovida);
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.detail : 'No se pudo promover la entrada.');
    } finally {
      this.promoviendo.set(null);
    }
  }

  protected async crear(): Promise<void> {
    const id = this.seleccionado();
    if (!id || this.form.invalid || this.creando()) {
      this.form.markAllAsTouched();
      return;
    }
    this.creando.set(true);
    this.error.set(null);
    this.aviso.set(null);
    const v = this.form.getRawValue();
    try {
      await this.repo.crear({
        periodo_id: id,
        nombres: v.nombres,
        apellidos: v.apellidos || undefined,
        matricula: v.matricula || null,
        contacto: v.contacto || null,
        posicion: Number(v.posicion) || undefined,
      });
      this.form.reset({
        nombres: '',
        apellidos: '',
        matricula: '',
        contacto: '',
        posicion: '',
      });
      this.aviso.set(MENSAJES.listaEspera.creada);
      await this.seleccionar(id);
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.detail : 'No se pudo agregar la solicitud.');
    } finally {
      this.creando.set(false);
    }
  }

  private actualizarBorrador(entrada: ListaEspera, cambio: Partial<BorradorLista>): void {
    const actual = this.borrador(entrada);
    this.borradores.update((mapa) => ({
      ...mapa,
      [entrada.id]: { ...actual, ...cambio },
    }));
  }
}
