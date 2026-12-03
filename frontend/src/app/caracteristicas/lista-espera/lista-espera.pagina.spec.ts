import { TestBed } from '@angular/core/testing';
import { provideMockData } from '@nucleo/datos';
import { MENSAJES } from '@nucleo/mensajes.es';
import { LISTA_ESPERA_REPOSITORY } from '@nucleo/repositorios';
import { ApiError, ListaEspera } from '@nucleo/dominio';
import { ListaEsperaPagina } from './lista-espera.pagina';

type Senal<T> = {
  (): T;
  set: (valor: T) => void;
};

type Componente = {
  cargar: () => Promise<void>;
  seleccionado: Senal<number | null>;
  entradas: () => ListaEspera[];
  cambiarCafeteria: (entrada: ListaEspera, evento: Event) => void;
  promover: (entrada: ListaEspera) => Promise<void>;
  error: () => string | null;
  aviso: () => string | null;
};

async function setup() {
  TestBed.configureTestingModule({
    imports: [ListaEsperaPagina],
    providers: [...provideMockData()],
  });
  const lista = TestBed.inject(LISTA_ESPERA_REPOSITORY);
  const fixture = TestBed.createComponent(ListaEsperaPagina);
  const c = fixture.componentInstance as unknown as Componente;
  await c.cargar();
  fixture.detectChanges();
  return {
    fixture,
    raiz: fixture.nativeElement as HTMLElement,
    c,
    lista,
  };
}

describe('ListaEsperaPagina', () => {
  it('carga la lista del periodo activo y permite agregar solicitudes', async () => {
    const { raiz } = await setup();

    const texto = raiz.textContent as string;
    expect(texto).toContain(MENSAJES.listaEspera.titulo);
    expect(texto).toContain(MENSAJES.listaEspera.agregar);
  });

  it('promueve una entrada esperando con la cafetería elegida y recarga', async () => {
    const { fixture, raiz, c, lista } = await setup();
    const entrada = await lista.crear({
      periodo_id: 1,
      nombres: 'Ana',
      apellidos: 'Pérez',
      posicion: 1,
    });
    await c.cargar();
    fixture.detectChanges();

    const promover = vi.spyOn(lista, 'promover');
    const listar = vi.spyOn(lista, 'listar');
    const select = raiz.querySelector('[data-prueba="cafeteria-promover"]') as HTMLSelectElement;
    select.value = '2';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    await c.promover(entrada);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(promover).toHaveBeenCalledWith(entrada.id, 2);
    expect(listar).toHaveBeenCalled();
    expect(c.entradas().find((e) => e.id === entrada.id)?.estatus).toBe('promovido');
    expect(raiz.textContent).toContain(MENSAJES.listaEspera.promovida);
    expect(raiz.querySelector(`[data-prueba="promover-${entrada.id}"]`)).toBeFalsy();
  });

  it('solo permite promover entradas con estatus esperando', async () => {
    const { fixture, raiz, c, lista } = await setup();
    const esperando = await lista.crear({
      periodo_id: 1,
      nombres: 'Luis',
      apellidos: 'Soto',
      posicion: 1,
    });
    const descartado = await lista.crear({
      periodo_id: 1,
      nombres: 'Eva',
      apellidos: 'Ruiz',
      posicion: 2,
    });
    await lista.actualizar(descartado.id, { estatus: 'descartado' });
    await c.cargar();
    fixture.detectChanges();

    const promover = vi.spyOn(lista, 'promover');
    const descartadoActualizado = c.entradas().find((e) => e.id === descartado.id);
    await c.promover(descartadoActualizado!);

    expect(promover).not.toHaveBeenCalled();
    expect(raiz.querySelector(`[data-prueba="promover-${descartado.id}"]`)).toBeFalsy();
    expect(raiz.querySelector(`[data-prueba="promover-${esperando.id}"]`)).toBeTruthy();
  });

  it('muestra el detalle de ApiError al fallar la promoción', async () => {
    const { fixture, c, lista } = await setup();
    const entrada = await lista.crear({
      periodo_id: 1,
      nombres: 'Mario',
      apellidos: 'Díaz',
      posicion: 1,
    });
    await c.cargar();
    vi.spyOn(lista, 'promover').mockRejectedValue(
      new ApiError(409, 'No hay cupo disponible en la cafetería seleccionada.'),
    );

    c.cambiarCafeteria(entrada, { target: { value: '1' } } as unknown as Event);
    await c.promover(entrada);
    fixture.detectChanges();

    expect(c.error()).toBe('No hay cupo disponible en la cafetería seleccionada.');
  });
});
