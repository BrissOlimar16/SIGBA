import { MENSAJES } from '@nucleo/mensajes.es';
import { EstadoCamara } from './camara.service';

/** Textos centralizados para los estados de la vista previa de cámara. */
export const TEXTO_CAMARA: Record<EstadoCamara, string> = {
  inactiva: MENSAJES.camara.inactiva,
  solicitando: MENSAJES.camara.solicitando,
  activa: MENSAJES.camara.activa,
  pausada: MENSAJES.camara.pausada,
  desconectada: MENSAJES.camara.desconectada,
  'sin-permiso': MENSAJES.camara.sinPermiso,
  'sin-dispositivo': MENSAJES.camara.sinDispositivo,
  ocupada: MENSAJES.camara.ocupada,
  error: MENSAJES.camara.error,
};
