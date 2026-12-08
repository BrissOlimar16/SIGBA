import { TestBed } from '@angular/core/testing';
import { WritableSignal } from '@angular/core';
import { EnrolamientoPagina } from './enrolamiento.pagina';
import { MENSAJES } from '@nucleo/mensajes.es';
import { CamaraService } from '@nucleo/camara/camara.service';
import { provideMockData } from '@nucleo/datos';
import { ApiError, EstudianteOut } from '@nucleo/dominio';
import { ESTUDIANTES_REPOSITORY, FACIAL_REPOSITORY } from '@nucleo/repositorios';

type Componente = {
  consentimiento: WritableSignal<boolean>;
  consulta: WritableSignal<string>;
  estudiante: WritableSignal<EstudianteOut | null>;
  capturas: () => number;
  fotogramas: () => string[];
  guardando: () => boolean;
  mensaje: () => string;
  buscar: () => Promise<void>;
  capturar: () => void;
  guardar: () => Promise<void>;
  reiniciar: () => void;
};

function setup() {
  TestBed.configureTestingModule({
    imports: [EnrolamientoPagina],
    providers: [...provideMockData()],
  });
  const registrar = vi.spyOn(TestBed.inject(FACIAL_REPOSITORY), 'registrar');
  const validar = vi.spyOn(TestBed.inject(FACIAL_REPOSITORY), 'validar');
  const consentimiento = vi.spyOn(
    TestBed.inject(ESTUDIANTES_REPOSITORY),
    'registrarConsentimiento',
  );
  const fixture = TestBed.createComponent(EnrolamientoPagina);
  fixture.detectChanges();
  return {
    fixture,
    raiz: fixture.nativeElement as HTMLElement,
    c: fixture.componentInstance as unknown as Componente,
    camara: TestBed.inject(CamaraService),
    estudiantes: TestBed.inject(ESTUDIANTES_REPOSITORY),
    registrar,
    validar,
    consentimiento,
  };
}

function activarCamaraConFotogramas(camara: CamaraService): void {
  camara.estado.set('activa');
  vi.spyOn(camara, 'capturarFotograma').mockReturnValue('data:image/jpeg;base64,eA==');
}

async function seleccionarAlumno(c: Componente): Promise<void> {
  c.consulta.set('202410284');
  await c.buscar();
}

