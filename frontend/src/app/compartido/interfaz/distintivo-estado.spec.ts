import { TestBed } from '@angular/core/testing';
import { DistintivoEstadoComponent } from './distintivo-estado';

describe('DistintivoEstadoComponent', () => {
  it('renderiza y mapea tipo', async () => {
    await TestBed.configureTestingModule({
      imports: [DistintivoEstadoComponent],
    }).compileComponents();
    const f = TestBed.createComponent(DistintivoEstadoComponent);
    f.componentRef.setInput('tipo', 'autorizado');
    f.detectChanges();
    expect((f.nativeElement as HTMLElement).querySelector('span')?.className).toContain(
      'bg-exito-tinte',
    );
  });
});
