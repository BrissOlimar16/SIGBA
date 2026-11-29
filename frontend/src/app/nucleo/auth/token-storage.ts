import { Injectable, signal } from '@angular/core';
import { TokenPar } from '@nucleo/dominio';

const KEY = 'sigba.auth.tokens';

/** Almacenamiento de tokens. `sessionStorage` por defecto; nunca `JWT_SECRET`. */
@Injectable({ providedIn: 'root' })
export class TokenStorage {
  readonly tokens = signal<TokenPar | null>(this.read());

  set(tokens: TokenPar | null): void {
    this.tokens.set(tokens);
    try {
      if (tokens) sessionStorage.setItem(KEY, JSON.stringify(tokens));
      else sessionStorage.removeItem(KEY);
    } catch {
      /* storage no disponible */
    }
  }

  clear(): void {
    this.set(null);
  }

  private read(): TokenPar | null {
    try {
      const raw = sessionStorage.getItem(KEY);
      return raw ? (JSON.parse(raw) as TokenPar) : null;
    } catch {
      return null;
    }
  }
}
