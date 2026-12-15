import { TestBed } from '@angular/core/testing';
import { provideMockData } from '@nucleo/datos';
import { MENSAJES } from '@nucleo/mensajes.es';
import { CasosPagina } from './casos.pagina';

describe('CasosPagina', () => {
  it('muestra los intentos de verificación y los filtros', async () => {
    TestBed.configureTestingModule({
      imports: [CasosPagina],
      providers: [...provideMockData()],
    });
    const fixture = TestBed.createComponent(CasosPagina);
    await fixture.componentInstance.cargar();
    fixture.detectChanges();

    const texto = fixture.nativeElement.textContent as string;
    expect(texto).toContain(MENSAJES.casos.titulo);
    expect(texto).toContain(MENSAJES.casos.fechaDesde);
    expect(texto).toContain('fallido');
    expect(texto).toContain('42%');
  });
});
