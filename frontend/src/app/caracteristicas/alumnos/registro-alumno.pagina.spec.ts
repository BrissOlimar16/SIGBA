import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RegistroAlumnoPagina } from './registro-alumno.pagina';
import { provideMockData } from '@nucleo/datos';
import { ESTUDIANTES_REPOSITORY } from '@nucleo/repositorios';

type Componente = {
  pasoActivo: () => number;
  form: {
    controls: { codigo_lector: { setValue: (valor: string) => void } };
  };
  alEnterCodigo: (evento: KeyboardEvent) => void;
};

function setup() {
  TestBed.configureTestingModule({
    imports: [RegistroAlumnoPagina],
    providers: [provideRouter([]), ...provideMockData()],
  });
  const crear = vi.spyOn(TestBed.inject(ESTUDIANTES_REPOSITORY), 'crear');
  const fixture = TestBed.createComponent(RegistroAlumnoPagina);
  fixture.detectChanges();
  return {
    fixture,
    raiz: fixture.nativeElement as HTMLElement,
    c: fixture.componentInstance as unknown as Componente,
    crear,
  };
}

function enter(raiz: HTMLElement): KeyboardEvent {
  const evento = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
  raiz.querySelector<HTMLInputElement>('#codigo_lector')?.dispatchEvent(evento);
  return evento;
}

describe('RegistroAlumnoPagina', () => {
  it('Enter con 10 dígitos avanza y deja el foco en Matrícula', () => {
    const { fixture, raiz, c, crear } = setup();
    c.form.controls.codigo_lector.setValue('1234567890');
    const evento = enter(raiz);

    expect(evento.defaultPrevented).toBe(true);
    expect(c.pasoActivo()).toBe(1);
    expect(document.activeElement?.id).toBe('matricula');
    expect(raiz.querySelector('#matricula')).toBeTruthy();
    expect(crear).not.toHaveBeenCalled();
    fixture.detectChanges();
  });

  it('Enter con código incompleto no avanza', () => {
    const { raiz, c } = setup();
    c.form.controls.codigo_lector.setValue('123');
    enter(raiz);
    expect(c.pasoActivo()).toBe(0);
    expect(raiz.querySelector('#matricula')).toBeFalsy();
  });

  it('un Enter duplicado no avanza dos veces', () => {
    const { raiz, c } = setup();
    c.form.controls.codigo_lector.setValue('1234567890');
    const evento = enter(raiz);
    c.alEnterCodigo(evento);
    expect(c.pasoActivo()).toBe(1);
  });

  it('la tecla de composición no se interpreta como Enter', () => {
    const { raiz, c } = setup();
    c.form.controls.codigo_lector.setValue('1234567890');
    const evento = new KeyboardEvent('keydown', {
      key: 'Enter',
      isComposing: true,
      bubbles: true,
      cancelable: true,
    });
    raiz.querySelector('#codigo_lector')?.dispatchEvent(evento);
    expect(c.pasoActivo()).toBe(0);
    expect(evento.defaultPrevented).toBe(false);
  });
});
