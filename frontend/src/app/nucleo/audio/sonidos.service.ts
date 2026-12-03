import { DestroyRef, Injectable, inject, signal } from '@angular/core';

export type ClaveSonido = 'espera' | 'aprobado' | 'aviso' | 'rechazo' | 'sin-conexion';

type ClaveConSonido = Exclude<ClaveSonido, 'espera'>;

interface Tono {
  frecuencia: number;
  inicio: number;
  duracion: number;
}

/** Patrones cortos: el sonido nunca sustituye al texto ni al icono. */
const PATRONES: Record<ClaveConSonido, readonly Tono[]> = {
  aprobado: [
    { frecuencia: 660, inicio: 0, duracion: 0.09 },
    { frecuencia: 880, inicio: 0.1, duracion: 0.11 },
  ],
  aviso: [{ frecuencia: 520, inicio: 0, duracion: 0.14 }],
  rechazo: [
    { frecuencia: 220, inicio: 0, duracion: 0.18 },
    { frecuencia: 180, inicio: 0.2, duracion: 0.18 },
  ],
  'sin-conexion': [
    { frecuencia: 330, inicio: 0, duracion: 0.1 },
    { frecuencia: 330, inicio: 0.18, duracion: 0.1 },
  ],
};

/**
 * Retroalimentación sonora generada con WebAudio: sin archivos, sin red y sin
 * sonido al cargar la página. Se crea bajo demanda, tras una interacción.
 */
@Injectable({ providedIn: 'root' })
export class SonidosService {
  readonly silenciado = signal(false);

  private contexto: AudioContext | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      void this.contexto?.close().catch(() => undefined);
      this.contexto = null;
    });
  }

  alternarSilencio(): void {
    this.silenciado.update((valor) => !valor);
  }

  reproducir(clave: ClaveSonido): void {
    if (clave === 'espera' || this.silenciado()) return;
    if (typeof window === 'undefined' || !window.AudioContext) return;

    try {
      this.contexto ??= new AudioContext();
      const contexto = this.contexto;
      if (contexto.state === 'suspended') void contexto.resume().catch(() => undefined);
      const ahora = contexto.currentTime;

      for (const tono of PATRONES[clave]) {
        const oscilador = contexto.createOscillator();
        const ganancia = contexto.createGain();
        oscilador.type = 'sine';
        oscilador.frequency.setValueAtTime(tono.frecuencia, ahora + tono.inicio);
        ganancia.gain.setValueAtTime(0.0001, ahora + tono.inicio);
        ganancia.gain.exponentialRampToValueAtTime(0.12, ahora + tono.inicio + 0.015);
        ganancia.gain.exponentialRampToValueAtTime(0.0001, ahora + tono.inicio + tono.duracion);
        oscilador.connect(ganancia).connect(contexto.destination);
        oscilador.start(ahora + tono.inicio);
        oscilador.stop(ahora + tono.inicio + tono.duracion + 0.02);
      }
    } catch {
      /* Audio no disponible o bloqueado: la UI sigue siendo completa. */
    }
  }
}
