import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { IconoComponent } from '@nucleo/iconos/icono';
import { MENSAJES } from '@nucleo/mensajes.es';

/**
 * Aviso para pantallas cuya funcionalidad aún no tiene endpoint en el backend.
 * No simula datos ni acciones: deja claro qué falta por implementar.
 */
@Component({
  selector: 'app-pendiente-backend',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconoComponent],
  template: `<section
    class="rounded-tarjeta border border-dashed border-borde-control bg-superficie p-6 shadow-card"
  >
    <div class="flex items-start gap-4">
      <span
        class="grid size-11 shrink-0 place-items-center rounded-xl bg-info-tinte text-info-texto"
      >
        <app-icono nombre="informacion" [tamano]="21" />
      </span>
      <div class="min-w-0">
        <h2 class="text-base font-bold text-texto">{{ titulo() }}</h2>
        <p class="mt-1 text-sm text-texto-suave">{{ descripcion() }}</p>
        <p
          class="mt-3 rounded-lg bg-info-tinte p-3 text-sm font-semibold text-info-texto"
          role="status"
        >
          {{ MENSAJES.pendienteBackend }}
        </p>
        @if (detalle()) {
          <p class="mt-2 text-xs leading-relaxed text-texto-suave">{{ detalle() }}</p>
        }
      </div>
    </div>
  </section>`,
})
export class PendienteBackendComponent {
  protected readonly MENSAJES = MENSAJES;
  readonly titulo = input.required<string>();
  readonly descripcion = input<string>('');
  readonly detalle = input<string>('');
}
