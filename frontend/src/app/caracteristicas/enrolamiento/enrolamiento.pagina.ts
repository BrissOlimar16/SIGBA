import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { BotonComponent } from '@compartido/interfaz/boton';
import { DistintivoEstadoComponent } from '@compartido/interfaz/distintivo-estado';
import { IconoComponent } from '@nucleo/iconos/icono';
import { PanelComponent } from '@compartido/interfaz/panel';
import { MENSAJES } from '@nucleo/mensajes.es';
import { CamaraService } from '@nucleo/camara/camara.service';
import { TEXTO_CAMARA } from '@nucleo/camara/texto-camara';
import { ApiError, EstudianteOut, ResultadoVerificacion } from '@nucleo/dominio';
import { ESTUDIANTES_REPOSITORY, FACIAL_REPOSITORY } from '@nucleo/repositorios';

const MIN_CAPTURAS = 3;
const MAX_CAPTURAS = 5;
const VERSION_POLITICA = 'v1';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-enrolamiento-pagina',
  imports: [BotonComponent, DistintivoEstadoComponent, IconoComponent, PanelComponent],
  templateUrl: './enrolamiento.pagina.html',
})
export class EnrolamientoPagina {
  protected readonly MENSAJES = MENSAJES;
  protected readonly estudianteId = input<string | number | null>(null);
  protected readonly consentimiento = signal(false);
  protected readonly capturas = signal(0);
  protected readonly consulta = signal('');
  protected readonly estudiante = signal<EstudianteOut | null>(null);
  protected readonly mensaje = signal('');
  protected readonly camara = inject(CamaraService);
  protected readonly ultimoFotograma = this.camara.ultimoFotograma;
  protected readonly fotogramas = signal<string[]>([]);
  protected readonly guardando = signal(false);
  protected readonly buscando = signal(false);
  protected readonly verificando = signal(false);
  protected readonly tituloCapturas = computed(
    () => `${MENSAJES.enrolamiento.capturas} (${this.capturas()}/${MAX_CAPTURAS})`,
  );
  protected readonly capturasReales = computed(() => this.fotogramas().length);
  protected readonly camaraActiva = computed(() => this.camara.estado() === 'activa');
  protected readonly requiereReanudar = computed(() => {
    const estado = this.camara.estado();
    return estado === 'pausada' || estado === 'desconectada';
  });
  protected readonly textoCamara = computed(() => TEXTO_CAMARA[this.camara.estado()]);

  private readonly facial = inject(FACIAL_REPOSITORY);
  private readonly estudiantes = inject(ESTUDIANTES_REPOSITORY);
  private readonly video = viewChild<ElementRef<HTMLVideoElement>>('video');
  private readonly destroyRef = inject(DestroyRef);
  private destruido = false;

  constructor() {
    effect(() => {
      const id = this.estudianteId();
      if (id !== null && id !== undefined && String(id).trim() !== '') {
        void this.cargarPorId(String(id));
      }
    });
    this.destroyRef.onDestroy(() => {
      this.destruido = true;
      this.camara.detener();
    });
  }

  protected alternarCamara(): void {
    const elemento = this.video()?.nativeElement;
    if (!elemento) return;
    if (this.camara.estado() === 'activa' || this.camara.estado() === 'solicitando') {
      this.camara.detener();
      return;
    }
    void this.camara.conectar(elemento);
  }

  protected async reanudarCamara(): Promise<void> {
    await this.camara.reanudar(this.video()?.nativeElement);
  }

  protected reiniciar(): void {
    this.capturas.set(0);
    this.fotogramas.set([]);
    this.mensaje.set('');
  }

  protected actualizarConsulta(evento: Event): void {
    this.consulta.set((evento.target as HTMLInputElement).value);
  }

