import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Rol } from '@nucleo/dominio';
import { AuthService, TokenStorage, crearTokensMock, provideAuth } from '@nucleo/auth';
import { NAVEGACION, provideMockData } from '@nucleo/datos';
import { MENSAJES } from '@nucleo/mensajes.es';
import { BarraLateralComponent } from './barra-lateral';

async function setup(rol: Rol | null, enabled: boolean): Promise<HTMLElement> {
  TestBed.configureTestingModule({
    imports: [BarraLateralComponent],
    providers: [provideRouter([]), ...provideMockData(), ...provideAuth()],
  });
  TestBed.inject(AuthService).enabled.set(enabled);
  TestBed.inject(TokenStorage).set(rol ? crearTokensMock(rol) : null);

  const fixture = TestBed.createComponent(BarraLateralComponent);
  fixture.componentRef.setInput('abierta', true);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

function etiquetas(raiz: HTMLElement): string[] {
  return [...raiz.querySelectorAll('nav a span.flex-1')].map((n) => n.textContent?.trim() ?? '');
}

describe('BarraLateralComponent', () => {
  beforeEach(() => sessionStorage.clear());

  it('con enabled=false muestra el menú completo de la maqueta', async () => {
    const raiz = await setup(null, false);
    expect(etiquetas(raiz)).toHaveLength(NAVEGACION.length);
  });

  it('superadmin ve todas las opciones', async () => {
    const raiz = await setup('superadmin', true);
    expect(etiquetas(raiz)).toHaveLength(NAVEGACION.length);
  });

  it('admin no ve usuarios, configuración ni bitácora', async () => {
    const raiz = await setup('admin', true);
    const visibles = etiquetas(raiz);
    expect(visibles).toContain(MENSAJES.navegacion[1]);
    expect(visibles).toContain(MENSAJES.navegacion[2]);
    expect(visibles).not.toContain(MENSAJES.navegacion[11]);
    expect(visibles).not.toContain(MENSAJES.navegacion[12]);
    expect(visibles).not.toContain(MENSAJES.navegacion[13]);
  });

  it('cafetería no ve opciones de /admin pero conserva la terminal', async () => {
    const raiz = await setup('cafeteria', true);
    expect(etiquetas(raiz)).toEqual([]);
    expect(raiz.querySelector('a[href="/terminal"]')).toBeTruthy();
    expect(raiz.textContent).toContain(MENSAJES.terminalCafeteria);
  });

  it('un rol desconocido no muestra enlaces de /admin', async () => {
    const raiz = await setup('invitado' as Rol, true);
    expect(etiquetas(raiz)).toEqual([]);
  });
});
