import { TestBed } from '@angular/core/testing';
import { provideMockData } from '@nucleo/datos';
import { ALERTAS_REPOSITORY } from '@nucleo/repositorios';
import { Alerta } from '@nucleo/dominio';
import { AlertasPagina } from './alertas.pagina';

const ALERTA: Alerta = {
  id: 4,
  beca_id: 1,
  tipo: 'baja',
  estatus: 'pendiente',
  creada_en: '2026-04-15T12:00:00Z',
  atendida_por: null,
  atendida_en: null,
};

describe('AlertasPagina', () => {
  it('muestra el estado vacío cuando no hay alertas pendientes', async () => {
    TestBed.configureTestingModule({
      imports: [AlertasPagina],
      providers: [...provideMockData()],
    });
    const fixture = TestBed.createComponent(AlertasPagina);
    await fixture.componentInstance.cargar();
    fixture.detectChanges();

    const texto = fixture.nativeElement.textContent as string;
    expect(texto).toContain('Bajas y alertas');
    expect(texto).toContain('No hay alertas para este filtro.');
  });

  it('confirma una baja con motivo y actualiza la alerta', async () => {
    const confirmarBaja = vi.fn(async (id: number, motivo: string) => ({
      ...ALERTA,
      id,
      estatus: 'atendida' as const,
      atendida_por: 1,
      atendida_en: '2026-04-15T12:05:00Z',
      motivo,
    }));
    TestBed.configureTestingModule({
      imports: [AlertasPagina],
      providers: [
        ...provideMockData(),
        {
          provide: ALERTAS_REPOSITORY,
          useValue: {
            listar: async () => [ALERTA],
            marcarAtendida: vi.fn(),
            confirmarBaja,
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(AlertasPagina);
    await fixture.componentInstance.cargar();
    fixture.detectChanges();

    const raiz = fixture.nativeElement as HTMLElement;
    const abrir = [...raiz.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Confirmar baja'),
    );
    abrir?.click();
    fixture.detectChanges();

    const textarea = raiz.querySelector('textarea') as HTMLTextAreaElement;
    textarea.value = 'Faltas acumuladas';
    textarea.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const confirmar = [...raiz.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === 'Confirmar baja' && b !== abrir,
    );
    confirmar?.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(confirmarBaja).toHaveBeenCalledWith(4, 'Faltas acumuladas');
    expect(raiz.textContent).toContain('Baja confirmada y beca cancelada.');
  });
});
