import { TestBed } from '@angular/core/testing';
import { WritableSignal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { TerminalPagina } from './terminal.pagina';
import { MENSAJES } from '@nucleo/mensajes.es';
import { CamaraService } from '@nucleo/camara/camara.service';
import { SonidosService } from '@nucleo/audio/sonidos.service';

type Componente = {
  codigo: WritableSignal<string>;
  estado: () => string;
  procesar: (evento: Event) => void;
  forzar: (estado: string) => void;
};

function setup() {
  TestBed.configureTestingModule({
    imports: [TerminalPagina],
    providers: [provideRouter([])],
  });
  const reproducir = vi.spyOn(TestBed.inject(SonidosService), 'reproducir');
  const fixture = TestBed.createComponent(TerminalPagina);
  fixture.detectChanges();
  return {
    fixture,
    raiz: fixture.nativeElement as HTMLElement,
    c: fixture.componentInstance as unknown as Componente,
    reproducir,
  };
}

function botonPorTexto(raiz: HTMLElement, texto: string): HTMLButtonElement | undefined {
  return [...raiz.querySelectorAll('button')].find((item) => item.textContent?.includes(texto));
}

describe('TerminalPagina', () => {
  it('muestra la pantalla de espera', () => {
    const { raiz } = setup();
    expect(raiz.textContent).toContain(MENSAJES.terminal.paseCredencial);
    expect(raiz.querySelector('input[aria-label="Código de credencial"]')).toBeTruthy();
  });

  it('cambia al resultado aprobado y reproduce sonido', async () => {
    const { fixture, raiz, reproducir } = setup();
    const boton = botonPorTexto(raiz, MENSAJES.terminal.verAprobado);
    expect(boton).toBeTruthy();
    boton?.click();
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
  ])('el código %s produce %s', (codigo, esperado) => {
    const { fixture, raiz, c, reproducir } = setup();
    c.codigo.set(codigo);
    raiz.querySelector('form')?.dispatchEvent(new Event('submit', { bubbles: true }));
    fixture.detectChanges();
    expect(raiz.querySelector('[data-estado]')?.getAttribute('data-estado')).toBe(esperado);
    expect(reproducir).toHaveBeenCalledWith(esperado);
  });

  it('un código vacío no cambia de estado ni suena', () => {
    const { raiz, c, reproducir } = setup();
    c.codigo.set('  --  ');
    c.procesar(new Event('submit', { bubbles: true }));
    expect(c.estado()).toBe('espera');
    expect(raiz.querySelector('[data-estado]')?.getAttribute('data-estado')).toBe('espera');
    expect(reproducir).not.toHaveBeenCalled();
  });

  it('ignora un segundo Enter mientras procesa', () => {
    const { c, reproducir } = setup();
    c.codigo.set('1234');
    const evento = new Event('submit', { bubbles: true });
    c.procesar(evento);
    c.procesar(evento);
    expect(reproducir).toHaveBeenCalledTimes(1);
    expect(c.estado()).toBe('aprobado');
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
});
