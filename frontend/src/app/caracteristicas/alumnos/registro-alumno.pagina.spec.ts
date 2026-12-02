import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RegistroAlumnoPagina } from './registro-alumno.pagina';
import { provideMockData } from '@nucleo/datos';
import { ESTUDIANTES_REPOSITORY } from '@nucleo/repositorios';
import { ApiError, EstudianteExternoOut, RegistroEstudianteOut } from '@nucleo/dominio';

type Componente = {
  pasoActivo: () => number;
  guardado: () => boolean;
  verificadoExterno: () => boolean;
  errorRfid: () => string | null;
  form: {
    controls: {
      codigo_lector: { setValue: (valor: string) => void; value: string };
      matricula: { value: string };
      nombres: { value: string };
    };
    patchValue: (valor: Record<string, unknown>) => void;
  };
  alEnterCodigo: (evento: KeyboardEvent) => Promise<void>;
  guardar: () => Promise<void>;
};

const EXTERNO: EstudianteExternoOut = {
  matricula: 'A123456',
  nombres: 'Ana Pérez',
  licenciatura_codigo: 'MSP09',
  tipo_persona: 'alumno',
  rfid: '1234567890',
  carrera_nombre: 'Maestría en Salud Pública',
};

function setup() {
  TestBed.configureTestingModule({
    imports: [RegistroAlumnoPagina],
    providers: [provideRouter([]), ...provideMockData()],
  });
  const repo = TestBed.inject(ESTUDIANTES_REPOSITORY);
  const crear = vi.spyOn(repo, 'crear');
  const registrar = vi.spyOn(repo, 'registrar');
  const fixture = TestBed.createComponent(RegistroAlumnoPagina);
  fixture.detectChanges();
  return {
    fixture,
    raiz: fixture.nativeElement as HTMLElement,
    c: fixture.componentInstance as unknown as Componente,
    repo,
    crear,
    registrar,
  };
}

function enter(): KeyboardEvent {
  return new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
}

describe('RegistroAlumnoPagina', () => {
  it('Enter con 10 dígitos avanza y deja el foco en Matrícula', async () => {
    const { fixture, raiz, c, crear } = setup();
    const evento = enter();
    c.form.controls.codigo_lector.setValue('1234567890');

    await c.alEnterCodigo(evento);
    fixture.detectChanges();

    expect(evento.defaultPrevented).toBe(true);
    expect(c.pasoActivo()).toBe(1);
    expect(document.activeElement?.id).toBe('matricula');
    expect(raiz.querySelector('#matricula')).toBeTruthy();
    expect(crear).not.toHaveBeenCalled();
  });

  it('Enter con código incompleto no avanza', async () => {
    const { fixture, raiz, c } = setup();
    c.form.controls.codigo_lector.setValue('123');

    await c.alEnterCodigo(enter());
    fixture.detectChanges();

    expect(c.pasoActivo()).toBe(0);
    expect(raiz.querySelector('#matricula')).toBeFalsy();
  });

  it('un Enter duplicado no avanza dos veces', async () => {
    const { c } = setup();
    c.form.controls.codigo_lector.setValue('1234567890');

    await c.alEnterCodigo(enter());
    await c.alEnterCodigo(enter());

    expect(c.pasoActivo()).toBe(1);
  });

  it('la tecla de composición no se interpreta como Enter', async () => {
    const { c } = setup();
    c.form.controls.codigo_lector.setValue('1234567890');
    const evento = new KeyboardEvent('keydown', {
      key: 'Enter',
      isComposing: true,
      bubbles: true,
      cancelable: true,
    });

    await c.alEnterCodigo(evento);

    expect(c.pasoActivo()).toBe(0);
    expect(evento.defaultPrevented).toBe(false);
  });

  it('RFID verificado en el padrón llena la matrícula y confirma los datos', async () => {
    const { fixture, c, repo } = setup();
    vi.spyOn(repo, 'buscarExternos').mockResolvedValue([EXTERNO]);
    c.form.controls.codigo_lector.setValue('1234567890');

    await c.alEnterCodigo(enter());
    fixture.detectChanges();

    expect(c.pasoActivo()).toBe(1);
    expect(c.verificadoExterno()).toBe(true);
    expect(c.form.controls.matricula.value).toBe(EXTERNO.matricula);
    expect(c.form.controls.nombres.value).toBe(EXTERNO.nombres);
  });

  it('RFID duplicado en el padrón no avanza y muestra conflicto', async () => {
    const { fixture, c, repo } = setup();
    vi.spyOn(repo, 'buscarExternos').mockResolvedValue([EXTERNO, { ...EXTERNO, matricula: 'B1' }]);
    c.form.controls.codigo_lector.setValue('1234567890');

    await c.alEnterCodigo(enter());
    fixture.detectChanges();

    expect(c.pasoActivo()).toBe(0);
    expect(c.errorRfid()).toBeTruthy();
  });

  it('padrón no disponible bloquea el avance y permite registro manual', async () => {
    const { fixture, c, repo } = setup();
    vi.spyOn(repo, 'buscarExternos').mockRejectedValue(
      new ApiError(503, 'Padrón universitario no disponible.'),
    );
    c.form.controls.codigo_lector.setValue('1234567890');

    await c.alEnterCodigo(enter());
    fixture.detectChanges();

    expect(c.pasoActivo()).toBe(0);
    expect(c.errorRfid()).toContain('padrón');
  });

  it('guarda con periodo y cafetería y muestra el resultado', async () => {
    const { fixture, c, registrar } = setup();
    const resultado: RegistroEstudianteOut = {
      estudiante: {
        id: 99,
        matricula: 'A123456',
        nombres: 'Ana Pérez',
        apellidos: '',
        carrera_codigo: 'MSP09',
        carrera_nombre: 'Maestría en Salud Pública',
        contacto: null,
        codigo_lector: '1234567890',
        origen: 'externo',
        verificado_externo: true,
        activo: true,
      },
      beca: null,
      lista_espera_id: 7,
      mensaje: 'Alumno registrado. Sin cupo: quedó en lista de espera.',
    };
    registrar.mockResolvedValue(resultado);
    c.form.patchValue({
      matricula: 'A123456',
      nombres: 'Ana Pérez',
      codigo_lector: '1234567890',
      periodo_id: 1,
      cafeteria_id: 1,
    });

    await c.guardar();
    fixture.detectChanges();

    expect(registrar).toHaveBeenCalledWith(
      expect.objectContaining({
        matricula: 'A123456',
        periodo_id: 1,
        cafeteria_id: 1,
        codigo_lector: '1234567890',
      }),
    );
    expect(c.guardado()).toBe(true);
  });
});
