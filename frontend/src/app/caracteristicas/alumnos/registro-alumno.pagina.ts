import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { BotonComponent } from '@compartido/interfaz/boton';
import { IconoComponent } from '@nucleo/iconos/icono';
import { PanelComponent } from '@compartido/interfaz/panel';
import { MENSAJES } from '@nucleo/mensajes.es';
import {
  CAFETERIAS_REPOSITORY,
  ESTUDIANTES_REPOSITORY,
  PERIODOS_REPOSITORY,
} from '@nucleo/repositorios';
import { ApiError, Cafeteria, EstudianteExternoOut, Periodo } from '@nucleo/dominio';
import { esEnter, normalizarCodigo } from '@nucleo/teclado/codigo';

@Component({
  selector: 'app-registro-alumno-pagina',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, ReactiveFormsModule, BotonComponent, IconoComponent, PanelComponent],
  templateUrl: './registro-alumno.pagina.html',
})
export class RegistroAlumnoPagina {
  protected readonly MENSAJES = MENSAJES;
  private readonly fb = inject(FormBuilder);
  private readonly repo = inject(ESTUDIANTES_REPOSITORY);
  private readonly periodosRepo = inject(PERIODOS_REPOSITORY);
  private readonly cafeteriasRepo = inject(CAFETERIAS_REPOSITORY);
  private readonly router = inject(Router);

  protected readonly pasos = [
    MENSAJES.registro.credencial,
    MENSAJES.registro.datos,
    MENSAJES.registro.resumen,
  ];
  protected readonly pasoActivo = signal(0);
  protected readonly enviando = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly guardado = signal(false);
  protected readonly alumnoId = signal<number | null>(null);
  protected readonly mensajeResultado = signal<string | null>(null);
  protected readonly enListaEspera = signal(false);
  protected readonly pasando = signal(false);
  protected readonly buscandoRfid = signal(false);
  protected readonly verificadoExterno = signal(false);
  protected readonly errorRfid = signal<string | null>(null);

  protected readonly periodoActivo = signal<Periodo | null>(null);
  protected readonly cafeterias = signal<Cafeteria[]>([]);
  protected readonly cargandoCatalogos = signal(false);

  protected readonly mostrarExternos = signal(false);
  protected readonly consultaExterna = signal('');
  protected readonly externos = signal<EstudianteExternoOut[]>([]);
  protected readonly buscandoExternos = signal(false);
  protected readonly importando = signal<string | null>(null);
  protected readonly errorExterno = signal<string | null>(null);

  private readonly cdr = inject(ChangeDetectorRef);
  private readonly matricula = viewChild<ElementRef<HTMLInputElement>>('matricula');

  protected readonly form = this.fb.nonNullable.group({
    codigo_lector: ['', [Validators.pattern(/^\d{10}$/)]],
    matricula: ['', [Validators.required, Validators.maxLength(40)]],
    nombres: ['', [Validators.required, Validators.maxLength(200)]],
    apellidos: ['', [Validators.maxLength(200)]],
    carrera_codigo: ['', [Validators.maxLength(20)]],
    carrera_nombre: ['', [Validators.maxLength(160)]],
    contacto: ['', [Validators.maxLength(200)]],
    periodo_id: [0, [Validators.required, Validators.min(1)]],
    cafeteria_id: [0, [Validators.required, Validators.min(1)]],
  });

  constructor() {
    void this.cargarCatalogos();
  }

  protected avanzar(): void {
    this.pasoActivo.update((v) => Math.min(v + 1, this.pasos.length - 1));
  }

  protected retroceder(): void {
    this.pasoActivo.update((v) => Math.max(v - 1, 0));
  }

  protected sinCredencial(): void {
    this.verificadoExterno.set(false);
    this.errorRfid.set(null);
    this.avanzar();
    this.focusMatricula();
  }

  /** Enter del lector: valida RFID en el padrón y avanza al formulario. */
  protected async alEnterCodigo(evento: Event): Promise<void> {
    if (!esEnter(evento as KeyboardEvent)) return;
    evento.preventDefault();
    if (this.pasando() || this.buscandoRfid() || this.pasoActivo() !== 0) return;

    const control = this.form.controls.codigo_lector;
    const codigo = normalizarCodigo(control.value);
    control.setValue(codigo, { emitEvent: false });
    if (codigo.length !== 10) {
      control.markAsTouched();
      return;
    }

    this.pasando.set(true);
    this.buscandoRfid.set(true);
    this.errorRfid.set(null);
    this.verificadoExterno.set(false);
    try {
      const resultados = await this.repo.buscarExternos({ rfid: codigo, limite: 2 });
      if (resultados.length > 1) {
        this.errorRfid.set(MENSAJES.registro.rfidDuplicado);
        return;
      }
      if (resultados.length === 1) {
        this.aplicarExterno(resultados[0], true);
      } else {
        this.errorRfid.set(MENSAJES.registro.sinCoincidencia);
      }
      this.avanzar();
      this.focusMatricula();
    } catch (e) {
      if (e instanceof ApiError && e.status === 503) {
        this.errorRfid.set(MENSAJES.registro.rfidNoDisponible);
      } else if (e instanceof ApiError && e.status === 409) {
        this.errorRfid.set(e.detail || MENSAJES.registro.rfidConflicto);
      } else {
        this.errorRfid.set(MENSAJES.registro.rfidNoDisponible);
      }
    } finally {
      this.buscandoRfid.set(false);
      this.pasando.set(false);
    }
  }

