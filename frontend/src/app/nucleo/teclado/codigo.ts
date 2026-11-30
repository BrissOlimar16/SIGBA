/** Normaliza lo que envía el lector de credenciales (o el usuario). */
export function normalizarCodigo(valor: string): string {
  return valor.trim().replace(/\D/g, '').slice(0, 10);
}

/** Enter confirmado, sin contar composición de caracteres (teclados IME). */
export function esEnter(evento: KeyboardEvent): boolean {
  return evento.key === 'Enter' && !evento.isComposing;
}
