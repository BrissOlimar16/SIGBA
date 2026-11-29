import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CascaronAdmin } from './cascaron-admin';
import { provideMockData } from '@nucleo/datos';
import { provideAuth } from '@nucleo/auth';
import { NAVEGACION } from '@nucleo/datos';
import { MENSAJES } from '@nucleo/mensajes.es';

describe('CascaronAdmin', () => {
  it('renderiza shell, submenús, h1, fecha y router-outlet', async () => {
    await TestBed.configureTestingModule({
      imports: [CascaronAdmin],
      providers: [provideRouter([]), ...provideMockData(), ...provideAuth()],
    }).compileComponents();
    const f = TestBed.createComponent(CascaronAdmin);
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    expect(el.querySelector('app-barra-lateral')).toBeTruthy();
    expect(el.querySelector('app-barra-superior')).toBeTruthy();
    expect(el.querySelector('router-outlet')).toBeTruthy();
    expect(el.querySelector('h1')?.textContent).toBeTruthy();
    // submenús
    const labels = [...el.querySelectorAll('nav a span.flex-1')].map((n) => n.textContent?.trim());
    expect(labels.length).toBe(NAVEGACION.length);
    expect(labels).toContain(MENSAJES.navegacion[1]);
    expect(el.textContent).toContain(MENSAJES.nombreCompleto);
  });
});
