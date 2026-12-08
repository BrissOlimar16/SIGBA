import { ChangeDetectionStrategy, Component, input } from '@angular/core';
@Component({
  selector: 'app-estado-vacio',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div class="p-4 text-center text-sm text-texto-suave">{{ mensaje() }}</div>`,
})
export class EstadoVacioComponent {
  readonly mensaje = input<string>('No hay registros.');
}
