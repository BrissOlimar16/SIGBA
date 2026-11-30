import { TestBed } from '@angular/core/testing';
import { WritableSignal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { TerminalPagina } from './terminal.pagina';
import { MENSAJES } from '@nucleo/mensajes.es';
import { CamaraService } from '@nucleo/camara/camara.service';
import { SonidosService } from '@nucleo/audio/sonidos.service';
import { provideMockData } from '@nucleo/datos';
import { FACIAL_REPOSITORY } from '@nucleo/repositorios';

type Componente = {
  codigo: WritableSignal<string>;
  estado: () => string;
  estadoFacial: () => string;
  procesando: () => boolean;
  procesar: (evento: Event) => Promise<void>;
  forzar: (estado: string) => void;
};

interface Opciones {
  permitirFallback?: boolean;
  requiereFacial?: boolean;
}

function setup(opciones: Opciones = {}) {
  TestBed.configureTestingModule({
    imports: [TerminalPagina],
    providers: [provideRouter([]), ...provideMockData()],
  });
  const validar = vi.spyOn(TestBed.inject(FACIAL_REPOSITORY), 'validar');
  const fixture = TestBed.createComponent(TerminalPagina);
  if (opciones.permitirFallback !== undefined)
    fixture.componentRef.setInput('permitirFallbackLocal', opciones.permitirFallback);
  if (opciones.requiereFacial !== undefined)
    fixture.componentRef.setInput('requiereValidacionFacial', opciones.requiereFacial);
  fixture.detectChanges();
  return {
    fixture,
    raiz: fixture.nativeElement as HTMLElement,
    c: fixture.componentInstance as unknown as Componente,
    camara: TestBed.inject(CamaraService),
    validar,
  };
}

function botonPorTexto(raiz: HTMLElement, texto: string): HTMLButtonElement | undefined {
  return [...raiz.querySelectorAll('button')].find((item) => item.textContent?.includes(texto));
}

async function enviar(c: Componente, codigo: string): Promise<void> {
  c.codigo.set(codigo);
  await c.procesar(new Event('submit', { bubbles: true }));
}

function activarCamaraConFotograma(camara: CamaraService, fotograma: string): void {
  camara.estado.set('activa');
  vi.spyOn(camara, 'capturarFotograma').mockReturnValue(fotograma);
}

describe('TerminalPagina', () => {
  it('muestra la pantalla de espera con el título a escala de resultado', () => {
    const { raiz } = setup();
    expect(raiz.textContent).toContain(MENSAJES.terminal.paseCredencial);
    expect(raiz.querySelector('input[aria-label="Código de credencial"]')).toBeTruthy();
    expect(raiz.querySelector('h1')?.className).toContain('text-[clamp(2.25rem,8vw,5rem)]');
  });

  it.each(['aprobado', 'aviso'])('el título de %s usa la misma escala máxima', (estado) => {
    const { fixture, raiz, c } = setup();
    c.forzar(estado);
    fixture.detectChanges();

    expect(raiz.querySelector('h1')?.className).toContain('text-[clamp(2rem,8vw,5rem)]');
  });

  it('cambia al resultado aprobado y reproduce sonido', async () => {
    const { fixture, raiz } = setup();
    const reproducir = vi.spyOn(TestBed.inject(SonidosService), 'reproducir');
    botonPorTexto(raiz, MENSAJES.terminal.verAprobado)?.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(raiz.textContent).toContain(MENSAJES.terminal.aprobadoTitulo);
    expect(reproducir).toHaveBeenCalledWith('aprobado');
  });

  it.each([
    ['1234', 'aprobado'],
    ['1235', 'aviso'],
    ['1239', 'sin-conexion'],
    ['1231', 'rechazo'],
  ])('el código %s produce %s con fallback local', async (codigo, esperado) => {
    const { fixture, raiz, c, validar } = setup();
    await enviar(c, codigo);
    fixture.detectChanges();
    expect(raiz.querySelector('[data-estado]')?.getAttribute('data-estado')).toBe(esperado);
    expect(validar).not.toHaveBeenCalled();
  });

  it('valida con cámara activa y muestra la latencia', async () => {
    const { fixture, raiz, c, camara, validar } = setup();
    activarCamaraConFotograma(camara, 'data:image/jpeg;base64,x');
    await enviar(c, '1234');
    fixture.detectChanges();

    expect(validar).toHaveBeenCalledWith({
      codigo_lector: '1234',
      fotograma: 'data:image/jpeg;base64,x',
    });
    expect(c.estadoFacial()).toBe('validado');
    expect(raiz.querySelector('[data-estado]')?.getAttribute('data-estado')).toBe('aprobado');
    const latencia = raiz.querySelector('[data-prueba="latencia-resultado"]');
    expect(latencia?.textContent).toContain('ms');
    expect(latencia?.textContent).toContain(MENSAJES.facial.cumple);
  });

  it('sin cámara usa fallback y marca modo demostración', async () => {
    const { fixture, raiz, c, validar } = setup();
    await enviar(c, '1234');
    fixture.detectChanges();
    expect(c.estadoFacial()).toBe('sinCamara');
    expect(raiz.querySelector('[data-prueba="modo-demo"]')?.textContent).toContain(
      MENSAJES.facial.modoDemo,
    );
    expect(raiz.textContent).toContain(MENSAJES.facial.sinCamara);
    expect(validar).not.toHaveBeenCalled();
  });

  it('sin cámara y sin fallback bloquea el acceso', async () => {
    const { fixture, raiz, c } = setup({ permitirFallback: false });
    await enviar(c, '1234');
    fixture.detectChanges();
    expect(raiz.querySelector('[data-estado]')?.getAttribute('data-estado')).toBe('rechazo');
    expect(raiz.querySelector('[data-prueba="modo-demo"]')).toBeFalsy();
  });

  it('si la captura falla muestra el estado y usa fallback', async () => {
    const { fixture, raiz, c, camara } = setup();
    activarCamaraConFotograma(camara, '');
    vi.spyOn(camara, 'capturarFotograma').mockReturnValue(null);
    await enviar(c, '1234');
    fixture.detectChanges();
    expect(c.estadoFacial()).toBe('sinFotograma');
    expect(raiz.textContent).toContain(MENSAJES.facial.sinFotograma);
    expect(raiz.querySelector('[data-prueba="modo-demo"]')).toBeTruthy();
  });

  it('un error de validación permite reintentar', async () => {
    const { fixture, raiz, c, camara, validar } = setup();
    activarCamaraConFotograma(camara, 'data:image/jpeg;base64,x');
    validar.mockRejectedValueOnce(new Error('boom')).mockResolvedValueOnce('exitoso');

    await enviar(c, '1234');
    fixture.detectChanges();
    expect(c.estado()).toBe('espera');
    expect(c.procesando()).toBe(false);
    expect(raiz.textContent).toContain(MENSAJES.facial.error);

    await enviar(c, '1234');
    fixture.detectChanges();
    expect(raiz.querySelector('[data-estado]')?.getAttribute('data-estado')).toBe('aprobado');
  });

  it('con requiereValidacionFacial=false no llama al repositorio', async () => {
    const { fixture, c, validar } = setup({ requiereFacial: false });
    await enviar(c, '1234');
    fixture.detectChanges();
    expect(validar).not.toHaveBeenCalled();
    expect(c.estadoFacial()).toBe('omitido');
  });

  it('un código vacío no cambia de estado ni suena', async () => {
    const { raiz, c } = setup();
    const reproducir = vi.spyOn(TestBed.inject(SonidosService), 'reproducir');
    await enviar(c, '  --  ');
    expect(c.estado()).toBe('espera');
    expect(raiz.querySelector('[data-estado]')?.getAttribute('data-estado')).toBe('espera');
    expect(reproducir).not.toHaveBeenCalled();
  });

  it('ignora un segundo Enter mientras valida', async () => {
    const { c, validar } = setup();
    const evento = new Event('submit', { bubbles: true });
    c.codigo.set('1234');
    const primera = c.procesar(evento);
    c.procesar(evento);
    await primera;
    expect(c.estado()).toBe('aprobado');
    expect(validar).not.toHaveBeenCalled();
  });

  it('recupera el foco del input al volver a espera', async () => {
    const { fixture, raiz, c } = setup();
    botonPorTexto(raiz, MENSAJES.terminal.verAprobado)?.click();
    fixture.detectChanges();
    c.forzar('espera');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(document.activeElement).toBe(raiz.querySelector('input'));
  });

  it('no roba el foco a un control externo al volver a espera', async () => {
    const { fixture, raiz, c } = setup();
    const externo = document.createElement('button');
    document.body.appendChild(externo);
    externo.focus();
    try {
      botonPorTexto(raiz, MENSAJES.terminal.verAprobado)?.click();
      fixture.detectChanges();
      c.forzar('espera');
      fixture.detectChanges();
      await fixture.whenStable();
      expect(document.activeElement).toBe(externo);
    } finally {
      externo.remove();
    }
  });

  it('el control de sonido expone aria-pressed', () => {
    const { fixture, raiz } = setup();
    const silenciar = raiz.querySelector<HTMLButtonElement>(
      'button[aria-label="Silenciar sonido"]',
    );
    expect(silenciar?.getAttribute('aria-pressed')).toBe('false');
    silenciar?.click();
    fixture.detectChanges();
    expect(
      raiz.querySelector('button[aria-label="Activar sonido"]')?.getAttribute('aria-pressed'),
    ).toBe('true');
  });

  it('muestra el error de cámara sin depender del color', () => {
    const { fixture, raiz } = setup();
    TestBed.inject(CamaraService).estado.set('sin-permiso');
    fixture.detectChanges();
    expect(raiz.textContent).toContain(MENSAJES.camara.sinPermiso);
  });

  it('mantiene el video en el DOM mientras se solicita la cámara', () => {
    const { fixture, raiz, camara } = setup();
    camara.estado.set('solicitando');
    fixture.detectChanges();
    const video = raiz.querySelector('video');
    expect(video).toBeTruthy();
    expect(video?.classList.contains('hidden')).toBe(false);
  });

  it('ofrece reanudar la vista previa cuando el track se desconecta', () => {
    const { fixture, raiz, camara } = setup();
    const reanudar = vi.spyOn(camara, 'reanudar').mockResolvedValue(true);
    camara.estado.set('desconectada');
    fixture.detectChanges();

    expect(raiz.textContent).toContain(MENSAJES.camara.desconectada);
    botonPorTexto(raiz, MENSAJES.camara.reanudar)?.click();
    expect(reanudar).toHaveBeenCalledWith(raiz.querySelector('video'));
  });
});
