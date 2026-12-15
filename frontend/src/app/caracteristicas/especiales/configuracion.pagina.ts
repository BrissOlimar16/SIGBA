import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { BotonComponent } from '@compartido/interfaz/boton';
import { EstadoCargaComponent } from '@compartido/interfaz/estado-carga';
import { EstadoErrorComponent } from '@compartido/interfaz/estado-error';
import { IconoComponent } from '@nucleo/iconos/icono';
import { PanelComponent } from '@compartido/interfaz/panel';
import { MENSAJES } from '@nucleo/mensajes.es';
import { ApiError, Cafeteria, HorarioCafeteria, TipoServicioOut } from '@nucleo/dominio';
import {
  CAFETERIAS_REPOSITORY,
  TIPOS_SERVICIO_REPOSITORY,
} from '@nucleo/repositorios';
import { environment } from '../../../environments/environment';

interface BorradorHorario {
  hora_inicio: string;
  hora_fin: string;
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-configuracion-pagina',
  imports: [BotonComponent, EstadoCargaComponent, EstadoErrorComponent, IconoComponent, PanelComponent],
  templateUrl: './configuracion.pagina.html',
})
export class ConfiguracionPagina implements OnInit {
  protected readonly MENSAJES = MENSAJES;
  protected readonly appVersion = environment.appVersion;
  private readonly cafeteriasRepo = inject(CAFETERIAS_REPOSITORY);
  private readonly tiposRepo = inject(TIPOS_SERVICIO_REPOSITORY);

  protected readonly cafeterias = signal<Cafeteria[]>([]);
  protected readonly cafeteriaId = signal<number | null>(null);
  protected readonly tipos = signal<TipoServicioOut[]>([]);
  protected readonly horarios = signal<HorarioCafeteria[]>([]);
  protected readonly borradores = signal<Record<number, BorradorHorario>>({});
  protected readonly cargando = signal(true);
  protected readonly guardando = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly aviso = signal<string | null>(null);

  private readonly tipoPorId = computed(
    () => new Map(this.tipos().map((tipo) => [tipo.id, tipo])),
  );

  ngOnInit(): void {
    void this.cargar();
  }

  protected nombreServicio(tipoServicioId: number): string {
    return this.tipoPorId().get(tipoServicioId)?.nombre ?? `Servicio ${tipoServicioId}`;
  }

  protected valorHorario(horario: HorarioCafeteria, campo: keyof BorradorHorario): string {
    return this.borradores()[horario.tipo_servicio_id]?.[campo] ?? horario[campo];
  }

  protected actualizarHorario(
    horario: HorarioCafeteria,
    campo: keyof BorradorHorario,
    evento: Event,
  ): void {
    const valor = (evento.target as HTMLInputElement).value;
    this.borradores.update((actual) => ({
      ...actual,
      [horario.tipo_servicio_id]: {
        hora_inicio:
          actual[horario.tipo_servicio_id]?.hora_inicio ?? horario.hora_inicio,
        hora_fin: actual[horario.tipo_servicio_id]?.hora_fin ?? horario.hora_fin,
        [campo]: valor,
      },
    }));
  }

  protected cambiarCafeteria(evento: Event): void {
    const valor = Number((evento.target as HTMLSelectElement).value);
    const id = Number.isFinite(valor) ? valor : null;
    this.cafeteriaId.set(id);
    this.aviso.set(null);
    if (id !== null) void this.cargarHorarios(id);
  }

  protected async guardar(): Promise<void> {
    const cafeteriaId = this.cafeteriaId();
    if (cafeteriaId === null || this.guardando()) return;

    this.guardando.set(true);
    this.error.set(null);
    this.aviso.set(null);
    try {
      const actualizados: HorarioCafeteria[] = [];
      for (const horario of this.horarios()) {
        const actualizado = await this.cafeteriasRepo.actualizarHorario(
          cafeteriaId,
          horario.tipo_servicio_id,
          {
            hora_inicio: this.valorHorario(horario, 'hora_inicio'),
            hora_fin: this.valorHorario(horario, 'hora_fin'),
          },
        );
        actualizados.push(actualizado);
      }
      this.horarios.set(actualizados);
      this.borradores.set({});
      this.aviso.set(MENSAJES.configuracion.guardado);
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.detail : 'No se pudieron guardar los horarios.');
    } finally {
      this.guardando.set(false);
    }
  }

  protected async cargar(): Promise<void> {
    this.cargando.set(true);
    this.error.set(null);
    try {
      const [cafeterias, tipos] = await Promise.all([
        this.cafeteriasRepo.listar(true),
        this.tiposRepo.listar(),
      ]);
      this.cafeterias.set(cafeterias);
      this.tipos.set(tipos);
      const id = this.cafeteriaId() ?? cafeterias[0]?.id ?? null;
      this.cafeteriaId.set(id);
      if (id !== null) await this.cargarHorarios(id);
    } catch {
      this.error.set(MENSAJES.configuracion.sinCafeterias);
    } finally {
      this.cargando.set(false);
    }
  }

  private async cargarHorarios(cafeteriaId: number): Promise<void> {
    this.cargando.set(true);
    this.error.set(null);
    try {
      const horarios = await this.cafeteriasRepo.horarios(cafeteriaId);
      this.horarios.set(horarios);
      this.borradores.set({});
    } catch (e) {
      this.error.set(
        e instanceof ApiError ? e.detail : 'No se pudieron cargar los horarios de la cafetería.',
      );
    } finally {
      this.cargando.set(false);
    }
  }
}
