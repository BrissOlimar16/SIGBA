import { TestBed } from '@angular/core/testing';
import { WritableSignal } from '@angular/core';
import { EnrolamientoPagina } from './enrolamiento.pagina';
import { MENSAJES } from '@nucleo/mensajes.es';
import { CamaraService } from '@nucleo/camara/camara.service';
import { provideMockData } from '@nucleo/datos';
import { FACIAL_REPOSITORY } from '@nucleo/repositorios';

type Componente = {
  consentimiento: WritableSignal<boolean>;
  capturas: () => number;
  fotogramas: () => string[];
  guardando: () => boolean;
  mensaje: () => string;
  capturar: () => void;
  guardar: () => Promise<void>;
  reiniciar: () => void;
};

function setup() {
  TestBed.configureTestingModule({
    imports: [EnrolamientoPagina],
    providers: [...provideMockData()],
  });
  const registrar = vi.spyOn(TestBed.inject(FACIAL_REPOSITORY), 'registrar');
  const fixture = TestBed.createComponent(EnrolamientoPagina);
  fixture.detectChanges();
  return {
    fixture,
    raiz: fixture.nativeElement as HTMLElement,
    c: fixture.componentInstance as unknown as Componente,
    camara: TestBed.inject(CamaraService),
    registrar,
  };
}

function activarCamaraConFotogramas(camara: CamaraService): void {
  camara.estado.set('activa');
  vi.spyOn(camara, 'capturarFotograma').mockReturnValue('data:image/jpeg;base64,x');
}

describe('EnrolamientoPagina', () => {
  it('renderiza la vista de cámara con video muted y playsinline', () => {
    const { raiz } = setup();
    expect(raiz.textContent).toContain(MENSAJES.enrolamiento.vistaCamara);
    expect(raiz.querySelector('video[muted][playsinline]')).toBeTruthy();
    expect(raiz.textContent).toContain(MENSAJES.camara.inactiva);
  });

  it('sin consentimiento no cuenta capturas', () => {
    const { c } = setup();
    c.capturar();
    expect(c.capturas()).toBe(0);
    expect(c.fotogramas()).toHaveLength(0);
    expect(c.mensaje()).toBe(MENSAJES.enrolamiento.avisoCapturas);
  });

  it('sin cámara cuenta hasta tres como demostración', () => {
    const { fixture, raiz, c } = setup();
    c.consentimiento.set(true);
    for (let i = 0; i < 5; i++) c.capturar();
    fixture.detectChanges();
    expect(c.capturas()).toBe(3);
    expect(c.fotogramas()).toHaveLength(0);
    expect(raiz.querySelector('[data-prueba="modo-demo"]')).toBeTruthy();
  });

  it('guarda los tres fotogramas reales en el repositorio facial', async () => {
    const { fixture, c, camara, registrar } = setup();
    activarCamaraConFotogramas(camara);
    c.consentimiento.set(true);
    for (let i = 0; i < 3; i++) c.capturar();
    expect(c.fotogramas()).toHaveLength(3);

    await c.guardar();
    fixture.detectChanges();
    expect(registrar).toHaveBeenCalledWith({
      referencia: '202410284',
      fotogramas: Array(3).fill('data:image/jpeg;base64,x'),
      consentimiento: true,
    });
    expect(c.mensaje()).toContain(MENSAJES.enrolamiento.guardado);
    expect(c.guardando()).toBe(false);
  });

  it('reiniciar limpia capturas y fotogramas', () => {
    const { c, camara } = setup();
    activarCamaraConFotogramas(camara);
    c.consentimiento.set(true);
    c.capturar();
    c.reiniciar();
    expect(c.capturas()).toBe(0);
    expect(c.fotogramas()).toHaveLength(0);
  });

  it('un error al registrar permite reintentar', async () => {
    const { c, camara, registrar } = setup();
    activarCamaraConFotogramas(camara);
    c.consentimiento.set(true);
    for (let i = 0; i < 3; i++) c.capturar();
    registrar.mockRejectedValueOnce(new Error('boom')).mockResolvedValueOnce([]);

    await c.guardar();
    expect(c.mensaje()).toBe(MENSAJES.facial.errorRegistro);
    expect(c.guardando()).toBe(false);

    await c.guardar();
    expect(registrar).toHaveBeenCalledTimes(2);
    expect(c.guardando()).toBe(false);
  });

  it('muestra el estado de cámara en un área aria-live', () => {
    const { fixture, raiz } = setup();
    TestBed.inject(CamaraService).estado.set('sin-permiso');
    fixture.detectChanges();
    const estado = raiz.querySelector('[data-prueba="estado-camara"]');
    expect(estado?.getAttribute('aria-live')).toBe('polite');
    expect(estado?.textContent).toContain(MENSAJES.camara.sinPermiso);
  });

  it('el botón de cámara conecta y detiene el servicio', () => {
    const { fixture, raiz } = setup();
    const camara = TestBed.inject(CamaraService);
    const conectar = vi.spyOn(camara, 'conectar').mockResolvedValue(true);
    const detener = vi.spyOn(camara, 'detener');

    const activar = raiz.querySelector<HTMLButtonElement>('button[aria-label="Activar cámara"]');
    activar?.click();
    expect(conectar).toHaveBeenCalledWith(raiz.querySelector('video'));

    camara.estado.set('activa');
    fixture.detectChanges();
    raiz.querySelector<HTMLButtonElement>('button[aria-label="Detener cámara"]')?.click();
    expect(detener).toHaveBeenCalled();
  });

  it('mantiene el video en el DOM mientras se solicita la cámara', () => {
    const { fixture, raiz, camara } = setup();
    camara.estado.set('solicitando');
    fixture.detectChanges();
    const video = raiz.querySelector('video');
    expect(video).toBeTruthy();
    expect(video?.classList.contains('hidden')).toBe(false);
  });

  it('ofrece reanudar la vista previa pausada', () => {
    const { fixture, raiz, camara } = setup();
    const reanudar = vi.spyOn(camara, 'reanudar').mockResolvedValue(true);
    camara.estado.set('pausada');
    fixture.detectChanges();

    expect(raiz.textContent).toContain(MENSAJES.camara.pausada);
    const boton = [...raiz.querySelectorAll('button')].find((item) =>
      item.textContent?.includes(MENSAJES.camara.reanudar),
    );
    boton?.click();
    expect(reanudar).toHaveBeenCalledWith(raiz.querySelector('video'));
  });
});