describe('EnrolamientoPagina', () => {
  it('renderiza la vista de cámara con video muted y playsinline', () => {
    const { raiz } = setup();
    expect(raiz.textContent).toContain(MENSAJES.enrolamiento.vistaCamara);
    expect(raiz.querySelector('video[muted][playsinline]')).toBeTruthy();
    expect(raiz.textContent).toContain(MENSAJES.camara.inactiva);
  });

  it('busca un alumno por matrícula en el repositorio', async () => {
    const { fixture, raiz, c } = setup();
    await seleccionarAlumno(c);
    fixture.detectChanges();
    expect(c.estudiante()?.id).toBe(1);
    expect(raiz.querySelector('[data-prueba="alumno-seleccionado"]')?.textContent).toContain(
      'María Fernanda',
    );
  });

  it('selecciona solo la coincidencia exacta de matrícula', async () => {
    const { c, estudiantes } = setup();
    const parcial = { ...(await estudiantes.obtener(1)), id: 40, matricula: '2024102840' };
    const exacto = { ...parcial, id: 41, matricula: '202410284' };
    vi.spyOn(estudiantes, 'listar').mockResolvedValueOnce([parcial, exacto]);
    c.consulta.set('202410284');

    await c.buscar();

    expect(c.estudiante()?.id).toBe(41);
  });

  it('carga el alumno exacto desde el query param estudianteId', async () => {
    const { fixture, c, estudiantes } = setup();
    const esperado = { ...(await estudiantes.obtener(2)), id: 77, matricula: 'Q77' };
    vi.spyOn(estudiantes, 'obtener').mockResolvedValue(esperado);
    fixture.componentRef.setInput('estudianteId', 77);

    await new Promise((resolve) => setTimeout(resolve, 10));
    fixture.detectChanges();

    expect(c.estudiante()?.id).toBe(77);
    expect(c.consulta()).toBe('Q77');
  });

  it('sin consentimiento no cuenta capturas', () => {
    const { c } = setup();
    c.capturar();
    expect(c.capturas()).toBe(0);
    expect(c.fotogramas()).toHaveLength(0);
    expect(c.mensaje()).toBe(MENSAJES.enrolamiento.avisoCapturas);
  });

  it('sin alumno seleccionado no cuenta capturas', async () => {
    const { c } = setup();
    c.consentimiento.set(true);
    c.capturar();
    expect(c.capturas()).toBe(0);
    expect(c.mensaje()).toBe(MENSAJES.enrolamiento.sinAlumno);
  });

  it('sin cámara no guarda enrolamientos de demostración', async () => {
    const { c, registrar } = setup();
    await seleccionarAlumno(c);
    c.consentimiento.set(true);
    for (let i = 0; i < 5; i++) c.capturar();
    expect(c.capturas()).toBe(5);
    expect(c.fotogramas()).toHaveLength(0);
    await c.guardar();
    expect(registrar).not.toHaveBeenCalled();
    expect(c.mensaje()).toBe(MENSAJES.enrolamiento.avisoCapturas);
  });

  it('registra consentimiento, 3 fotos y verifica el rostro', async () => {
    const { fixture, c, camara, registrar, validar, consentimiento } = setup();
    activarCamaraConFotogramas(camara);
    await seleccionarAlumno(c);
    c.consentimiento.set(true);
    for (let i = 0; i < 3; i++) c.capturar();
    expect(c.fotogramas()).toHaveLength(3);

    await c.guardar();
    fixture.detectChanges();
    expect(consentimiento).toHaveBeenCalledWith(1, {
      aceptado: true,
      version_politica: 'v1',
    });
    expect(registrar).toHaveBeenCalledWith({
      estudiante_id: 1,
      referencia: '202410284',
      fotogramas: Array(3).fill('data:image/jpeg;base64,eA=='),
      consentimiento: true,
    });
    expect(validar).toHaveBeenCalledWith({
      codigo_lector: '202410284',
      estudiante_id: 1,
      fotograma: 'data:image/jpeg;base64,eA==',
    });
    expect(c.mensaje()).toContain(MENSAJES.enrolamiento.guardado);
    expect(c.guardando()).toBe(false);
  });

  it('acepta hasta 5 fotos reales', async () => {
    const { c, camara, registrar } = setup();
    activarCamaraConFotogramas(camara);
    await seleccionarAlumno(c);
    c.consentimiento.set(true);
    for (let i = 0; i < 7; i++) c.capturar();
    expect(c.capturas()).toBe(5);
    expect(c.fotogramas()).toHaveLength(5);
    await c.guardar();
    expect(registrar.mock.calls[0][0].fotogramas).toHaveLength(5);
  });

  it('muestra el error de consentimiento del backend', async () => {
    const { c, camara, consentimiento } = setup();
    activarCamaraConFotogramas(camara);
    await seleccionarAlumno(c);
    c.consentimiento.set(true);
    for (let i = 0; i < 3; i++) c.capturar();
    consentimiento.mockRejectedValueOnce(new ApiError(403, 'sin consentimiento'));
    await c.guardar();
    expect(c.mensaje()).toBe(MENSAJES.facial.consentimientoRequerido);
    expect(c.guardando()).toBe(false);
  });

  it('muestra el error de rostro duplicado', async () => {
    const { c, camara, validar } = setup();
    activarCamaraConFotogramas(camara);
    await seleccionarAlumno(c);
    c.consentimiento.set(true);
    for (let i = 0; i < 3; i++) c.capturar();
    validar.mockResolvedValueOnce('duplicado');
    await c.guardar();
    expect(c.mensaje()).toBe(MENSAJES.facial.duplicado);
  });

  it('muestra el error de liveness cuando la verificación falla', async () => {
    const { c, camara, validar } = setup();
    activarCamaraConFotogramas(camara);
    await seleccionarAlumno(c);
    c.consentimiento.set(true);
    for (let i = 0; i < 3; i++) c.capturar();
    validar.mockResolvedValueOnce('fallido');
    await c.guardar();
    expect(c.mensaje()).toBe(MENSAJES.facial.livenessFallido);
  });

  it('un error al registrar permite reintentar', async () => {
    const { c, camara, registrar } = setup();
    activarCamaraConFotogramas(camara);
    await seleccionarAlumno(c);
    c.consentimiento.set(true);
    for (let i = 0; i < 3; i++) c.capturar();
    registrar.mockRejectedValueOnce(new Error('boom'));

    await c.guardar();
    expect(c.mensaje()).toBe(MENSAJES.facial.errorRegistro);
    expect(c.guardando()).toBe(false);

    await c.guardar();
    expect(registrar).toHaveBeenCalledTimes(2);
    expect(c.mensaje()).toContain(MENSAJES.enrolamiento.guardado);
  });

  it('reiniciar limpia capturas y fotogramas', async () => {
    const { c, camara } = setup();
    activarCamaraConFotogramas(camara);
    await seleccionarAlumno(c);
    c.consentimiento.set(true);
    c.capturar();
    c.reiniciar();
    expect(c.capturas()).toBe(0);
    expect(c.fotogramas()).toHaveLength(0);
  });

  it('muestra el estado de cámara en un área aria-live', () => {
    const { fixture, raiz } = setup();
    TestBed.inject(CamaraService).estado.set('sin-permiso');
    fixture.detectChanges();
    const estado = raiz.querySelector('[data-prueba="estado-camara"]');
    expect(estado?.getAttribute('aria-live')).toBe('polite');
    expect(estado?.textContent).toContain(MENSAJES.camara.sinPermiso);
  });

  it('el botón de cámara conecta y detiene el servicio', () => {
    const { fixture, raiz } = setup();
    const camara = TestBed.inject(CamaraService);
    const conectar = vi.spyOn(camara, 'conectar').mockResolvedValue(true);
    const detener = vi.spyOn(camara, 'detener');

    const activar = raiz.querySelector<HTMLButtonElement>('button[aria-label="Activar cámara"]');
    activar?.click();
    expect(conectar).toHaveBeenCalledWith(raiz.querySelector('video'));

    camara.estado.set('activa');
    fixture.detectChanges();
    raiz.querySelector<HTMLButtonElement>('button[aria-label="Detener cámara"]')?.click();
    expect(detener).toHaveBeenCalled();
  });

  it('mantiene el video en el DOM mientras se solicita la cámara', () => {
    const { fixture, raiz, camara } = setup();
    camara.estado.set('solicitando');
    fixture.detectChanges();
    const video = raiz.querySelector('video');
    expect(video).toBeTruthy();
    expect(video?.classList.contains('hidden')).toBe(false);
  });

  it('ofrece reanudar la vista previa pausada', () => {
    const { fixture, raiz, camara } = setup();
    const reanudar = vi.spyOn(camara, 'reanudar').mockResolvedValue(true);
    camara.estado.set('pausada');
    fixture.detectChanges();
    expect(raiz.textContent).toContain(MENSAJES.camara.pausada);
    const boton = [...raiz.querySelectorAll('button')].find((item) =>
      item.textContent?.includes(MENSAJES.camara.reanudar),
    );
    boton?.click();
    expect(reanudar).toHaveBeenCalledWith(raiz.querySelector('video'));
  });
});