  protected continuarDatos(): void {
    const requeridos = [
      this.form.controls.matricula,
      this.form.controls.nombres,
      this.form.controls.periodo_id,
      this.form.controls.cafeteria_id,
    ];
    for (const control of requeridos) control.markAsTouched();
    if (this.form.invalid) return;
    this.avanzar();
  }

  protected alternarExternos(): void {
    this.mostrarExternos.update((v) => !v);
    this.errorExterno.set(null);
  }

  protected actualizarConsultaExterna(evento: Event): void {
    this.consultaExterna.set((evento.target as HTMLInputElement).value);
  }

  protected async buscarExternos(): Promise<void> {
    const consulta = this.consultaExterna().trim();
    if (!consulta || this.buscandoExternos()) return;
    this.buscandoExternos.set(true);
    this.errorExterno.set(null);
    try {
      const soloDigitos = /^\d+$/.test(consulta);
      const resultados = await this.repo.buscarExternos(
        soloDigitos
          ? consulta.length === 10
            ? { rfid: consulta, limite: 200 }
            : { matricula: consulta }
          : { nombres: consulta },
      );
      this.externos.set(resultados);
    } catch (e) {
      this.errorExterno.set(
        e instanceof ApiError ? e.detail : 'No se pudo consultar el padrón universitario.',
      );
    } finally {
      this.buscandoExternos.set(false);
    }
  }

  protected usarExterno(externo: EstudianteExternoOut): void {
    this.aplicarExterno(externo, true);
    this.mostrarExternos.set(false);
    this.errorRfid.set(null);
    this.pasoActivo.set(1);
    this.focusMatricula();
  }

  protected async importarExterno(externo: EstudianteExternoOut): Promise<void> {
    if (this.importando()) return;
    this.importando.set(externo.matricula);
    this.errorExterno.set(null);
    try {
      const creado = await this.repo.importar(externo.matricula);
      await this.router.navigate(['/admin/alumnos', creado.id]);
    } catch (e) {
      this.errorExterno.set(e instanceof ApiError ? e.detail : 'No se pudo importar el alumno.');
    } finally {
      this.importando.set(null);
    }
  }

  protected nombreCafeteriaSeleccionada(): string {
    const id = Number(this.form.controls.cafeteria_id.value);
    return this.cafeterias().find((c) => c.id === id)?.nombre ?? '—';
  }

  protected async guardar(): Promise<void> {
    if (this.enviando() || this.guardado()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.enviando.set(true);
    this.error.set(null);
    const v = this.form.getRawValue();
    try {
      const creado = await this.repo.registrar({
        matricula: v.matricula,
        nombres: v.nombres,
        apellidos: v.apellidos || undefined,
        carrera_codigo: v.carrera_codigo || null,
        carrera_nombre: v.carrera_nombre || null,
        contacto: v.contacto || null,
        codigo_lector: v.codigo_lector || null,
        periodo_id: Number(v.periodo_id),
        cafeteria_id: Number(v.cafeteria_id),
        verificado_externo: this.verificadoExterno(),
      });
      this.alumnoId.set(creado.estudiante.id);
      this.enListaEspera.set(creado.lista_espera_id !== null);
      this.mensajeResultado.set(creado.mensaje);
      this.guardado.set(true);
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.detail : 'No se pudo registrar.');
    } finally {
      this.enviando.set(false);
    }
  }

  private aplicarExterno(externo: EstudianteExternoOut, verificado: boolean): void {
    this.form.patchValue({
      matricula: externo.matricula,
      nombres: externo.nombres || this.form.controls.nombres.value,
      carrera_codigo: externo.licenciatura_codigo ?? '',
      carrera_nombre: externo.carrera_nombre ?? externo.licenciatura_codigo ?? '',
    });
    this.verificadoExterno.set(verificado);
  }

  private async cargarCatalogos(): Promise<void> {
    this.cargandoCatalogos.set(true);
    try {
      const [periodo, cafeterias] = await Promise.all([
        this.periodosRepo.periodoActivo(),
        this.cafeteriasRepo.listar(true),
      ]);
      this.periodoActivo.set(periodo);
      this.cafeterias.set(cafeterias);
      if (periodo) this.form.controls.periodo_id.setValue(periodo.id);
      if (cafeterias.length > 0) this.form.controls.cafeteria_id.setValue(cafeterias[0].id);
    } catch {
      this.error.set('No se pudieron cargar periodos y cafeterías.');
    } finally {
      this.cargandoCatalogos.set(false);
    }
  }

  private focusMatricula(): void {
    this.cdr.detectChanges();
    this.matricula()?.nativeElement.focus();
  }
}
