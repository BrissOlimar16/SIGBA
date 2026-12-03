import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ListaAlumnosPagina, TAMANO_PAGINA } from './lista-alumnos.pagina';
import { MENSAJES } from '@nucleo/mensajes.es';
import { provideMockData } from '@nucleo/datos';
import {
  ESTUDIANTES_REPOSITORY,
  FALTAS_REPOSITORY,
  ROSTROS_REPOSITORY,
} from '@nucleo/repositorios';
import { EstudianteOut, FiltroEstudiantes, FiltroFaltas } from '@nucleo/dominio';

type Componente = {
  cargar: () => Promise<void>;
  cambiarPagina: (pagina: number) => Promise<void>;
  filtros: {
    controls: Record<string, { setValue: (valor: string) => void; value: string }>;
  };
  pagina: () => number;
  totalPaginas: () => number;
};

type Opciones = {
  estudiantes?: EstudianteOut[];
};

function estudiantesDemo(cantidad: number): EstudianteOut[] {
  return Array.from({ length: cantidad }, (_, indice) => ({
    id: indice + 1,
    matricula: `M${String(indice + 1).padStart(3, '0')}`,
    nombres: `Alumno ${indice + 1}`,
    apellidos: 'Demo',
    carrera_codigo: 'GEN',
    carrera_nombre: 'General',
    contacto: null,
    codigo_lector: null,
    origen: 'manual' as const,
    verificado_externo: false,
    activo: true,
  }));
}

async function setup(opciones: Opciones = {}) {
  const estudiantes = opciones.estudiantes;
  const repositorioPersonalizado = estudiantes
    ? [
        {
          provide: ESTUDIANTES_REPOSITORY,
          useValue: { listar: async () => estudiantes },
        },
      ]
    : [];

  TestBed.configureTestingModule({
    imports: [ListaAlumnosPagina],
    providers: [provideRouter([]), ...provideMockData(), ...repositorioPersonalizado],
  });
  const repo = TestBed.inject(ESTUDIANTES_REPOSITORY);
  const faltas = TestBed.inject(FALTAS_REPOSITORY);
  const rostros = TestBed.inject(ROSTROS_REPOSITORY);
  const fixture = TestBed.createComponent(ListaAlumnosPagina);
  const c = fixture.componentInstance as unknown as Componente;
  await c.cargar();
  fixture.detectChanges();
  return {
    fixture,
    raiz: fixture.nativeElement as HTMLElement,
    c,
    repo,
    faltas,
    rostros,
  };
}

function primerFila(raiz: HTMLElement): HTMLTableRowElement | null {
  return raiz.querySelector<HTMLTableRowElement>('table tbody tr');
}

function filas(raiz: HTMLElement): HTMLTableRowElement[] {
  return Array.from(raiz.querySelectorAll<HTMLTableRowElement>('table tbody tr'));
}

