import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { IconoComponent } from '@nucleo/iconos/icono';

/** Tipos unificados de distintivo. Incluye estados de dominio backend. */
export type TipoDistintivo =
  | 'exito'
  | 'advertencia'
  | 'error'
  | 'informacion'
  | 'neutro'
  // estudiante / beca / permiso / lista
  | 'activa'
  | 'suspendida'
  | 'pendiente_enrolamiento'
  | 'pendiente_baja'
  | 'cancelada'
  | 'finalizada'
  | 'pendiente'
  | 'autorizado'
  | 'rechazado'
  | 'esperando'
  | 'promovido'
  | 'descartado'
  | 'atendida'
  | 'riesgo'
  | 'baja';

const MAPA_ESTILO: Record<TipoDistintivo, string> = {
  exito: 'bg-exito-tinte text-exito-texto',
  advertencia: 'bg-advertencia-tinte text-advertencia-texto',
  error: 'bg-error-tinte text-error-texto',
  informacion: 'bg-info-tinte text-info-texto',
  neutro: 'bg-fondo text-texto-suave',
  activa: 'bg-exito-tinte text-exito-texto',
  suspendida: 'bg-error-tinte text-error-texto',
  pendiente_enrolamiento: 'bg-info-tinte text-info-texto',
  pendiente_baja: 'bg-advertencia-tinte text-advertencia-texto',
  cancelada: 'bg-error-tinte text-error-texto',
  finalizada: 'bg-fondo text-texto-suave',
  pendiente: 'bg-advertencia-tinte text-advertencia-texto',
  autorizado: 'bg-exito-tinte text-exito-texto',
  rechazado: 'bg-error-tinte text-error-texto',
  esperando: 'bg-advertencia-tinte text-advertencia-texto',
  promovido: 'bg-exito-tinte text-exito-texto',
  descartado: 'bg-fondo text-texto-suave',
  atendida: 'bg-exito-tinte text-exito-texto',
  riesgo: 'bg-advertencia-tinte text-advertencia-texto',
  baja: 'bg-error-tinte text-error-texto',
};

const MAPA_ICONO: Record<TipoDistintivo, string> = {
  exito: 'correcto',
  advertencia: 'alerta',
  error: 'incorrecto',
  informacion: 'informacion',
  neutro: 'reloj',
  activa: 'correcto',
  suspendida: 'incorrecto',
  pendiente_enrolamiento: 'informacion',
  pendiente_baja: 'alerta',
  cancelada: 'incorrecto',
  finalizada: 'reloj',
  pendiente: 'alerta',
  autorizado: 'correcto',
  rechazado: 'incorrecto',
  esperando: 'alerta',
  promovido: 'correcto',
  descartado: 'incorrecto',
  atendida: 'correcto',
  riesgo: 'alerta',
  baja: 'incorrecto',
};

@Component({
  selector: 'app-distintivo-estado',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconoComponent],
  template: `<span
    class="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold"
    [class]="clases()"
    [attr.aria-label]="ariaLabel() ?? null"
  >
    <app-icono [nombre]="icono()" [tamano]="14" /><ng-content />
  </span>`,
})
export class DistintivoEstadoComponent {
  readonly tipo = input<TipoDistintivo>('neutro');
  readonly ariaLabel = input<string | null>(null);

  protected readonly clases = computed(() => MAPA_ESTILO[this.tipo()]);
  protected readonly icono = computed(() => MAPA_ICONO[this.tipo()]);
}

/** Convierte `EstudianteOut.activo` etc. a `TipoDistintivo`. */
export function tipoDeEstado(
  activo: boolean,
  extras?: { pendienteEnrolamiento?: boolean },
): TipoDistintivo {
  if (extras?.pendienteEnrolamiento) return 'pendiente_enrolamiento';
  return activo ? 'activa' : 'suspendida';
}
