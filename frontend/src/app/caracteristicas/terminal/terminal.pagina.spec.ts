import { TestBed } from '@angular/core/testing';
import { WritableSignal } from '@angular/core';
import { Router, provideRouter } from '@angular/router';
import { TerminalPagina } from './terminal.pagina';
import { MENSAJES } from '@nucleo/mensajes.es';
import { CamaraService } from '@nucleo/camara/camara.service';
import { SonidosService } from '@nucleo/audio/sonidos.service';
import { provideMockData } from '@nucleo/datos';
import { AuthService, TokenStorage, crearTokensMock } from '@nucleo/auth';
import { ApiError, CredencialResuelta, Rol, TipoServicioOut } from '@nucleo/dominio';
import {
  ASISTENCIA_REPOSITORY,
  ESTUDIANTES_REPOSITORY,
  FACIAL_REPOSITORY,
  TIPOS_SERVICIO_REPOSITORY,
} from '@nucleo/repositorios';

type Componente = {
  codigo: WritableSignal<string>;
  motivo: WritableSignal<string>;
  estado: () => string;
  estadoFacial: () => string;
  procesando: () => boolean;
  credencial: () => CredencialResuelta | null;
  errorResolucion: () => string | null;
  esCafeteria: () => boolean;
  nombreCafeteria: () => string;
  procesar: (evento: Event) => Promise<void>;
  alTeclear: (evento: KeyboardEvent) => void;
  confirmar: () => Promise<void>;
  registrarContingencia: () => Promise<void>;
  cancelar: () => void;
  forzar: (estado: string) => void;
  cerrarSesion: () => Promise<void>;
};

interface Opciones {
  requiereFacial?: boolean;
  permitirContingencia?: boolean;
  authEnabled?: boolean;
  rol?: Rol | null;
  tiposServicio?: TipoServicioOut[];
}

const CODIGO = '1234567890';
const RESUELTA: CredencialResuelta = {
  estudiante_id: 1,
  matricula: '202410284',
  nombre_completo: 'María Fernanda García López',
  codigo_lector: CODIGO,
  activo: true,
  beca_id: 9,
  cafeteria_id: 1,
  cafeteria_nombre: 'Cafetería 1',
  mensaje: 'Credencial activa',
};

function setup(opciones: Opciones = {}) {
  TestBed.configureTestingModule({
    imports: [TerminalPagina],
    providers: [provideRouter([]), ...provideMockData()],
  });
  const auth = TestBed.inject(AuthService);
  auth.enabled.set(opciones.authEnabled ?? false);
  if (opciones.rol !== undefined) {
    TestBed.inject(TokenStorage).set(opciones.rol ? crearTokensMock(opciones.rol) : null);
  }
  const resolver = vi
    .spyOn(TestBed.inject(ESTUDIANTES_REPOSITORY), 'resolverCredencial')
    .mockImplementation(async (codigo: string) => {
      if (codigo === CODIGO) return RESUELTA;
      throw new ApiError(404, 'Credencial no encontrada o inactiva');
    });
  const registrar = vi.spyOn(TestBed.inject(ASISTENCIA_REPOSITORY), 'registrar');
  const contingencia = vi.spyOn(TestBed.inject(ASISTENCIA_REPOSITORY), 'contingencia');
  const validar = vi.spyOn(TestBed.inject(FACIAL_REPOSITORY), 'validar');
  const tipos = vi.spyOn(TestBed.inject(TIPOS_SERVICIO_REPOSITORY), 'listar');
  if (opciones.tiposServicio) tipos.mockResolvedValue(opciones.tiposServicio);
  const fixture = TestBed.createComponent(TerminalPagina);
  fixture.componentRef.setInput('tipoServicioId', 1);
  if (opciones.requiereFacial !== undefined)
    fixture.componentRef.setInput('requiereValidacionFacial', opciones.requiereFacial);
  if (opciones.permitirContingencia !== undefined)
    fixture.componentRef.setInput('permitirContingencia', opciones.permitirContingencia);
  fixture.detectChanges();
  return {
    fixture,
    raiz: fixture.nativeElement as HTMLElement,
    c: fixture.componentInstance as unknown as Componente,
    auth,
    camara: TestBed.inject(CamaraService),
    resolver,
    registrar,
    contingencia,
    validar,
    tipos,
  };
}

