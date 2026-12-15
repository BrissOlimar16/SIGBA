import { TestBed } from '@angular/core/testing';
import { provideMockData } from '@nucleo/datos';
import { UsuariosPagina } from './usuarios.pagina';

describe('UsuariosPagina', () => {
  it('carga el formulario y el listado de cuentas', async () => {
    TestBed.configureTestingModule({
      imports: [UsuariosPagina],
      providers: [...provideMockData()],
    });
    const fixture = TestBed.createComponent(UsuariosPagina);
    await fixture.componentInstance.cargar();
    fixture.detectChanges();

    const texto = fixture.nativeElement.textContent as string;
    expect(texto).toContain('Usuarios del sistema');
    expect(texto).toContain('Nuevo usuario');
    expect(texto).toContain('No hay usuarios registrados.');
  });
});
