import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { DetalleAlumnoPagina } from './detalle-alumno.pagina';
import { MENSAJES } from '@nucleo/mensajes.es';
import { provideMockData } from '@nucleo/datos';
import { BECAS_REPOSITORY, ESTUDIANTES_REPOSITORY } from '@nucleo/repositorios';
import { ApiError, Beca } from '@nucleo/dominio';

type Senal<T> = {
  (): T;
  set: (valor: T) => void;
};

type Componente = {
  editando: () => boolean;
  cargar: () => Promise<void>;
  form: {
    controls: {
      nombres: { setValue: (valor: string) => void };
      apellidos: { setValue: (valor: string) => void };
      contacto: { setValue: (valor: string) => void };
    };
  };
  guardar: () => Promise<void>;
  beca: () => Beca | null;
  becaCancelable: () => boolean;
  periodoBecaId: Senal<number | null>;
  cafeteriaBecaId: Senal<number | null>;
  motivoCancelacion: Senal<string>;
  accionError: () => string | null;
  reasignarBeca: () => Promise<void>;
  cancelarBeca: () => Promise<void>;
};

async function setup(id = '1') {
  TestBed.configureTestingModule({
    imports: [DetalleAlumnoPagina],
    providers: [provideRouter([]), ...provideMockData()],
  });
  const repo = TestBed.inject(ESTUDIANTES_REPOSITORY);
  const becas = TestBed.inject(BECAS_REPOSITORY);
  const actualizar = vi.spyOn(repo, 'actualizar');
  const fixture = TestBed.createComponent(DetalleAlumnoPagina);
  fixture.componentRef.setInput('id', id);
  fixture.detectChanges();
  const c = fixture.componentInstance as unknown as Componente;
  await c.cargar();
  fixture.detectChanges();
  return {
    fixture,
    raiz: fixture.nativeElement as HTMLElement,
    c,
    actualizar,
    becas,
  };
}

describe('DetalleAlumnoPagina', () => {
  it('edita los datos del alumno con PATCH al repositorio', async () => {
    const { fixture, raiz, c, actualizar } = await setup();
    expect(raiz.querySelector('[data-prueba="edicion-alumno"]')).toBeFalsy();

    [...raiz.querySelectorAll('button')]
      .find((boton) => boton.textContent?.includes(MENSAJES.alumnos.editarDatos))
      ?.click();
    fixture.detectChanges();
    expect(c.editando()).toBe(true);
    expect(raiz.querySelector('[data-prueba="edicion-alumno"]')).toBeTruthy();

    c.form.controls.nombres.setValue('María Fernanda Editada');
    c.form.controls.contacto.setValue('9511234567');
    await c.guardar();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(actualizar).toHaveBeenCalledWith(
      1,
      expect.objectContaining({
        nombres: 'María Fernanda Editada',
        contacto: '9511234567',
      }),
    );
    expect(c.editando()).toBe(false);
    expect(raiz.textContent).toContain(MENSAJES.alumnos.guardado);
    expect(raiz.textContent).toContain('María Fernanda Editada');
  });

  it('reasigna periodo y cafetería y recarga la ficha', async () => {
    const { fixture, raiz, c, becas } = await setup();
    const reasignar = vi.spyOn(becas, 'reasignar');
    const porEstudiante = vi.spyOn(becas, 'porEstudiante');

    c.periodoBecaId.set(1);
    c.cafeteriaBecaId.set(2);
    await c.reasignarBeca();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(reasignar).toHaveBeenCalledWith(1, { periodo_id: 1, cafeteria_id: 2 });
    expect(porEstudiante).toHaveBeenCalled();
    expect(c.beca()?.cafeteria_id).toBe(2);
    expect(raiz.textContent).toContain(MENSAJES.alumnos.becaReasignada);
  });

  it('cancela la beca activa con motivo y recarga la ficha', async () => {
    const { fixture, raiz, c, becas } = await setup();
    const cancelar = vi.spyOn(becas, 'cancelar');
    const porEstudiante = vi.spyOn(becas, 'porEstudiante');

    c.motivoCancelacion.set('Baja voluntaria');
    await c.cancelarBeca();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(cancelar).toHaveBeenCalledWith(1, 'Baja voluntaria');
    expect(porEstudiante).toHaveBeenCalled();
    expect(c.beca()?.estatus).toBe('cancelada');
    expect(c.becaCancelable()).toBe(false);
    expect(raiz.textContent).toContain(MENSAJES.alumnos.becaCancelada);
  });

  it('exige motivo antes de cancelar la beca', async () => {
    const { c, becas } = await setup();
    const cancelar = vi.spyOn(becas, 'cancelar');

    c.motivoCancelacion.set('   ');
    await c.cancelarBeca();

    expect(cancelar).not.toHaveBeenCalled();
    expect(c.accionError()).toBe(MENSAJES.alumnos.motivoBecaRequerido);
  });

  it('muestra el detalle de ApiError al fallar la reasignación', async () => {
    const { fixture, raiz, c, becas } = await setup();
    vi.spyOn(becas, 'reasignar').mockRejectedValue(
      new ApiError(409, 'No hay cupo disponible en la cafetería seleccionada.'),
    );

    c.periodoBecaId.set(1);
    c.cafeteriaBecaId.set(2);
    await c.reasignarBeca();
    fixture.detectChanges();

    expect(c.accionError()).toBe('No hay cupo disponible en la cafetería seleccionada.');
    expect(raiz.textContent).toContain('No hay cupo disponible en la cafetería seleccionada.');
  });
});
