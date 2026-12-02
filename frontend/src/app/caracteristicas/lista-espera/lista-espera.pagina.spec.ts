import { TestBed } from '@angular/core/testing';
import { provideMockData } from '@nucleo/datos';
import { MENSAJES } from '@nucleo/mensajes.es';
import { ListaEsperaPagina } from './lista-espera.pagina';

describe('ListaEsperaPagina', () => {
  it('carga la lista del periodo activo y permite agregar solicitudes', async () => {
    TestBed.configureTestingModule({
      imports: [ListaEsperaPagina],
      providers: [...provideMockData()],
    });
    const fixture = TestBed.createComponent(ListaEsperaPagina);
    await fixture.componentInstance.cargar();
    fixture.detectChanges();

    const texto = fixture.nativeElement.textContent as string;
    expect(texto).toContain(MENSAJES.listaEspera.titulo);
    expect(texto).toContain(MENSAJES.listaEspera.agregar);
  });
});
