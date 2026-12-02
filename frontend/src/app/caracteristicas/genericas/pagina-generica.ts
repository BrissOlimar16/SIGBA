import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { PendienteBackendComponent } from '@compartido/interfaz/pendiente-backend';
import { PAGINAS_GENERICAS } from '@nucleo/datos';

/**
 * Página de sustitución para módulos que todavía no tienen endpoint.
 * No inventa filas falsas ni acciones: muestra un aviso de pendiente de backend.
 */
@Component({
  selector: 'app-pagina-generica',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PendienteBackendComponent],
  template: `<app-pendiente-backend
    [titulo]="pagina.titulo"
    [descripcion]="pagina.descripcion"
    [detalle]="detalle"
  />`,
})
export class PaginaGenerica {
  private readonly ruta = inject(ActivatedRoute);
  private readonly clave = this.ruta.snapshot.data['pagina'] as string | undefined;

  protected readonly pagina = PAGINAS_GENERICAS[this.clave ?? ''] ?? {
    titulo: this.clave ?? 'Consulta',
    descripcion: 'Este módulo aún no está conectado al backend.',
    columnas: [],
    filas: [],
    icono: 'tabla' as const,
    accion: '',
  };

  protected readonly detalle =
    this.clave === 'Bitácora'
      ? 'Falta `GET /api/auditoria` (o equivalente) para listar eventos.'
      : this.clave === 'Usuarios'
        ? 'Falta el CRUD de usuarios administradores en la API.'
        : this.clave === 'Bajas y alertas'
          ? 'Faltan endpoints de alertas y de confirmación de bajas.'
          : this.clave === 'Casos'
            ? 'Falta el endpoint de casos de atención de la terminal.'
            : '';
}
