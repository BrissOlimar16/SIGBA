import { TestBed } from '@angular/core/testing';
import { provideMockData } from '@nucleo/datos';
import { AuditoriaPagina } from './auditoria.pagina';

describe('AuditoriaPagina', () => {
  it('muestra la bitácora sin eventos', async () => {
    TestBed.configureTestingModule({
      imports: [AuditoriaPagina],
      providers: [...provideMockData()],
    });
    const fixture = TestBed.createComponent(AuditoriaPagina);
    await fixture.componentInstance.cargar();
    fixture.detectChanges();

    const texto = fixture.nativeElement.textContent as string;
    expect(texto).toContain('Bitácora de auditoría');
    expect(texto).toContain('No hay eventos para la búsqueda actual.');
  });
});
