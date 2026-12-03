import { aAlumnoVista, inicialesDe } from './alumno-mapper';
import { EstudianteOut } from './dominio';

const e: EstudianteOut = {
  id: 1,
  matricula: 'M1',
  nombres: 'María Fernanda',
  apellidos: 'García López',
  carrera_codigo: null,
  carrera_nombre: 'Medicina',
  contacto: null,
  codigo_lector: null,
  origen: 'manual',
  verificado_externo: false,
  activo: true,
};

describe('alumno-mapper', () => {
  it('iniciales', () => {
    expect(inicialesDe('María Fernanda', 'García López')).toBe('MG');
    expect(inicialesDe('José', '')).toBe('JO');
  });
  it('mapea EstudianteOut sin inventar faltas/rostro/cafeteria', () => {
    const v = aAlumnoVista(e);
    expect(v.nombre).toBe('María Fernanda García López');
    expect(v.estado).toBe('Activa');
    expect(v.faltas).toBe(0);
    expect(v.rostro).toBe(false);
    expect(v.cafeteria).toBe('—');
    expect(v.carrera).toBe('Medicina');
  });
  it('activo=false => Suspendida', () => {
    expect(aAlumnoVista({ ...e, activo: false }).estado).toBe('Suspendida');
  });
});
