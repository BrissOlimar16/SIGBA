import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ListaAlumnosPagina } from './lista-alumnos.pagina';
import { MENSAJES } from '@nucleo/mensajes.es';
import { provideMockData } from '@nucleo/datos';

type Componente = {
  cargar: () => Promise<void>;
};

async function setup() {
  TestBed.configureTestingModule({
    imports: [ListaAlumnosPagina],
    providers: [provideRouter([]), ...provideMockData()],
  });
  const fixture = TestBed.createComponent(ListaAlumnosPagina);
  const c = fixture.componentInstance as unknown as Componente;
  await c.cargar();
  fixture.detectChanges();
  return {
    fixture,
    raiz: fixture.nativeElement as HTMLElement,
  };
}

function primerFila(raiz: HTMLElement): HTMLTableRowElement | null {
  return raiz.querySelector<HTMLTableRowElement>('table tbody tr');
}

describe('ListaAlumnosPagina', () => {
  it('usa solo íconos en la columna de acciones', async () => {
    const { raiz } = await setup();
    const acciones = raiz.querySelector('[data-prueba="acciones-alumno"]');

    expect(acciones?.textContent?.trim()).toBe('');
    expect(acciones?.querySelector('a[aria-label="Ficha del alumno"]')).toBeTruthy();
    expect(acciones?.querySelector('button[aria-label="Credencial"]')).toBeTruthy();
    expect(acciones?.querySelector('button[aria-label="Dar de baja"]')).toBeTruthy();
  });

  it('muestra reactivar en lugar de baja para alumnos inactivos', async () => {
    const { raiz } = await setup();
    expect(raiz.querySelector('button[aria-label="Reactivar"]')).toBeTruthy();
  });

  it('las acciones no propagan el clic a la fila', async () => {
    const { fixture, raiz } = await setup();
    const fila = primerFila(raiz);
    const alFila = vi.fn();
    fila?.addEventListener('click', alFila);

    const credencial = fila?.querySelector<HTMLButtonElement>('button[aria-label="Credencial"]');
    credencial?.click();
    fixture.detectChanges();

    expect(alFila).not.toHaveBeenCalled();
    expect(raiz.querySelector('[data-prueba="accion-alumno"]')).toBeTruthy();
    expect(raiz.textContent).toContain(MENSAJES.alumnos.credencialTitulo);
  });

  it('abre el panel de baja sin navegar y expone el nombre del alumno', async () => {
    const { fixture, raiz } = await setup();
    const fila = primerFila(raiz);
    const alFila = vi.fn();
    fila?.addEventListener('click', alFila);

    fila?.querySelector<HTMLButtonElement>('button[aria-label="Dar de baja"]')?.click();
    fixture.detectChanges();

    expect(alFila).not.toHaveBeenCalled();
    expect(raiz.querySelector('[data-prueba="accion-alumno"]')?.textContent).toContain(
      MENSAJES.alumnos.bajaTitulo,
    );
  });
});
