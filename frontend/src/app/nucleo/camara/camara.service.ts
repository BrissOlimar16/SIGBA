import { DestroyRef, Injectable, inject, signal } from '@angular/core';

/** Estados de la vista previa de cámara. UI local, sin backend ni repositorios. */
export type EstadoCamara =
  'inactiva' | 'solicitando' | 'activa' | 'sin-permiso' | 'sin-dispositivo' | 'ocupada' | 'error';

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

    this.detener();
    const id = ++this.solicitud;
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
      try {
        await video.play();
      } catch {
        /* Autoplay bloqueado: el usuario puede interactuar para reanudar. */
      }
      stream.getVideoTracks().forEach((track) => {
        track.onended = () => {
          if (this.stream === stream) {
            this.stream = null;
            this.video = null;
            this.ultimoFotograma.set(null);
            this.estado.set('sin-dispositivo');
          }
        };
      });
      this.estado.set('activa');
      return true;
    } catch (error) {
      if (this.destruido || id !== this.solicitud) return false;
      this.estado.set(this.clasificar(error));
      return false;
    }
  }

  detener(): void {
    this.solicitud++;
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
    this.estado.set('inactiva');
  }

  capturarFotograma(video: HTMLVideoElement): boolean {
    if (this.estado() !== 'activa' || !video.videoWidth || !video.videoHeight) return false;
    try {
      const lienzo = document.createElement('canvas');
      lienzo.width = 160;
      lienzo.height = 120;
      const contexto = lienzo.getContext('2d');
      if (!contexto) return false;
      contexto.drawImage(video, 0, 0, lienzo.width, lienzo.height);
      this.ultimoFotograma.set(lienzo.toDataURL('image/jpeg', 0.7));
      return true;
    } catch {
      return false;
    }
  }

  private clasificar(error: unknown): EstadoCamara {
    const nombre =
      error instanceof DOMException
        ? error.name
        : error && typeof error === 'object' && 'name' in error
          ? String(error.name)
          : '';

    switch (nombre) {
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
        return 'error';
      default:
        return 'error';
    }
  }
}
