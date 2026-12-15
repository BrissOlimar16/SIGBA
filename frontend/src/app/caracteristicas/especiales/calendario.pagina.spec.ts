import { TestBed } from '@angular/core/testing';
import { provideMockData } from '@nucleo/datos';
import { CalendarioPagina } from './calendario.pagina';

describe('CalendarioPagina', () => {
  it('carga periodos y muestra el formulario de días inhábiles', async () => {
    TestBed.configureTestingModule({
      imports: [CalendarioPagina],
      providers: [...provideMockData()],
    });
    const fixture = TestBed.createComponent(CalendarioPagina);
    await fixture.componentInstance.cargar();
    fixture.detectChanges();

    const texto = fixture.nativeElement.textContent as string;
    expect(texto).toContain('Calendario de servicios');
    expect(texto).toContain('Agregar día inhábil');
    expect(texto).toContain('No hay días inhábiles registrados.');
  });
});
