import { ApiError } from '@nucleo/dominio';

export function aApiError(error: unknown): ApiError {
  const e = error as {
    status?: number;
    error?: { detail?: unknown } | string;
    message?: string;
  } | null;
  const cuerpo = typeof e?.error === 'string' ? e.error : e?.error?.detail;
  const detalle =
    typeof cuerpo === 'string' ? cuerpo : cuerpo ? JSON.stringify(cuerpo) : (e?.message ?? 'Error');
  return new ApiError(e?.status ?? 0, detalle, error);
}
