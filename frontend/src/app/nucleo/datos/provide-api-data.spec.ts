import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideApiData } from './provide-api-data';
import {
  ALERTAS_REPOSITORY,
  ASISTENCIA_REPOSITORY,
  AUDITORIA_REPOSITORY,
  DIAS_INHABILES_REPOSITORY,
  ESTUDIANTES_REPOSITORY,
  FACIAL_REPOSITORY,
  HttpAlertasRepository,
  HttpAsistenciaRepository,
  HttpAuditoriaRepository,
  HttpDiasInhabilesRepository,
  HttpEstudiantesRepository,
  HttpFacialRepository,
  HttpIntentosRepository,
  HttpReportesRepository,
  HttpRostrosRepository,
  HttpUsuariosRepository,
  INTENTOS_REPOSITORY,
  REPORTES_REPOSITORY,
  ROSTROS_REPOSITORY,
  USUARIOS_REPOSITORY,
} from '@nucleo/repositorios';
import { CredencialResuelta } from '@nucleo/dominio';

const IMAGEN = 'data:image/jpeg;base64,eA==';
const BLOB = () => new Blob(['x'], { type: 'image/jpeg' });

describe('provideApiData', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), ...provideApiData()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('registra repositorios HTTP de todos los módulos conectados', async () => {
    expect(TestBed.inject(ESTUDIANTES_REPOSITORY)).toBeInstanceOf(HttpEstudiantesRepository);
    expect(TestBed.inject(ASISTENCIA_REPOSITORY)).toBeInstanceOf(HttpAsistenciaRepository);
    expect(TestBed.inject(INTENTOS_REPOSITORY)).toBeInstanceOf(HttpIntentosRepository);
    expect(TestBed.inject(FACIAL_REPOSITORY)).toBeInstanceOf(HttpFacialRepository);
    expect(TestBed.inject(ROSTROS_REPOSITORY)).toBeInstanceOf(HttpRostrosRepository);
    expect(TestBed.inject(ALERTAS_REPOSITORY)).toBeInstanceOf(HttpAlertasRepository);
    expect(TestBed.inject(AUDITORIA_REPOSITORY)).toBeInstanceOf(HttpAuditoriaRepository);
    expect(TestBed.inject(USUARIOS_REPOSITORY)).toBeInstanceOf(HttpUsuariosRepository);
    expect(TestBed.inject(DIAS_INHABILES_REPOSITORY)).toBeInstanceOf(HttpDiasInhabilesRepository);
    expect(TestBed.inject(REPORTES_REPOSITORY)).toBeInstanceOf(HttpReportesRepository);

    const alertas = TestBed.inject(ALERTAS_REPOSITORY).listar();
    http.expectOne('/api/alertas').flush([]);
    await expect(alertas).resolves.toEqual([]);

    const intentos = TestBed.inject(INTENTOS_REPOSITORY).listar({
      cafeteria_id: 1,
      resultado: 'fallido',
    });
    http
      .expectOne(
        (r) =>
          r.url === '/api/asistencia/intentos' &&
          r.params.get('cafeteria_id') === '1' &&
          r.params.get('resultado') === 'fallido',
      )
      .flush([]);
    await expect(intentos).resolves.toEqual([]);

    const auditoria = TestBed.inject(AUDITORIA_REPOSITORY).listar();
    http.expectOne('/api/auditoria').flush([]);
    await expect(auditoria).resolves.toEqual([]);

    const usuarios = TestBed.inject(USUARIOS_REPOSITORY).listar();
    http.expectOne('/api/usuarios').flush([]);
    await expect(usuarios).resolves.toEqual([]);

    const rostros = TestBed.inject(ROSTROS_REPOSITORY).porEstudiante(1);
    http.expectOne('/api/facial/rostros/1').flush([]);
    await expect(rostros).resolves.toEqual([]);

    const dias = TestBed.inject(DIAS_INHABILES_REPOSITORY).listar(1);
    http
      .expectOne((r) => r.url === '/api/dias-inhabiles' && r.params.get('periodo_id') === '1')
      .flush([]);
    await expect(dias).resolves.toEqual([]);

    const pdf = TestBed.inject(REPORTES_REPOSITORY).descargarPdf(1, { cafeteria_id: 2 });
    http
      .expectOne(
        (r) =>
          r.url === '/api/reportes/periodos/1/pdf' && r.params.get('cafeteria_id') === '2',
      )
      .flush(BLOB());
    await expect(pdf).resolves.toBeInstanceOf(Blob);
  });

  it('resuelve la credencial por query param', async () => {
    const esperada: CredencialResuelta = {
      estudiante_id: 1,
      matricula: '202410284',
      nombre_completo: 'María Fernanda García López',
      codigo_lector: '1234567890',
      activo: true,
      beca_id: 9,
      cafeteria_id: 1,
      cafeteria_nombre: 'Cafetería 1',
      mensaje: 'Credencial activa',
    };
    const promesa = TestBed.inject(ESTUDIANTES_REPOSITORY).resolverCredencial('1234567890');
    const peticion = http.expectOne(
      (r) =>
        r.url === '/api/estudiantes/resolver-credencial' && r.params.get('codigo') === '1234567890',
    );
    expect(peticion.request.method).toBe('GET');
    peticion.flush(esperada);
    await expect(promesa).resolves.toEqual(esperada);
  });

  it('convierte el 404 de resolver-credencial en ApiError', async () => {
    const promesa = TestBed.inject(ESTUDIANTES_REPOSITORY).resolverCredencial('0000000000');
    http
      .expectOne((r) => r.url === '/api/estudiantes/resolver-credencial')
      .flush(
        { detail: 'Credencial no encontrada o inactiva' },
        { status: 404, statusText: 'Not Found' },
      );
    await expect(promesa).rejects.toMatchObject({
      status: 404,
      detail: 'Credencial no encontrada o inactiva',
    });
  });

  it('envía asistencia y contingencia como multipart', async () => {
    const repo = TestBed.inject(ASISTENCIA_REPOSITORY);
    const promesaRegistro = repo.registrar({
      estudiante_id: 1,
      tipo_servicio_id: 2,
      metodo: 'rostro',
      imagen: BLOB(),
      codigo_lector: '1234567890',
    });
    const registro = http.expectOne('/api/asistencia/registrar');
    expect(registro.request.method).toBe('POST');
    const cuerpo = registro.request.body as FormData;
    expect(cuerpo).toBeInstanceOf(FormData);
    expect(cuerpo.get('estudiante_id')).toBe('1');
    expect(cuerpo.get('tipo_servicio_id')).toBe('2');
    expect(cuerpo.get('metodo')).toBe('rostro');
    expect(cuerpo.get('codigo_lector')).toBe('1234567890');
    expect(cuerpo.get('imagen')).toBeInstanceOf(Blob);
    registro.flush({ id: 5, estudiante_id: 1 });
    await expect(promesaRegistro).resolves.toMatchObject({ id: 5 });

    const promesaContingencia = repo.contingencia({
      estudiante_id: 1,
      tipo_servicio_id: 2,
      metodo: 'credencial',
      motivo: 'Lector fuera de servicio',
    });
    const contingencia = http.expectOne('/api/asistencia/contingencia');
    const cuerpoContingencia = contingencia.request.body as FormData;
    expect(cuerpoContingencia.get('motivo')).toBe('Lector fuera de servicio');
    expect(cuerpoContingencia.get('imagen')).toBeNull();
    contingencia.flush({ id: 6, estudiante_id: 1 });
    await expect(promesaContingencia).resolves.toMatchObject({ id: 6 });
  });

  it('lista asistencias con filtros', async () => {
    const repo = TestBed.inject(ASISTENCIA_REPOSITORY);
    const promesa = repo.listar({ cafeteria_id: 3, fecha: '2026-11-30' });
    const peticion = http.expectOne(
      (r) =>
        r.url === '/api/asistencia' &&
        r.params.get('cafeteria_id') === '3' &&
        r.params.get('fecha') === '2026-11-30',
    );
    peticion.flush([{ id: 9 }]);
    await expect(promesa).resolves.toEqual([{ id: 9 }]);
  });

  it('envía enrolamiento y verificación facial como multipart', async () => {
    const repo = TestBed.inject(FACIAL_REPOSITORY);
    const registro = repo.registrar({
      estudiante_id: 1,
      referencia: '202410284',
      fotogramas: [IMAGEN, IMAGEN, IMAGEN],
      consentimiento: true,
    });
    const peticionEnroll = http.expectOne('/api/facial/enroll');
    expect(peticionEnroll.request.method).toBe('POST');
    const cuerpoEnroll = peticionEnroll.request.body as FormData;
    expect(cuerpoEnroll.get('estudiante_id')).toBe('1');
    expect(cuerpoEnroll.getAll('imagenes')).toHaveLength(3);
    expect(cuerpoEnroll.getAll('imagenes')[0]).toBeInstanceOf(Blob);
    peticionEnroll.flush({
      estudiante_id: 1,
      registros: 1,
      version_modelo: 'sface-v1',
      calidad: 0.91,
      mensaje: 'Rostro registrado',
    });
    await expect(registro).resolves.toMatchObject([
      { estudiante_id: 1, version_modelo: 'sface-v1', calidad: 0.91 },
    ]);

    const verificacion = repo.validar({
      estudiante_id: 1,
      codigo_lector: '1234567890',
      fotograma: IMAGEN,
    });
    const peticionVerify = http.expectOne('/api/facial/verify');
    const cuerpoVerify = peticionVerify.request.body as FormData;
    expect(cuerpoVerify.get('estudiante_id')).toBe('1');
    expect(cuerpoVerify.get('imagen')).toBeInstanceOf(Blob);
    peticionVerify.flush({ resultado: 'exitoso' });
    await expect(verificacion).resolves.toBe('exitoso');
  });

  it('valida consentimiento y número de fotos antes de llamar al backend', async () => {
    const repo = TestBed.inject(FACIAL_REPOSITORY);
    await expect(
      repo.registrar({
        estudiante_id: 1,
        referencia: '202410284',
        fotogramas: [IMAGEN, IMAGEN, IMAGEN],
        consentimiento: false,
      }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      repo.registrar({
        estudiante_id: 1,
        referencia: '202410284',
        fotogramas: [IMAGEN, IMAGEN],
        consentimiento: true,
      }),
    ).rejects.toMatchObject({ status: 422 });
    http.expectNone('/api/facial/enroll');
  });

  it('traduce el 404 de verificación a no_encontrado', async () => {
    const promesa = TestBed.inject(FACIAL_REPOSITORY).validar({
      estudiante_id: 1,
      codigo_lector: '1234567890',
      fotograma: IMAGEN,
    });
    http
      .expectOne('/api/facial/verify')
      .flush({ detail: 'Sin rostro' }, { status: 404, statusText: 'Not Found' });
    await expect(promesa).resolves.toBe('no_encontrado');
  });
});
