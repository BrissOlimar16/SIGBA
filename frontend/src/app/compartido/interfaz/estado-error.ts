import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { BotonComponent } from './boton';
@Component({
  selector: 'app-estado-error',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BotonComponent],
  template: `<div class="p-8 text-center text-sm text-error-texto" role="alert">
    <p>{{ mensaje() }}</p>
    <app-boton variante="secundario" class="mt-3" (activar)="reintentar.emit()"
      >Reintentar</app-boton
    >
  </div>`,
})
export class EstadoErrorComponent {
  readonly mensaje = input<string>('Ocurrió un error.');
  readonly reintentar = output<void>();
}
