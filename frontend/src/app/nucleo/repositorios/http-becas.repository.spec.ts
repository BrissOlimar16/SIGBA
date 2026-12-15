import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { Beca } from '@nucleo/dominio';
import { HttpBecasRepository } from './http-becas.repository';

const beca: Beca = {
  id: 1,
  estudiante_id: 7,
  periodo_id: 2,
  cafeteria_id: 3,
  estatus: 'activa',
  fecha_activacion: '2026-01-01',
  fecha_cancelacion: null,
  motivo: null,
};

describe('HttpBecasRepository', () => {
  let repo: HttpBecasRepository;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), HttpBecasRepository],
    });
    repo = TestBed.inject(HttpBecasRepository);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('porEstudiante usa el filtro del backend', async () => {
    const p = repo.porEstudiante(7);
    const req = http.expectOne(
      (r) => r.url === '/api/becas' && r.params.get('estudiante_id') === '7',
    );
    expect(req.request.params.has('periodo_id')).toBe(false);
    req.flush([beca]);
    expect(await p).toEqual([beca]);
  });

  it('listar combina estudiante, periodo, cafetería y estatus', async () => {
    const p = repo.listar({
      estudiante_id: 7,
      periodo_id: 2,
      cafeteria_id: 3,
      estatus: 'activa',
    });
    const req = http.expectOne(
      (r) =>
        r.url === '/api/becas' &&
        r.params.get('estudiante_id') === '7' &&
        r.params.get('periodo_id') === '2' &&
        r.params.get('cafeteria_id') === '3' &&
        r.params.get('estatus') === 'activa',
    );
    req.flush([beca]);
    expect(await p).toEqual([beca]);
  });
});
