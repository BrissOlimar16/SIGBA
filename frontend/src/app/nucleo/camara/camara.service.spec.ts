import { TestBed } from '@angular/core/testing';
import { CamaraService, EstadoCamara } from './camara.service';

interface TrackFalso {
  stop: ReturnType<typeof vi.fn>;
  onended: (() => void) | null;
  readyState: 'live' | 'ended';
}

function crearTrack(): TrackFalso {
  return { stop: vi.fn(), onended: null, readyState: 'live' };
}

function crearStream(track: TrackFalso): MediaStream {
  return {
    getTracks: () => [track as unknown as MediaStreamTrack],
    getVideoTracks: () => [track as unknown as MediaStreamTrack],
  } as unknown as MediaStream;
}

function videoConFrames(): HTMLVideoElement {
  const video = document.createElement('video');
  Object.defineProperty(video, 'videoWidth', { configurable: true, value: 320 });
  Object.defineProperty(video, 'videoHeight', { configurable: true, value: 240 });
  Object.defineProperty(video, 'readyState', { configurable: true, value: 2 });
  Object.defineProperty(video, 'paused', { configurable: true, value: false });
  return video;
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
    vi.useRealTimers();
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
    const track = crearTrack();
    const stream = crearStream(track);
    getUserMedia.mockResolvedValue(stream);
    const servicio = TestBed.inject(CamaraService);
    const video = videoConFrames();

    await expect(servicio.conectar(video)).resolves.toBe(true);
    expect(servicio.estado()).toBe('activa');
    expect(video.srcObject).toBe(stream);
    expect(track.onended).toBeTypeOf('function');

    servicio.detener();
    expect(track.stop).toHaveBeenCalledTimes(1);
    expect(track.onended).toBeNull();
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

  it('un track terminado libera el video y marca desconectada, no sin-dispositivo', async () => {
    const track = crearTrack();
    getUserMedia.mockResolvedValue(crearStream(track));
    const servicio = TestBed.inject(CamaraService);
    const video = videoConFrames();
    await servicio.conectar(video);

    track.onended?.();

    expect(video.srcObject).toBeNull();
    expect(track.stop).toHaveBeenCalledTimes(1);
    expect(servicio.ultimoFotograma()).toBeNull();
    expect(servicio.estado()).toBe('desconectada');
  });

  it('sin fotogramas no finge que la cámara está activa', async () => {
    vi.useFakeTimers();
    getUserMedia.mockResolvedValue(crearStream(crearTrack()));
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockRejectedValue(
      Object.assign(new Error('autoplay'), { name: 'NotAllowedError' }),
    );
    const servicio = TestBed.inject(CamaraService);
    const video = document.createElement('video');

    const conexion = servicio.conectar(video);
    await vi.advanceTimersByTimeAsync(1500);
    await expect(conexion).resolves.toBe(false);

    expect(servicio.estado()).toBe('pausada');
    expect(video.srcObject).not.toBeNull();
  });

  it('ignora un segundo clic mientras hay una conexión en curso', async () => {
    const track = crearTrack();
    let resolver: (stream: MediaStream) => void = () => undefined;
    getUserMedia.mockImplementation(
      () =>
        new Promise<MediaStream>((resolve) => {
          resolver = resolve;
        }),
    );
    const servicio = TestBed.inject(CamaraService);
    const video = videoConFrames();

    const primera = servicio.conectar(video);
    const segunda = servicio.conectar(video);
    resolver(crearStream(track));
    await expect(Promise.all([primera, segunda])).resolves.toEqual([true, false]);

    expect(getUserMedia).toHaveBeenCalledTimes(1);
    expect(servicio.estado()).toBe('activa');
  });

  it('reanuda una vista previa pausada sin volver a pedir permiso', async () => {
    getUserMedia.mockResolvedValue(crearStream(crearTrack()));
    const servicio = TestBed.inject(CamaraService);
    const video = videoConFrames();
    await servicio.conectar(video);
    servicio.estado.set('pausada');

    await expect(servicio.reanudar(video)).resolves.toBe(true);

    expect(getUserMedia).toHaveBeenCalledTimes(1);
    expect(servicio.estado()).toBe('activa');
  });

  it('reanuda tras una desconexión pidiendo el dispositivo de nuevo', async () => {
    getUserMedia.mockResolvedValue(crearStream(crearTrack()));
    const servicio = TestBed.inject(CamaraService);
    const video = videoConFrames();
    await servicio.conectar(video);
    servicio.detener();

    await expect(servicio.reanudar(video)).resolves.toBe(true);

    expect(getUserMedia).toHaveBeenCalledTimes(2);
    expect(servicio.estado()).toBe('activa');
  });

  it('captura un fotograma solo con la cámara activa', () => {
    const dibujar = vi.fn();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage: dibujar,
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/jpeg;base64,x');
    const video = videoConFrames();
    const servicio = TestBed.inject(CamaraService);

    expect(servicio.capturarFotograma(video)).toBeNull();
    servicio.estado.set('activa');
    expect(servicio.capturarFotograma(video)).toContain('data:image/jpeg');
    expect(dibujar).toHaveBeenCalledOnce();
    expect(servicio.ultimoFotograma()).toContain('data:image/jpeg');
  });
});
