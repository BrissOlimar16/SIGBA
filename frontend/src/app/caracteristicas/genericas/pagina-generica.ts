import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { TablaDatosComponent } from '@compartido/interfaz/tabla-datos';
import { PAGINAS_GENERICAS } from '@nucleo/datos';
import { TablaMaqueta } from '@nucleo/modelos';

/**
 * Página genérica. NO inventa filas falsas: si no hay datos, vacío honesto.
 * En la fase posterior se reemplaza por pantalla + `XRepository`.
 */
@Component({
  selector: 'app-pagina-generica',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TablaDatosComponent],
  template: `<app-tabla-datos
    [titulo]="pagina.titulo"
    [descripcion]="pagina.descripcion"
    [columnas]="pagina.columnas"
    [filas]="[]"
    [icono]="pagina.icono"
    [accionTexto]="pagina.accion"
    [vacio]="'No hay datos. Pendiente de conectar con el backend.'"
  />`,
})
export class PaginaGenerica {
  private readonly ruta = inject(ActivatedRoute);
  private readonly clave = this.ruta.snapshot.data['pagina'] as string | undefined;

  protected readonly pagina: TablaMaqueta = PAGINAS_GENERICAS[this.clave ?? ''] ?? {
    titulo: this.clave ?? 'Consulta',
    descripcion: 'Pendiente de conectar con el backend.',
    columnas: [],
    filas: [],
    icono: 'tabla',
    accion: 'Nuevo registro',
  };
}