function botonPagina(raiz: HTMLElement, prueba: string): HTMLButtonElement | null {
  return raiz.querySelector<HTMLButtonElement>(`[data-prueba="${prueba}"] button`);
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

  it('tiene un filtro visible de nombres y lo envía al repositorio', async () => {
    const { fixture, raiz, c, repo } = await setup();
    const listar = vi.spyOn(repo, 'listar');
    const entrada = raiz.querySelector<HTMLInputElement>('input[formcontrolname="nombres"]');

    expect(entrada).toBeTruthy();
    expect(entrada?.getAttribute('placeholder')).toBe(MENSAJES.alumnos.buscar);

    c.filtros.controls['nombres'].setValue('Ana');
    await c.cargar();
    fixture.detectChanges();

    expect(listar).toHaveBeenLastCalledWith(expect.objectContaining({ nombres: 'Ana' }));
    expect(filas(raiz)).toHaveLength(1);
    expect(filas(raiz)[0].textContent).toContain('Ana Paula');
  });

  it('muestra como máximo la página actual de 10 alumnos y el rango correcto', async () => {
    const { raiz, c } = await setup({ estudiantes: estudiantesDemo(15) });

    expect(TAMANO_PAGINA).toBe(10);
    expect(filas(raiz)).toHaveLength(10);
    expect(c.pagina()).toBe(1);
    expect(c.totalPaginas()).toBe(2);
    expect(raiz.querySelector('[data-prueba="rango-alumnos"]')?.textContent).toContain(
      'Mostrando 1–10 de 15',
    );
    expect(botonPagina(raiz, 'pagina-anterior')?.disabled).toBe(true);
    expect(botonPagina(raiz, 'pagina-siguiente')?.disabled).toBe(false);
  });

  it('cambia de página, actualiza el rango y deshabilita los botones en los extremos', async () => {
    const { fixture, raiz, c } = await setup({ estudiantes: estudiantesDemo(15) });

    await c.cambiarPagina(2);
    fixture.detectChanges();

    expect(c.pagina()).toBe(2);
    expect(filas(raiz)).toHaveLength(5);
    expect(raiz.querySelector('[data-prueba="rango-alumnos"]')?.textContent).toContain(
      'Mostrando 11–15 de 15',
    );
    expect(raiz.querySelector('[data-prueba="pagina-actual"]')?.textContent).toContain(
      'Página 2 de 2',
    );
    expect(botonPagina(raiz, 'pagina-anterior')?.disabled).toBe(false);
    expect(botonPagina(raiz, 'pagina-siguiente')?.disabled).toBe(true);
  });

  it('vuelve a la página 1 al recargar o filtrar', async () => {
    const { c } = await setup({ estudiantes: estudiantesDemo(15) });

    await c.cambiarPagina(2);
    expect(c.pagina()).toBe(2);

    await c.cargar();
    expect(c.pagina()).toBe(1);
  });

  it('pide faltas y rostros solo de la página visible y reutiliza la caché al volver', async () => {
    const { fixture, c, faltas, rostros } = await setup({ estudiantes: estudiantesDemo(15) });
    const listarFaltas = vi.spyOn(faltas, 'listar');
    const porEstudiante = vi.spyOn(rostros, 'porEstudiante');

    await c.cargar();
    expect(listarFaltas).toHaveBeenCalledTimes(TAMANO_PAGINA);
    expect(porEstudiante).toHaveBeenCalledTimes(TAMANO_PAGINA);
    const idsPagina1 = listarFaltas.mock.calls.map(
      ([filtro]: [FiltroFaltas?]) => filtro?.estudiante_id,
    );
    expect(new Set(idsPagina1).size).toBe(TAMANO_PAGINA);

    await c.cambiarPagina(2);
    fixture.detectChanges();
    expect(listarFaltas).toHaveBeenCalledTimes(15);
    expect(porEstudiante).toHaveBeenCalledTimes(15);
    const idsPagina2 = listarFaltas.mock.calls
      .slice(TAMANO_PAGINA)
      .map(([filtro]: [FiltroFaltas?]) => filtro?.estudiante_id);
    expect(new Set(idsPagina2).size).toBe(5);
    expect(idsPagina2.every((id) => !idsPagina1.includes(id))).toBe(true);

    await c.cambiarPagina(1);
    fixture.detectChanges();
    expect(listarFaltas).toHaveBeenCalledTimes(15);
    expect(porEstudiante).toHaveBeenCalledTimes(15);
  });

  it('limpiar borra también el filtro de nombres', async () => {
    const { c } = await setup();
    c.filtros.controls['nombres'].setValue('Ana');

    (c as unknown as { limpiar: () => void }).limpiar();

    expect(c.filtros.controls['nombres'].value).toBe('');
  });

  it('el repositorio recibe los filtros de matrícula y estado sin nombres vacíos', async () => {
    const { c, repo } = await setup();
    const listar = vi.spyOn(repo, 'listar');
    const filtro: FiltroEstudiantes = { matricula: '2024', activo: true };

    c.filtros.controls['matricula'].setValue(filtro.matricula!);
    c.filtros.controls['activo'].setValue('true');
    c.filtros.controls['nombres'].setValue('   ');
    await c.cargar();

    expect(listar).toHaveBeenLastCalledWith(filtro);
  });
});
