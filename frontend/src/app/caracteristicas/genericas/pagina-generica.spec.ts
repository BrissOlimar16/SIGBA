import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PaginaGenerica } from './pagina-generica';

describe('PaginaGenerica', () => {
  it('no inventa filas falsas; muestra aviso de pendiente de backend', async () => {
    await TestBed.configureTestingModule({
      imports: [PaginaGenerica],
      providers: [
        provideRouter([{ path: '**', component: PaginaGenerica, data: { pagina: 'X' } }]),
      ],
    }).compileComponents();
    const f = TestBed.createComponent(PaginaGenerica);
    f.detectChanges();
    const text = (f.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Pendiente de backend');
  });
});
