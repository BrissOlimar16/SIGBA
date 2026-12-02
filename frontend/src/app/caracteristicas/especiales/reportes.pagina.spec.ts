import { TestBed } from '@angular/core/testing';
import { provideMockData } from '@nucleo/datos';
import { MENSAJES } from '@nucleo/mensajes.es';
import { ReportesPagina } from './reportes.pagina';

describe('ReportesPagina', () => {
  it('agrega métricas reales del periodo y marca los intentos como pendientes', async () => {
    TestBed.configureTestingModule({
      imports: [ReportesPagina],
      providers: [...provideMockData()],
    });
    const fixture = TestBed.createComponent(ReportesPagina);
    await fixture.componentInstance.cargar();
    fixture.detectChanges();

    const texto = fixture.nativeElement.textContent as string;
    expect(texto).toContain(MENSAJES.reportes.entregasPeriodo);
    expect(texto).toContain(MENSAJES.reportes.intentosPendiente);
    expect(texto).toContain('Cafetería 1');
  });
});
