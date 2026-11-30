import { TestBed } from '@angular/core/testing';
import { WritableSignal } from '@angular/core';
import { EnrolamientoPagina } from './enrolamiento.pagina';
import { MENSAJES } from '@nucleo/mensajes.es';
import { CamaraService } from '@nucleo/camara/camara.service';

type Componente = {
  consentimiento: WritableSignal<boolean>;
  capturas: () => number;
  mensaje: () => string;
  capturar: () => void;
  guardar: () => void;
};

function setup() {
  TestBed.configureTestingModule({ imports: [EnrolamientoPagina] });
  const fixture = TestBed.createComponent(EnrolamientoPagina);
  fixture.detectChanges();
  return {
    fixture,
    raiz: fixture.nativeElement as HTMLElement,
    c: fixture.componentInstance as unknown as Componente,
  };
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
    expect(c.mensaje()).toBe(MENSAJES.enrolamiento.avisoCapturas);
  });

  it('con consentimiento cuenta hasta tres capturas y permite guardar', () => {
    const { c } = setup();
    c.consentimiento.set(true);
    for (let i = 0; i < 5; i++) c.capturar();
    expect(c.capturas()).toBe(3);
    c.guardar();
    expect(c.mensaje()).toBe(MENSAJES.enrolamiento.guardado);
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
});