  protected async buscar(): Promise<void> {
    const matricula = this.consulta().trim();
    if (!matricula || this.buscando()) return;
    this.buscando.set(true);
    this.mensaje.set('');
    try {
      const resultados = await this.estudiantes.listar({ matricula });
      if (this.destruido) return;
      const exacto = resultados.find((e) => e.matricula === matricula) ?? null;
      this.estudiante.set(exacto);
      if (!exacto) this.mensaje.set(MENSAJES.enrolamiento.noEncontrado);
    } catch {
      if (!this.destruido) this.mensaje.set(MENSAJES.facial.errorRegistro);
    } finally {
      if (!this.destruido) this.buscando.set(false);
    }
  }

  protected capturar(): void {
    if (!this.consentimiento()) {
      this.mensaje.set(MENSAJES.enrolamiento.avisoCapturas);
      return;
    }
    if (!this.estudiante()) {
      this.mensaje.set(MENSAJES.enrolamiento.sinAlumno);
      return;
    }
    if (this.capturas() >= MAX_CAPTURAS) return;

    const elemento = this.video()?.nativeElement;
    const fotograma = elemento ? this.camara.capturarFotograma(elemento) : null;
    if (fotograma) this.fotogramas.update((valor) => [...valor, fotograma]);
    this.capturas.update((valor) => Math.min(valor + 1, MAX_CAPTURAS));
    this.mensaje.set(fotograma ? MENSAJES.camara.fotograma : MENSAJES.camara.demo);
  }

  protected async guardar(): Promise<void> {
    if (this.guardando()) return;
    const estudiante = this.estudiante();
    if (!estudiante) {
      this.mensaje.set(MENSAJES.enrolamiento.sinAlumno);
      return;
    }
    if (!this.consentimiento() || this.fotogramas().length < MIN_CAPTURAS) {
      this.mensaje.set(MENSAJES.enrolamiento.avisoCapturas);
      return;
    }

    this.guardando.set(true);
    this.mensaje.set(MENSAJES.facial.registrando);
    try {
      await this.estudiantes.registrarConsentimiento(estudiante.id, {
        aceptado: true,
        version_politica: VERSION_POLITICA,
      });
      const registrados = await this.facial.registrar({
        estudiante_id: estudiante.id,
        referencia: estudiante.matricula,
        fotogramas: [...this.fotogramas()],
        consentimiento: true,
      });
      await this.verificar(estudiante, this.fotogramas()[0]);
      if (!this.destruido)
        this.mensaje.set(`${MENSAJES.enrolamiento.guardado} (${registrados.length})`);
    } catch (e) {
      if (!this.destruido) this.mensaje.set(this.mensajePorError(e));
    } finally {
      if (!this.destruido) this.guardando.set(false);
    }
  }

  private async verificar(estudiante: EstudianteOut, fotograma: string): Promise<void> {
    this.verificando.set(true);
    try {
      const resultado: ResultadoVerificacion = await this.facial.validar({
        codigo_lector: estudiante.matricula,
        estudiante_id: estudiante.id,
        fotograma,
      });
      if (this.destruido) return;
      if (resultado === 'duplicado') throw new ApiError(409, MENSAJES.facial.duplicado);
      if (resultado !== 'exitoso') throw new ApiError(422, MENSAJES.facial.livenessFallido);
    } finally {
      if (!this.destruido) this.verificando.set(false);
    }
  }

  private async cargarPorId(valor: string): Promise<void> {
    const id = Number(valor);
    if (!Number.isInteger(id) || id <= 0) return;
    try {
      const estudiante = await this.estudiantes.obtener(id);
      if (this.destruido) return;
      this.consulta.set(estudiante.matricula);
      this.estudiante.set(estudiante);
      this.mensaje.set('');
    } catch (e) {
      if (this.destruido) return;
      this.mensaje.set(e instanceof ApiError ? e.detail : MENSAJES.enrolamiento.noEncontrado);
    }
  }

  private mensajePorError(error: unknown): string {
    if (error instanceof ApiError) {
      if (error.status === 403) return MENSAJES.facial.consentimientoRequerido;
      if (error.status === 409) return MENSAJES.facial.duplicado;
      if (error.status === 422) return MENSAJES.facial.livenessFallido;
    }
    return MENSAJES.facial.errorRegistro;
  }
}
