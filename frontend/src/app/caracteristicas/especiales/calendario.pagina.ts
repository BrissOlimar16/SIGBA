import { ChangeDetectionStrategy, Component } from '@angular/core';
import { PendienteBackendComponent } from '@compartido/interfaz/pendiente-backend';
import { MENSAJES } from '@nucleo/mensajes.es';

/**
 * Calendario de días inhábiles. No hay endpoint de días inhábiles en el backend,
 * así que no se simula el CRUD: se muestra el aviso de pendiente.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-calendario-pagina',
  imports: [PendienteBackendComponent],
  template: `<app-pendiente-backend
    [titulo]="MENSAJES.calendario.servicios"
    descripcion="Calendario de días inhábiles, vacaciones y contingencias del servicio."
    detalle="Faltan endpoints para listar y crear días inhábiles."
  />`,
})
export class CalendarioPagina {
  protected readonly MENSAJES = MENSAJES;
}
