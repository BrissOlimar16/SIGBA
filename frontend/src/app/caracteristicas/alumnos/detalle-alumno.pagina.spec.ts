import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { DetalleAlumnoPagina } from './detalle-alumno.pagina';
import { MENSAJES } from '@nucleo/mensajes.es';
import { provideMockData } from '@nucleo/datos';
import { ESTUDIANTES_REPOSITORY } from '@nucleo/repositorios';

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
};

async function setup(id = '1') {
  TestBed.configureTestingModule({
    imports: [DetalleAlumnoPagina],
    providers: [provideRouter([]), ...provideMockData()],
  });
  const repo = TestBed.inject(ESTUDIANTES_REPOSITORY);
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
});
