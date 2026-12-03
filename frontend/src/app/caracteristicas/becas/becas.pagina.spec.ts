import { TestBed } from '@angular/core/testing';
import { provideMockData } from '@nucleo/datos';
import { MENSAJES } from '@nucleo/mensajes.es';
import { BecasPagina } from './becas.pagina';

describe('BecasPagina', () => {
  it('lista las becas del periodo y la ocupación por cafetería', async () => {
    TestBed.configureTestingModule({
      imports: [BecasPagina],
      providers: [...provideMockData()],
    });
    const fixture = TestBed.createComponent(BecasPagina);
    await fixture.componentInstance.cargar();
    fixture.detectChanges();

    const texto = fixture.nativeElement.textContent as string;
    expect(texto).toContain(MENSAJES.becas.titulo);
    expect(texto).toContain('Cafetería 1');
    expect(texto).toContain(MENSAJES.becas.ocupados);
  });
});
