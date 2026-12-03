import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideMockData } from '@nucleo/datos';
import { MENSAJES } from '@nucleo/mensajes.es';
import { InicioPagina } from './inicio.pagina';

describe('InicioPagina', () => {
  it('muestra las métricas del periodo activo con datos reales', async () => {
    TestBed.configureTestingModule({
      imports: [InicioPagina],
      providers: [...provideMockData(), provideRouter([])],
    });
    const fixture = TestBed.createComponent(InicioPagina);
    await fixture.componentInstance.cargar();
    fixture.detectChanges();

    const texto = fixture.nativeElement.textContent as string;
    expect(texto).toContain(MENSAJES.inicio.entregasHoy);
    expect(texto).toContain(MENSAJES.inicio.resumenPeriodo);
    expect(texto).toContain('Periodo prueba');
    expect(texto).toContain('Cafetería 1');
  });
});