function botonPorTexto(raiz: HTMLElement, texto: string): HTMLButtonElement | undefined {
  return [...raiz.querySelectorAll('button')].find((item) => item.textContent?.includes(texto));
}

async function leerCodigo(c: Componente, codigo = CODIGO): Promise<void> {
  c.codigo.set(codigo);
  await c.procesar(new Event('submit', { bubbles: true }));
}

function activarCamaraConFotograma(camara: CamaraService, fotograma: string): void {
  camara.estado.set('activa');
  vi.spyOn(camara, 'capturarFotograma').mockReturnValue(fotograma);
}

describe('TerminalPagina', () => {
  beforeEach(() => sessionStorage.clear());

  it('muestra la pantalla de espera y el campo del lector', () => {
    const { raiz } = setup();
    expect(raiz.textContent).toContain(MENSAJES.terminal.paseCredencial);
    expect(raiz.querySelector('input[aria-label="Código de credencial"]')).toBeTruthy();
    expect(raiz.querySelector('input')?.getAttribute('maxlength')).toBe('10');
  });

  it('admin conserva los selectores de turno y cafetería', () => {
    const { raiz } = setup({ authEnabled: true, rol: 'admin' });
    expect(raiz.querySelector('[data-prueba="selector-turno"]')).toBeTruthy();
    expect(raiz.querySelector('[data-prueba="selector-cafeteria"]')).toBeTruthy();
    expect(raiz.querySelector('[data-prueba="resumen-operador"]')).toBeFalsy();
  });

  it('cafetería oculta los selectores y usa la cafetería de la credencial', async () => {
    const { fixture, raiz, c } = setup({
      authEnabled: true,
      rol: 'cafeteria',
      requiereFacial: false,
    });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(c.esCafeteria()).toBe(true);
    expect(raiz.querySelector('[data-prueba="selector-turno"]')).toBeFalsy();
    expect(raiz.querySelector('[data-prueba="selector-cafeteria"]')).toBeFalsy();
    expect(raiz.querySelector('[data-prueba="resumen-operador"]')?.textContent).toContain(
      MENSAJES.terminal.cafeteriaPendiente,
    );

    await leerCodigo(c);
    fixture.detectChanges();
    expect(c.nombreCafeteria()).toBe('Cafetería 1');
  });

  it('cafetería no envía cafeteria_id al registrar', async () => {
    const { c, registrar } = setup({
      authEnabled: true,
      rol: 'cafeteria',
      requiereFacial: false,
    });
    await leerCodigo(c);
    await c.confirmar();

    expect(registrar).toHaveBeenCalledTimes(1);
    expect(registrar.mock.calls[0][0].cafeteria_id).toBeUndefined();
  });

  it('admin envía la cafetería seleccionada al registrar', async () => {
    const { c, registrar } = setup({ authEnabled: true, rol: 'admin', requiereFacial: false });
    await leerCodigo(c);
    await c.confirmar();

    expect(registrar).toHaveBeenCalledTimes(1);
    expect(registrar.mock.calls[0][0].cafeteria_id).toBe(1);
  });

  it('no muestra cerrar sesión cuando la autenticación está desactivada', () => {
    const { raiz } = setup();
    expect(raiz.querySelector('button[aria-label="Cerrar sesión"]')).toBeFalsy();
  });

  it('muestra cerrar sesión cuando la autenticación está activa', () => {
    const { raiz } = setup({ authEnabled: true, rol: 'cafeteria' });
    expect(raiz.querySelector('button[aria-label="Cerrar sesión"]')).toBeTruthy();
  });

  it('cierra sesión y navega al login aunque falle el endpoint', async () => {
    const { c, auth } = setup({ authEnabled: true, rol: 'cafeteria' });
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    vi.spyOn(auth, 'logout').mockRejectedValueOnce(new Error('sin red'));

    await c.cerrarSesion();

    expect(navegar).toHaveBeenCalledWith(['/login']);
  });

  it('Enter con 10 dígitos resuelve la credencial y muestra confirmación', async () => {
    const { fixture, raiz, c, resolver } = setup();
    c.codigo.set(CODIGO);
    const evento = new KeyboardEvent('keydown', {
      key: 'Enter',
      bubbles: true,
      cancelable: true,
    });
    raiz.querySelector('input')?.dispatchEvent(evento);
    expect(evento.defaultPrevented).toBe(false);
    await c.procesar(new Event('submit', { bubbles: true }));
    fixture.detectChanges();

    expect(resolver).toHaveBeenCalledWith(CODIGO);
    expect(raiz.querySelector('[data-prueba="confirmacion"]')?.textContent).toContain(
      'María Fernanda',
    );
    expect(raiz.querySelector('[data-prueba="confirmacion"]')?.textContent).toContain(
      'Cafetería 1',
    );
  });

  it('Enter con código incompleto no consulta la API', async () => {
    const { fixture, raiz, c, resolver } = setup();
    c.codigo.set('1234');
    const evento = new KeyboardEvent('keydown', {
      key: 'Enter',
      bubbles: true,
      cancelable: true,
    });
    raiz.querySelector('input')?.dispatchEvent(evento);
    await c.procesar(new Event('submit', { bubbles: true }));
    fixture.detectChanges();

    expect(evento.defaultPrevented).toBe(true);
    expect(raiz.querySelector('[data-prueba="error-resolucion"]')?.textContent).toContain(
      MENSAJES.terminal.codigoInvalido,
    );
    expect(resolver).not.toHaveBeenCalled();
  });

  it('una credencial no encontrada muestra rechazo con el detalle del backend', async () => {
    const { fixture, raiz, c } = setup();
    await leerCodigo(c, '0000000000');
    fixture.detectChanges();
    expect(raiz.querySelector('[data-estado]')?.getAttribute('data-estado')).toBe('rechazo');
    expect(raiz.textContent).toContain('Credencial no encontrada o inactiva');
  });

  it('una credencial sin beca vigente muestra aviso', async () => {
    const { fixture, raiz, c, resolver } = setup();
    resolver.mockRejectedValueOnce(new ApiError(409, 'Sin beca vigente'));
    await leerCodigo(c);
    fixture.detectChanges();
    expect(raiz.querySelector('[data-estado]')?.getAttribute('data-estado')).toBe('aviso');
  });

  it('un fallo de red muestra sin conexión', async () => {
    const { fixture, raiz, c, resolver } = setup();
    resolver.mockRejectedValueOnce(new ApiError(0, 'sin red'));
    await leerCodigo(c);
    fixture.detectChanges();
    expect(raiz.querySelector('[data-estado]')?.getAttribute('data-estado')).toBe('sin-conexion');
  });

  it('confirma con rostro y registra asistencia multipart', async () => {
    const { fixture, raiz, c, camara, validar, registrar } = setup();
    activarCamaraConFotograma(camara, 'data:image/jpeg;base64,eA==');
    validar.mockResolvedValueOnce('exitoso');
    await leerCodigo(c);
    await c.confirmar();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(validar).toHaveBeenCalledWith({
      codigo_lector: CODIGO,
      estudiante_id: 1,
      fotograma: 'data:image/jpeg;base64,eA==',
    });
    expect(registrar).toHaveBeenCalledWith(
      expect.objectContaining({
        estudiante_id: 1,
        tipo_servicio_id: 1,
        metodo: 'rostro',
        codigo_lector: CODIGO,
      }),
    );
    expect(registrar.mock.calls[0][0].imagen).toBeInstanceOf(Blob);
    expect(c.estadoFacial()).toBe('validado');
    expect(raiz.querySelector('[data-estado]')?.getAttribute('data-estado')).toBe('aprobado');
    expect(raiz.querySelector('[data-prueba="latencia-resultado"]')?.textContent).toContain('ms');
    expect(raiz.textContent).toContain(MENSAJES.terminal.desayunoRegistrado);
  });

  it('un rostro duplicado muestra aviso y no registra asistencia', async () => {
    const { fixture, raiz, c, camara, validar, registrar } = setup();
    activarCamaraConFotograma(camara, 'data:image/jpeg;base64,eA==');
    validar.mockResolvedValueOnce('duplicado');
    await leerCodigo(c);
    await c.confirmar();
    fixture.detectChanges();
    expect(raiz.querySelector('[data-estado]')?.getAttribute('data-estado')).toBe('aviso');
    expect(registrar).not.toHaveBeenCalled();
  });

  it('un rostro no coincidente muestra rechazo', async () => {
    const { fixture, raiz, c, camara, validar, registrar } = setup();
    activarCamaraConFotograma(camara, 'data:image/jpeg;base64,eA==');
    validar.mockResolvedValueOnce('fallido');
    await leerCodigo(c);
    await c.confirmar();
    fixture.detectChanges();
    expect(raiz.querySelector('[data-estado]')?.getAttribute('data-estado')).toBe('rechazo');
    expect(registrar).not.toHaveBeenCalled();
  });

  it('sin cámara ofrece contingencia con motivo obligatorio', async () => {
    const { fixture, raiz, c, contingencia, registrar } = setup();
    await leerCodigo(c);
    await c.confirmar();
    fixture.detectChanges();
    expect(c.estadoFacial()).toBe('sinCamara');
    expect(raiz.querySelector('[data-prueba="contingencia"]')).toBeTruthy();

    await c.registrarContingencia();
    fixture.detectChanges();
    expect(raiz.querySelector('[data-prueba="error-resolucion"]')?.textContent).toContain(
      MENSAJES.terminal.motivoRequerido,
    );
    expect(contingencia).not.toHaveBeenCalled();

    c.motivo.set('Falla de red en el lector');
    await c.registrarContingencia();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(contingencia).toHaveBeenCalledWith(
      expect.objectContaining({
        estudiante_id: 1,
        metodo: 'credencial',
        motivo: 'Falla de red en el lector',
      }),
    );
    expect(registrar).not.toHaveBeenCalled();
    expect(raiz.textContent).toContain(MENSAJES.terminal.contingenciaRegistrada);
  });

  it('sin fotograma útil también ofrece contingencia', async () => {
    const { fixture, raiz, c, camara } = setup();
    activarCamaraConFotograma(camara, '');
    vi.spyOn(camara, 'capturarFotograma').mockReturnValue(null);
    await leerCodigo(c);
    await c.confirmar();
    fixture.detectChanges();
    expect(c.estadoFacial()).toBe('sinFotograma');
    expect(raiz.querySelector('[data-prueba="contingencia"]')).toBeTruthy();
  });

  it('sin cámara y sin contingencia bloquea el acceso', async () => {
    const { fixture, raiz, c } = setup({ permitirContingencia: false });
    await leerCodigo(c);
    await c.confirmar();
    fixture.detectChanges();
    expect(raiz.querySelector('[data-estado]')?.getAttribute('data-estado')).toBe('rechazo');
    expect(raiz.querySelector('[data-prueba="contingencia"]')).toBeFalsy();
  });

  it('envía el id real de tipos de servicio según el turno', async () => {
    const { c, registrar } = setup({
      requiereFacial: false,
      tiposServicio: [
        { id: 10, nombre: 'desayuno', hora_inicio: '07:30', hora_fin: '12:00' },
        { id: 11, nombre: 'comida', hora_inicio: '13:00', hora_fin: '15:30' },
      ],
    });
    await new Promise((resolve) => setTimeout(resolve, 10));
    await leerCodigo(c);
    await c.confirmar();

    expect(registrar).toHaveBeenCalledWith(expect.objectContaining({ tipo_servicio_id: 10 }));
  });

  it('con validación facial desactivada registra por credencial', async () => {
    const { c, validar, registrar } = setup({ requiereFacial: false });
    await leerCodigo(c);
    await c.confirmar();
    expect(validar).not.toHaveBeenCalled();
    expect(registrar).toHaveBeenCalledWith(expect.objectContaining({ metodo: 'credencial' }));
    expect(c.estadoFacial()).toBe('omitido');
  });

  it('un error de validación permite reintentar la confirmación', async () => {
    const { fixture, raiz, c, camara, validar, registrar } = setup();
    activarCamaraConFotograma(camara, 'data:image/jpeg;base64,eA==');
    validar.mockRejectedValueOnce(new Error('boom')).mockResolvedValueOnce('exitoso');
    await leerCodigo(c);

    await c.confirmar();
    fixture.detectChanges();
    expect(raiz.textContent).toContain(MENSAJES.facial.error);
    expect(c.credencial()).toBeTruthy();

    await c.confirmar();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(registrar).toHaveBeenCalledTimes(1);
    expect(raiz.querySelector('[data-estado]')?.getAttribute('data-estado')).toBe('aprobado');
  });

  it('cancelar descarta la confirmación', async () => {
    const { fixture, raiz, c } = setup();
    await leerCodigo(c);
    fixture.detectChanges();
    expect(raiz.querySelector('[data-prueba="confirmacion"]')).toBeTruthy();
    c.cancelar();
    fixture.detectChanges();
    expect(raiz.querySelector('[data-prueba="confirmacion"]')).toBeFalsy();
  });

  it('cambia al resultado forzado y reproduce sonido', async () => {
    const { fixture, raiz } = setup();
    const reproducir = vi.spyOn(TestBed.inject(SonidosService), 'reproducir');
    botonPorTexto(raiz, MENSAJES.terminal.verAprobado)?.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(raiz.textContent).toContain(MENSAJES.terminal.aprobadoTitulo);
    expect(reproducir).toHaveBeenCalledWith('aprobado');
  });

  it('el control de sonido expone aria-pressed', () => {
    const { fixture, raiz } = setup();
    const silenciar = raiz.querySelector<HTMLButtonElement>(
      'button[aria-label="Silenciar sonido"]',
    );
    expect(silenciar?.getAttribute('aria-pressed')).toBe('false');
    silenciar?.click();
    fixture.detectChanges();
    expect(
      raiz.querySelector('button[aria-label="Activar sonido"]')?.getAttribute('aria-pressed'),
    ).toBe('true');
  });

  it('muestra el error de cámara sin depender del color', () => {
    const { fixture, raiz } = setup();
    TestBed.inject(CamaraService).estado.set('sin-permiso');
    fixture.detectChanges();
    expect(raiz.textContent).toContain(MENSAJES.camara.sinPermiso);
  });

  it('ofrece reanudar la vista previa cuando el track se desconecta', () => {
    const { fixture, raiz, camara } = setup();
    const reanudar = vi.spyOn(camara, 'reanudar').mockResolvedValue(true);
    camara.estado.set('desconectada');
    fixture.detectChanges();
    expect(raiz.textContent).toContain(MENSAJES.camara.desconectada);
    botonPorTexto(raiz, MENSAJES.camara.reanudar)?.click();
    expect(reanudar).toHaveBeenCalledWith(raiz.querySelector('video'));
  });

  it('recupera el foco del input al volver a espera', async () => {
    const { fixture, raiz, c } = setup();
    botonPorTexto(raiz, MENSAJES.terminal.verAprobado)?.click();
    fixture.detectChanges();
    c.forzar('espera');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(document.activeElement).toBe(raiz.querySelector('input'));
  });

  it('no roba el foco a un control externo al volver a espera', async () => {
    const { fixture, raiz, c } = setup();
    const externo = document.createElement('button');
    document.body.appendChild(externo);
    externo.focus();
    try {
      botonPorTexto(raiz, MENSAJES.terminal.verAprobado)?.click();
      fixture.detectChanges();
      c.forzar('espera');
      fixture.detectChanges();
      await fixture.whenStable();
      expect(document.activeElement).toBe(externo);
    } finally {
      externo.remove();
    }
  });
});
