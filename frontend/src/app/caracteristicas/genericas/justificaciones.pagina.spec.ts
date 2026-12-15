import { TestBed } from '@angular/core/testing';
import { JustificacionesPagina } from './justificaciones.pagina';
import { AuthService, TokenStorage, crearTokensMock, provideAuth } from '@nucleo/auth';
import { Rol } from '@nucleo/dominio';
import {
  BECAS_REPOSITORY,
  CAFETERIAS_REPOSITORY,
  ESTUDIANTES_REPOSITORY,
  FALTAS_REPOSITORY,
  PERIODOS_REPOSITORY,
  PERMISOS_REPOSITORY,
} from '@nucleo/repositorios';

const PERMISO = {
  id: 7,
  beca_id: 1,
  falta_id: 3,
  estatus: 'pendiente' as const,
  justificante_url: null,
  motivo: 'Enfermedad',
  autorizado_por: null,
  autorizado_at: null,
};

async function setup(rol: Rol) {
  const autorizar = vi.fn(async (id: number) => ({
    ...PERMISO,
    id,
    estatus: 'autorizado' as const,
  }));
  const rechazar = vi.fn(async (id: number) => ({
    ...PERMISO,
    id,
    estatus: 'rechazado' as const,
  }));
  TestBed.configureTestingModule({
    imports: [JustificacionesPagina],
    providers: [
      ...provideAuth(),
      {
        provide: PERMISOS_REPOSITORY,
        useValue: { listar: async () => [PERMISO], crear: vi.fn(), autorizar, rechazar },
      },
      {
        provide: FALTAS_REPOSITORY,
        useValue: { listar: async () => [], anular: vi.fn() },
      },
      {
        provide: BECAS_REPOSITORY,
        useValue: { listar: async () => [], porEstudiante: async () => [], crear: vi.fn() },
      },
      { provide: ESTUDIANTES_REPOSITORY, useValue: { listar: async () => [] } },
      { provide: CAFETERIAS_REPOSITORY, useValue: { listar: async () => [] } },
      {
        provide: PERIODOS_REPOSITORY,
        useValue: {
          listar: async () => [
            {
              id: 1,
              nombre: 'Periodo prueba',
              fecha_inicio: '2026-01-01',
              fecha_fin: '2026-05-01',
              max_faltas: 6,
              umbral_alerta: 5,
              activo: true,
            },
          ],
          periodoActivo: async () => null,
          cafeterias: async () => [],
          actualizarCupo: vi.fn(),
        },
      },
    ],
  });
  TestBed.inject(TokenStorage).set(crearTokensMock(rol));
  const fixture = TestBed.createComponent(JustificacionesPagina);
  await (fixture.componentInstance as unknown as { cargar: () => Promise<void> }).cargar();
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return {
    fixture,
    raiz: fixture.nativeElement as HTMLElement,
    autorizar,
    rechazar,
    auth: TestBed.inject(AuthService),
  };
}

describe('JustificacionesPagina', () => {
  beforeEach(() => sessionStorage.clear());

  it('un admin ve los permisos pero no el botón Autorizar', async () => {
    const { raiz, autorizar, rechazar, auth } = await setup('admin');
    expect(auth.esSuperadmin()).toBe(false);
    expect(raiz.textContent).toContain('Enfermedad');
    expect(raiz.textContent).not.toContain('Autorizar');
    expect(raiz.textContent).not.toContain('Rechazar');
    expect(autorizar).not.toHaveBeenCalled();
    expect(rechazar).not.toHaveBeenCalled();
  });

  it('un superadmin puede autorizar un permiso pendiente', async () => {
    const { fixture, raiz, autorizar } = await setup('superadmin');
    const boton = [...raiz.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Autorizar'),
    );
    expect(boton).toBeTruthy();
    boton?.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(autorizar).toHaveBeenCalledWith(7);
    expect(raiz.textContent).toContain('autorizado');
  });

  it('un superadmin puede rechazar un permiso pendiente', async () => {
    const { fixture, raiz, rechazar } = await setup('superadmin');
    const boton = [...raiz.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Rechazar'),
    );
    expect(boton).toBeTruthy();
    boton?.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(rechazar).toHaveBeenCalledWith(7);
    expect(raiz.textContent).toContain('rechazado');
  });
});
