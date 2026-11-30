import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { BotonComponent } from './boton';
@Component({
  selector: 'app-estado-confirmacion',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BotonComponent],
  template: `<div class="rounded-lg border border-borde p-4">
    <p class="text-sm">{{ mensaje() }}</p>
    <div class="mt-3 flex gap-2">
      <app-boton variante="peligro" (activar)="confirmar.emit()">{{
        confirmarTexto()
      }}</app-boton><app-boton variante="secundario" (activar)="cancelar.emit()"
        >Cancelar</app-boton
      >
    </div>
  </div>`,
})
export class EstadoConfirmacionComponent {
  readonly mensaje = input.required<string>();
  readonly confirmarTexto = input<string>('Confirmar');
  readonly confirmar = output<void>();
  readonly cancelar = output<void>();
}
