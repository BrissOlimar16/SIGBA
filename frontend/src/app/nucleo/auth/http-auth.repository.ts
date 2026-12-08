import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { LoginRequest, MensajeOut, RefreshRequest, TokenPar } from '@nucleo/dominio';
import { AuthRepository } from './auth.repository';

/** `POST /api/auth/login`, `/refresh`, `/logout`. Registrada por `provideAuth({ http: true })`. */
@Injectable()
export class HttpAuthRepository implements AuthRepository {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/auth`;

  async login(req: LoginRequest): Promise<TokenPar> {
    return firstValueFrom(this.http.post<TokenPar>(`${this.base}/login`, req));
  }
  async refresh(req: RefreshRequest): Promise<TokenPar> {
    return firstValueFrom(this.http.post<TokenPar>(`${this.base}/refresh`, req));
  }
  async logout(req: RefreshRequest): Promise<MensajeOut> {
    return firstValueFrom(this.http.post<MensajeOut>(`${this.base}/logout`, req));
  }
}
