import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { toSignal } from '@angular/core/rxjs-interop';
import { startWith } from 'rxjs';
import { RouterLink } from '@angular/router';
import { BotonComponent } from '@compartido/interfaz/boton';
import { DistintivoEstadoComponent, TipoDistintivo } from '@compartido/interfaz/distintivo-estado';
import { IconoComponent } from '@nucleo/iconos/icono';
import { PanelComponent } from '@compartido/interfaz/panel';
import { MENSAJES } from '@nucleo/mensajes.es';
import { AlumnoVista } from '@nucleo/modelos';
import { aAlumnoVista } from '@nucleo/alumno-mapper';
import { ESTUDIANTES_REPOSITORY } from '@nucleo/repositorios';
import { ApiError } from '@nucleo/dominio';
import { EstadoCargaComponent } from '@compartido/interfaz/estado-carga';
import { EstadoVacioComponent } from '@compartido/interfaz/estado-vacio';
import { EstadoErrorComponent } from '@compartido/interfaz/estado-error';

interface FiltrosAlumno {
  consulta: string;
  estado: string;
  cafeteria: string;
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

  protected readonly filtros = this.fb.nonNullable.group<FiltrosAlumno>({
    consulta: '',
    estado: '',
    cafeteria: '',
  });
  protected readonly cafeterias = ['Cafetería 1', 'Cafetería 2'];
  protected readonly estados = ['Activa', 'Suspendida'];

  protected readonly cargando = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly alumnos = signal<AlumnoVista[]>([]);

  protected readonly filtrosValue = toSignal(
    this.filtros.valueChanges.pipe(startWith(this.filtros.getRawValue())),
    { initialValue: this.filtros.getRawValue() },
  );

  protected readonly visibles = computed(() => {
    const f = this.filtrosValue();
    const texto = (f.consulta ?? '').trim().toLowerCase();
    const estado = f.estado ?? '';
    const cafeteria = f.cafeteria ?? '';
    return this.alumnos().filter((a) => {
      const coincideTexto = `${a.nombre} ${a.matricula} ${a.carrera}`.toLowerCase().includes(texto);
      return (
        coincideTexto &&
        (!estado || a.estado === estado) &&
        (!cafeteria || a.cafeteria === cafeteria)
      );
    });
  });

  constructor() {
    void this.cargar();
  }

  async cargar(): Promise<void> {
    this.cargando.set(true);
    this.error.set(null);
    try {
      const lista = await this.repo.listar({});
      this.alumnos.set(lista.map((e) => aAlumnoVista(e)));
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.detail : 'No se pudo cargar el directorio.');
    } finally {
      this.cargando.set(false);
    }
  }

  protected tipoEstado(estado: string): TipoDistintivo {
    return estado === 'Activa' ? 'activa' : estado === 'Suspendida' ? 'suspendida' : 'neutro';
  }
}
