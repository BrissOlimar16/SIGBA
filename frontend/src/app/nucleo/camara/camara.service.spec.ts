import { TestBed } from '@angular/core/testing';
import { CamaraService, EstadoCamara } from './camara.service';

interface TrackFalso {
  stop: ReturnType<typeof vi.fn>;
  onended: (() => void) | null;
}

function crearStream(track: TrackFalso): MediaStream {
  return {
    getTracks: () => [track as unknown as MediaStreamTrack],
    getVideoTracks: () => [track as unknown as MediaStreamTrack],
  } as unknown as MediaStream;
}

describe('CamaraService', () => {
  const descriptorMediaDevices = Object.getOwnPropertyDescriptor(navigator, 'mediaDevices');
  const descriptorPlay = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'play');
  let getUserMedia: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    getUserMedia = vi.fn();
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia },
    });
    Object.defineProperty(HTMLMediaElement.prototype, 'play', {
      configurable: true,
      value: vi.fn().mockResolvedValue(undefined),
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    if (descriptorMediaDevices) {
      Object.defineProperty(navigator, 'mediaDevices', descriptorMediaDevices);
    } else {
      Reflect.deleteProperty(navigator, 'mediaDevices');
    }
    if (descriptorPlay) {
      Object.defineProperty(HTMLMediaElement.prototype, 'play', descriptorPlay);
    } else {
      Reflect.deleteProperty(HTMLMediaElement.prototype, 'play');
    }
  });

  it('conecta el stream y libera los tracks al detener', async () => {
    const track: TrackFalso = { stop: vi.fn(), onended: null };
    const stream = crearStream(track);
    getUserMedia.mockResolvedValue(stream);
    const servicio = TestBed.inject(CamaraService);
    const video = document.createElement('video');

    await expect(servicio.conectar(video)).resolves.toBe(true);
    expect(servicio.estado()).toBe('activa');
    expect(video.srcObject).toBe(stream);

    servicio.detener();
    expect(track.stop).toHaveBeenCalledTimes(1);
    expect(video.srcObject).toBeNull();
    expect(servicio.estado()).toBe('inactiva');
  });

  it.each([
    ['NotAllowedError', 'sin-permiso'],
    ['NotFoundError', 'sin-dispositivo'],
    ['NotReadableError', 'ocupada'],
    ['SecurityError', 'error'],
  ] as const)('clasifica %s como %s', async (nombre, esperado: EstadoCamara) => {
    getUserMedia.mockRejectedValue({ name: nombre });
    const servicio = TestBed.inject(CamaraService);

    await expect(servicio.conectar(document.createElement('video'))).resolves.toBe(false);
    expect(servicio.estado()).toBe(esperado);
  });

  it('sin mediaDevices no intenta pedir permiso', async () => {
    Reflect.deleteProperty(navigator, 'mediaDevices');
    const servicio = TestBed.inject(CamaraService);

    await expect(servicio.conectar(document.createElement('video'))).resolves.toBe(false);
    expect(getUserMedia).not.toHaveBeenCalled();
    expect(servicio.estado()).toBe('error');
  });

  it('captura un fotograma solo con la cámara activa', () => {
    const dibujar = vi.fn();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage: dibujar,
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/jpeg;base64,x');
    const video = document.createElement('video');
    Object.defineProperty(video, 'videoWidth', { configurable: true, value: 320 });
    Object.defineProperty(video, 'videoHeight', { configurable: true, value: 240 });
    const servicio = TestBed.inject(CamaraService);

    expect(servicio.capturarFotograma(video)).toBe(false);
    servicio.estado.set('activa');
    expect(servicio.capturarFotograma(video)).toBe(true);
    expect(dibujar).toHaveBeenCalledOnce();
    expect(servicio.ultimoFotograma()).toContain('data:image/jpeg');
  });
});
