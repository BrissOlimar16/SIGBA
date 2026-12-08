import { DestroyRef, Injectable, isDevMode, inject, signal } from '@angular/core';

/** Estados de la vista previa de cámara. UI local, sin backend ni repositorios. */
export type EstadoCamara =
  | 'inactiva'
  | 'solicitando'
  | 'activa'
  | 'pausada'
  | 'desconectada'
  | 'sin-permiso'
  | 'sin-dispositivo'
  | 'ocupada'
  | 'error';

/** Espera máxima a que el `<video>` entregue su primer fotograma. */
const ESPERA_FRAMES_MS = 1500;

/**
 * Vista previa de cámara con `getUserMedia`. No guarda rostros, no llama a la
 * API y no conserva fotogramas fuera de memoria. La liberación de tracks es
 * obligatoria al salir de la pantalla o al destruir el servicio.
 */
@Injectable({ providedIn: 'root' })
export class CamaraService {
  readonly estado = signal<EstadoCamara>('inactiva');
  readonly ultimoFotograma = signal<string | null>(null);

  private stream: MediaStream | null = null;
  private video: HTMLVideoElement | null = null;
  private solicitud = 0;
  private conectando = false;
  private destruido = false;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.destruido = true;
      this.detener();
    });
  }

  get soportada(): boolean {
    return typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
  }

  async conectar(video: HTMLVideoElement): Promise<boolean> {
    if (!this.soportada) {
      this.estado.set('error');
      return false;
    }
    if (this.conectando) {
      this.depurar('conexión ya en curso; se ignora la segunda petición');
      return false;
    }

    this.detener();
    const id = ++this.solicitud;
    this.conectando = true;
    this.estado.set('solicitando');
    this.video = video;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });

      if (this.destruido || id !== this.solicitud) {
        stream.getTracks().forEach((track) => track.stop());
        return false;
      }

      this.stream = stream;
      video.srcObject = stream;
      stream.getVideoTracks().forEach((track) => {
        if (track.readyState !== 'live') return;
        track.onended = () => {
          if (this.stream !== stream) return;
          this.depurar('track terminado', {
            videoWidth: video.videoWidth,
            readyState: video.readyState,
          });
          // `onended` no implica que no exista dispositivo: el track se cortó.
          // Hay que soltar también el <video> para que el LED se apague.
          this.liberar('desconectada');
        };
      });

      const listo = await this.reproducirYEsperar(video);
      if (this.destruido || id !== this.solicitud) return false;
      if (!listo) {
        this.estado.set('pausada');
        return false;
      }
      this.estado.set('activa');
      return true;
    } catch (error) {
      if (this.destruido || id !== this.solicitud) return false;
      this.depurar('getUserMedia rechazado', { nombre: this.nombreError(error) });
      this.estado.set(this.clasificar(error));
      return false;
    } finally {
      if (id === this.solicitud) this.conectando = false;
    }
  }

  /**
   * Reanuda la reproducción tras un autoplay bloqueado o una desconexión.
   * Si ya no hay stream, vuelve a pedir el dispositivo con el mismo `<video>`.
   */
  async reanudar(video?: HTMLVideoElement): Promise<boolean> {
    const elemento = video ?? this.video;
    if (!elemento || this.destruido) return false;
    if (this.stream && this.video === elemento) {
      const listo = await this.reproducirYEsperar(elemento);
      if (this.destruido) return false;
      this.estado.set(listo ? 'activa' : 'pausada');
      return listo;
    }
    return this.conectar(elemento);
  }

  detener(): void {
    this.solicitud++;
    this.conectando = false;
    this.liberar('inactiva');
  }

  /** Devuelve el data URL capturado, o `null` si no hay un fotograma útil. */
  capturarFotograma(video: HTMLVideoElement): string | null {
    if (this.estado() !== 'activa' || !video.videoWidth || !video.videoHeight) return null;
    try {
      const lienzo = document.createElement('canvas');
      lienzo.width = 160;
      lienzo.height = 120;
      const contexto = lienzo.getContext('2d');
      if (!contexto) return null;
      contexto.drawImage(video, 0, 0, lienzo.width, lienzo.height);
      const fotograma = lienzo.toDataURL('image/jpeg', 0.7);
      this.ultimoFotograma.set(fotograma);
      return fotograma;
    } catch {
      return null;
    }
  }

  /** Libera stream, tracks y referencia al elemento, y fija el estado final. */
  private liberar(estado: EstadoCamara): void {
    if (this.video) {
      this.video.srcObject = null;
      this.video = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach((track) => {
        track.onended = null;
        track.stop();
      });
      this.stream = null;
    }
    this.ultimoFotograma.set(null);
    this.estado.set(estado);
  }

  /** Reproduce y espera frames reales; no basta con que `play()` resuelva. */
  private async reproducirYEsperar(video: HTMLVideoElement): Promise<boolean> {
    try {
      await video.play();
    } catch (error) {
      this.depurar('play() rechazado', { nombre: this.nombreError(error) });
    }

    if (this.tieneFrames(video)) return true;
    await new Promise<void>((resolve) => {
      const terminar = () => {
        video.removeEventListener('loadeddata', terminar);
        video.removeEventListener('playing', terminar);
        window.clearTimeout(temporizador);
        resolve();
      };
      const temporizador = window.setTimeout(terminar, ESPERA_FRAMES_MS);
      video.addEventListener('loadeddata', terminar);
      video.addEventListener('playing', terminar);
    });
    if (!this.tieneFrames(video)) {
      this.depurar('sin fotogramas tras la espera', {
        videoWidth: video.videoWidth,
        readyState: video.readyState,
        pausado: video.paused,
      });
    }
    return this.tieneFrames(video);
  }

  private tieneFrames(video: HTMLVideoElement): boolean {
    return video.videoWidth > 0 && !video.paused && video.readyState >= 2;
  }

  private nombreError(error: unknown): string {
    return error instanceof DOMException
      ? error.name
      : error && typeof error === 'object' && 'name' in error
        ? String(error.name)
        : 'desconocido';
  }

  private clasificar(error: unknown): EstadoCamara {
    switch (this.nombreError(error)) {
      case 'NotAllowedError':
      case 'PermissionDeniedError':
        return 'sin-permiso';
      case 'NotFoundError':
      case 'DevicesNotFoundError':
        return 'sin-dispositivo';
      case 'NotReadableError':
      case 'TrackStartError':
        return 'ocupada';
      case 'OverconstrainedError':
      case 'ConstraintNotSatisfiedError':
      case 'SecurityError':
      default:
        return 'error';
    }
  }

  private depurar(evento: string, datos: Record<string, unknown> = {}): void {
    if (isDevMode()) console.debug(`[CamaraService] ${evento}`, datos);
  }
}
