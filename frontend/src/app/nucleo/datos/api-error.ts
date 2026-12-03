import { ApiError } from '@nucleo/dominio';

interface ErrorHttp {
  status?: number;
  error?: { detail?: unknown } | string | null;
  message?: string;
}

/**
 * Convierte un `HttpErrorResponse` en `ApiError` sin perder información.
 * - `detail` queda como mensaje legible.
 * - `estructurado` conserva el `detail` original (objeto/array), p. ej.
 *   `{ mensaje: 'Cupo lleno', lista_espera_id: 12 }` de un 409.
 */
export function aApiError(error: unknown): ApiError {
  const e = error as ErrorHttp | null;
  const cuerpo = typeof e?.error === 'string' ? e.error : e?.error?.detail;

  let detalle = e?.message ?? 'Error';
  let estructurado: unknown = null;

  if (typeof cuerpo === 'string') {
    detalle = cuerpo;
  } else if (Array.isArray(cuerpo)) {
    estructurado = cuerpo;
    detalle = cuerpo.map(mensajeDeValidacion).join('; ') || detalle;
  } else if (cuerpo && typeof cuerpo === 'object') {
    estructurado = cuerpo;
    const objeto = cuerpo as Record<string, unknown>;
    const mensaje = objeto['mensaje'] ?? objeto['detail'] ?? objeto['msg'];
    detalle = typeof mensaje === 'string' ? mensaje : JSON.stringify(cuerpo);
  }

  return new ApiError(e?.status ?? 0, detalle, error, estructurado);
}

function mensajeDeValidacion(item: unknown): string {
  if (item && typeof item === 'object') {
    const campo = item as Record<string, unknown>;
    if (typeof campo['msg'] === 'string') return campo['msg'];
  }
  return typeof item === 'string' ? item : JSON.stringify(item);
}
