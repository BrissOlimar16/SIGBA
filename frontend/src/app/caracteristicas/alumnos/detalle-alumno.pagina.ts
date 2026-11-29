import { ChangeDetectionStrategy, Component, inject, input, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BotonComponent } from '@compartido/interfaz/boton';
import { DistintivoEstadoComponent } from '@compartido/interfaz/distintivo-estado';
import { IconoComponent } from '@nucleo/iconos/icono';
import { PanelComponent } from '@compartido/interfaz/panel';
import { MENSAJES } from '@nucleo/mensajes.es';
import { AlumnoVista } from '@nucleo/modelos';
import { aAlumnoVista } from '@nucleo/alumno-mapper';
import { ESTUDIANTES_REPOSITORY } from '@nucleo/repositorios';
import { ApiError } from '@nucleo/dominio';
import { EstadoCargaComponent } from '@compartido/interfaz/estado-carga';
import { EstadoErrorComponent } from '@compartido/interfaz/estado-error';

@Component({
  selector: 'app-detalle-alumno-pagina',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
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
  protected readonly periodo = signal<string>(MENSAJES.periodoPendiente);

  protected readonly cargando = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly alumno = signal<AlumnoVista | null>(null);

  private readonly repo = inject(ESTUDIANTES_REPOSITORY);

  ngOnInit(): void {
    void this.cargar();
  }

  async cargar(): Promise<void> {
    this.cargando.set(true);
    this.error.set(null);
    try {
      const e = await this.repo.obtener(Number(this.id()));
      this.alumno.set(aAlumnoVista(e));
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.detail : 'No se pudo cargar la ficha.');
    } finally {
      this.cargando.set(false);
    }
  }
}
