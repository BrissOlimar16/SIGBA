import { MENSAJES } from '@nucleo/mensajes.es';
import { MetricaMaqueta } from '@nucleo/modelos';

export const METRICAS: MetricaMaqueta[] = [
  {
    etiqueta: MENSAJES.inicio.entregasHoy,
    valor: '422',
    detalle: MENSAJES.inicio.deEsperadas,
    icono: 'utensilios',
    tono: 'azul',
    tendencia: '12%',
  },
  {
    etiqueta: MENSAJES.inicio.alumnosRiesgo,
    valor: '18',
    detalle: MENSAJES.inicio.conFaltas,
    icono: 'campana',
    tono: 'ambar',
  },
  {
    etiqueta: MENSAJES.inicio.bajasPendientes,
    valor: '4',
    detalle: MENSAJES.inicio.requierenRevision,
    icono: 'usuarios',
    tono: 'rojo',
  },
  {
    etiqueta: MENSAJES.inicio.casosAbiertos,
    valor: '7',
    detalle: MENSAJES.inicio.nuevosHoy,
    icono: 'casos',
    tono: 'verde',
  },
];
