import { ChangeDetectionStrategy, Component } from '@angular/core';
@Component({
  selector: 'app-estado-carga',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div class="p-8 text-center text-sm text-texto-suave" role="status" aria-live="polite">
    Cargando…
  </div>`,
})
export class EstadoCargaComponent {}
