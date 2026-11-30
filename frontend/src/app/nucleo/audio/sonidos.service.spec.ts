import { TestBed } from '@angular/core/testing';
import { SonidosService } from './sonidos.service';

const instancias: ContextoFalso[] = [];

class ContextoFalso {
  readonly state: AudioContextState = 'running';
  readonly currentTime = 0;
  readonly destination = {} as AudioDestinationNode;
  readonly resume = vi.fn().mockResolvedValue(undefined);
  readonly close = vi.fn().mockResolvedValue(undefined);
  readonly createOscillator = vi.fn(() => ({
    type: 'sine',
    frequency: { setValueAtTime: vi.fn() },
    connect: vi.fn((destino: unknown) => destino),
    start: vi.fn(),
    stop: vi.fn(),
  }));
  readonly createGain = vi.fn(() => ({
    gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
    connect: vi.fn((destino: unknown) => destino),
  }));

  constructor() {
    instancias.push(this);
  }
}

describe('SonidosService', () => {
  const descriptorAudioContext = Object.getOwnPropertyDescriptor(window, 'AudioContext');

  beforeEach(() => {
    instancias.length = 0;
    Object.defineProperty(window, 'AudioContext', {
      configurable: true,
      value: ContextoFalso as unknown as typeof AudioContext,
    });
  });

  afterEach(() => {
    if (descriptorAudioContext) {
      Object.defineProperty(window, 'AudioContext', descriptorAudioContext);
    } else {
      Reflect.deleteProperty(window, 'AudioContext');
    }
  });

  it('genera patrones distintos según el estado', () => {
    const servicio = TestBed.inject(SonidosService);
    servicio.reproducir('aprobado');
    expect(instancias).toHaveLength(1);
    expect(instancias[0]?.createOscillator).toHaveBeenCalledTimes(2);

    servicio.reproducir('rechazo');
    expect(instancias[0]?.createOscillator).toHaveBeenCalledTimes(4);
  });

  it('espera no emite sonido', () => {
    const servicio = TestBed.inject(SonidosService);
    servicio.reproducir('espera');
    expect(instancias).toHaveLength(0);
  });

  it('el control de silencio suprime la reproducción', () => {
    const servicio = TestBed.inject(SonidosService);
    servicio.alternarSilencio();
    expect(servicio.silenciado()).toBe(true);
    servicio.reproducir('aviso');
    expect(instancias).toHaveLength(0);
  });

  it('sin AudioContext no lanza', () => {
    Reflect.deleteProperty(window, 'AudioContext');
    const servicio = TestBed.inject(SonidosService);
    expect(() => servicio.reproducir('sin-conexion')).not.toThrow();
    expect(instancias).toHaveLength(0);
  });
});
