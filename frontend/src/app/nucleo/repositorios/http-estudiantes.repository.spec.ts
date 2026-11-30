import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { HttpEstudiantesRepository } from './http-estudiantes.repository';
import { EstudianteOut } from '@nucleo/dominio';

const e: EstudianteOut = {
  id: 1,
  matricula: 'M',
  nombres: 'A',
  apellidos: '',
  carrera_codigo: null,
  carrera_nombre: null,
  contacto: null,
  codigo_lector: null,
  origen: 'manual',
  verificado_externo: false,
  activo: true,
};

describe('HttpEstudiantesRepository (preparado, no registrado)', () => {
  let repo: HttpEstudiantesRepository;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), HttpEstudiantesRepository],
    });
    repo = TestBed.inject(HttpEstudiantesRepository);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('GET /api/estudiantes con filtros', async () => {
    const p = repo.listar({ matricula: 'M', activo: true });
    const req = http.expectOne(
      (r) =>
        r.url === '/api/estudiantes' &&
        r.params.get('matricula') === 'M' &&
        r.params.get('activo') === 'true',
    );
    req.flush([e]);
    expect(await p).toEqual([e]);
  });
  it('POST crear -> 201', async () => {
    const p = repo.crear({ matricula: 'M', nombres: 'A' });
    http.expectOne('/api/estudiantes').flush(e, { status: 201, statusText: 'Created' });
    expect(await p).toEqual(e);
  });
  it('POST credenciales', async () => {
    const p = repo.registrarCredencial(1, { codigo_lector: '1234567890' });
    http.expectOne('/api/estudiantes/1/credenciales').flush(e);
    expect(await p).toEqual(e);
  });
  it('POST importar usa matricula query', async () => {
    const p = repo.importar('0001_25');
    const req = http.expectOne(
      (r) => r.url === '/api/estudiantes/importar' && r.params.get('matricula') === '0001_25',
    );
    req.flush(e);
    expect(await p).toEqual(e);
  });
});
