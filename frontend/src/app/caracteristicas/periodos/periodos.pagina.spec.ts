import { TestBed } from '@angular/core/testing';
import { provideMockData } from '@nucleo/datos';
import { MENSAJES } from '@nucleo/mensajes.es';
import { PeriodosPagina } from './periodos.pagina';

describe('PeriodosPagina', () => {
  it('muestra el periodo activo y el cupo por cafetería', async () => {
    TestBed.configureTestingModule({
      imports: [PeriodosPagina],
      providers: [...provideMockData()],
    });
    const fixture = TestBed.createComponent(PeriodosPagina);
    await fixture.componentInstance.cargar();
    fixture.detectChanges();

    const texto = fixture.nativeElement.textContent as string;
    expect(texto).toContain('Periodo prueba');
    expect(texto).toContain('Cafetería 1');
    expect(texto).toContain(MENSAJES.periodos.guardar);
    expect(texto).toContain(MENSAJES.periodos.guardarPeriodo);
    expect(texto).toContain(MENSAJES.periodos.parciales);
    expect(texto).toContain('2026-02-28');
    expect(texto).toContain(MENSAJES.periodos.crear);
  });
});
