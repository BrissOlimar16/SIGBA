import { TestBed } from '@angular/core/testing';
import { provideMockData } from '@nucleo/datos';
import { MENSAJES } from '@nucleo/mensajes.es';
import { ConfiguracionPagina } from './configuracion.pagina';

describe('ConfiguracionPagina', () => {
  it('muestra horarios por cafetería y oculta los parámetros no persistentes', async () => {
    TestBed.configureTestingModule({
      imports: [ConfiguracionPagina],
      providers: [...provideMockData()],
    });
    const fixture = TestBed.createComponent(ConfiguracionPagina);
    await (fixture.componentInstance as unknown as { cargar: () => Promise<void> }).cargar();
    fixture.detectChanges();

    const texto = fixture.nativeElement.textContent as string;
    expect(texto).toContain(MENSAJES.configuracion.horarios);
    expect(texto).toContain('desayuno');
    expect(texto).toContain(MENSAJES.configuracion.guardar);
    expect(texto).toContain(MENSAJES.configuracion.soloLectura);
    expect(texto).not.toContain(MENSAJES.configuracion.maximoFaltas);
  });
});
