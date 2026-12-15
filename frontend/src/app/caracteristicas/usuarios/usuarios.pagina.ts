import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { BotonComponent } from '@compartido/interfaz/boton';
import { EstadoCargaComponent } from '@compartido/interfaz/estado-carga';
import { EstadoErrorComponent } from '@compartido/interfaz/estado-error';
import { PanelComponent } from '@compartido/interfaz/panel';
import { ApiError, Cafeteria, Rol, UsuarioOut } from '@nucleo/dominio';
import {
  CAFETERIAS_REPOSITORY,
  USUARIOS_REPOSITORY,
} from '@nucleo/repositorios';

interface FormularioUsuario {
  username: string;
  password: string;
  nombre: string;
  rol: Rol;
  cafeteria_id: number | null;
  activo: boolean;
}

const FORMULARIO_INICIAL: FormularioUsuario = {
  username: '',
  password: '',
  nombre: '',
  rol: 'admin',
  cafeteria_id: null,
  activo: true,
};

@Component({
  selector: 'app-usuarios-pagina',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, BotonComponent, EstadoCargaComponent, EstadoErrorComponent, PanelComponent],
  template: `
    <div class="space-y-5">
      <div>
        <h2 class="text-lg font-bold text-texto">Usuarios del sistema</h2>
        <p class="mt-1 text-sm text-texto-suave">
          Administra cuentas, roles y la cafetería asignada a cada usuario.
        </p>
      </div>

      @if (aviso()) {
        <p class="rounded-lg bg-exito-tinte p-3 text-sm text-exito-texto" role="status">
          {{ aviso() }}
        </p>
      }
      @if (error()) {
        <p class="rounded-lg bg-error-tinte p-3 text-sm text-error-texto" role="alert">
          {{ error() }}
        </p>
      }

      <app-panel [titulo]="editando() ? 'Editar usuario' : 'Nuevo usuario'">
        <form class="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2" (ngSubmit)="guardar()">
          <label class="flex flex-col gap-1 text-sm font-semibold text-texto">
            Usuario
            <input
              class="h-10 rounded-control border border-borde-control bg-superficie px-3 font-normal disabled:bg-fondo"
              name="username"
              [(ngModel)]="formulario.username"
              [disabled]="editando() !== null"
              required
            />
          </label>
          <label class="flex flex-col gap-1 text-sm font-semibold text-texto">
            Nombre completo
            <input
              class="h-10 rounded-control border border-borde-control bg-superficie px-3 font-normal"
              name="nombre"
              [(ngModel)]="formulario.nombre"
              required
            />
          </label>
          <label class="flex flex-col gap-1 text-sm font-semibold text-texto">
            Contraseña {{ editando() ? '(dejar vacío para conservar)' : '' }}
            <input
              type="password"
              class="h-10 rounded-control border border-borde-control bg-superficie px-3 font-normal"
              name="password"
              [(ngModel)]="formulario.password"
              [required]="editando() === null"
            />
          </label>
          <label class="flex flex-col gap-1 text-sm font-semibold text-texto">
            Rol
            <select
              class="h-10 rounded-control border border-borde-control bg-superficie px-3 font-normal"
              name="rol"
              [(ngModel)]="formulario.rol"
            >
              <option value="admin">Administrador</option>
              <option value="superadmin">Superadministrador</option>
              <option value="cafeteria">Cafetería</option>
            </select>
          </label>
          @if (formulario.rol === 'cafeteria') {
            <label class="flex flex-col gap-1 text-sm font-semibold text-texto">
              Cafetería
              <select
                class="h-10 rounded-control border border-borde-control bg-superficie px-3 font-normal"
                name="cafeteria"
                [(ngModel)]="formulario.cafeteria_id"
              >
                <option [ngValue]="null">Selecciona una cafetería</option>
                @for (cafeteria of cafeterias(); track cafeteria.id) {
                  <option [ngValue]="cafeteria.id">{{ cafeteria.nombre }}</option>
                }
              </select>
            </label>
          }
          <label class="flex items-center gap-2 text-sm font-semibold text-texto">
            <input type="checkbox" name="activo" [(ngModel)]="formulario.activo" />
            Usuario activo
          </label>
          <div class="flex gap-2 sm:col-span-2">
            <app-boton tipo="submit" [cargando]="guardando()">{{
              editando() ? 'Guardar cambios' : 'Crear usuario'
            }}</app-boton>
            @if (editando()) {
              <app-boton variante="secundario" (activar)="cancelar()">Cancelar</app-boton>
            }
          </div>
        </form>
      </app-panel>

      @if (cargando()) {
        <app-estado-carga />
      } @else if (error()) {
        <app-estado-error [mensaje]="error()!" (reintentar)="cargar()" />
      } @else {
        <app-panel titulo="Cuentas registradas">
          <div class="overflow-x-auto">
            <table class="w-full min-w-[720px] text-left">
              <thead class="bg-fondo text-[11px] uppercase tracking-wider text-texto-suave">
                <tr>
                  <th class="px-5 py-3 font-bold">Usuario</th>
                  <th class="px-5 py-3 font-bold">Nombre</th>
                  <th class="px-5 py-3 font-bold">Rol</th>
                  <th class="px-5 py-3 font-bold">Cafetería</th>
                  <th class="px-5 py-3 font-bold">Estado</th>
                  <th class="px-5 py-3 font-bold"></th>
                </tr>
              </thead>
              <tbody class="divide-y divide-borde">
                @for (usuario of usuarios(); track usuario.id) {
                  <tr>
                    <td class="px-5 py-4 text-sm font-semibold text-texto">
                      {{ usuario.username }}
                    </td>
                    <td class="px-5 py-4 text-sm text-texto-suave">{{ usuario.nombre }}</td>
                    <td class="px-5 py-4 text-sm text-texto-suave">{{ usuario.rol }}</td>
                    <td class="px-5 py-4 text-sm text-texto-suave">
                      {{ nombreCafeteria(usuario.cafeteria_id) }}
                    </td>
                    <td class="px-5 py-4 text-sm">
                      <span
                        [class]="
                          usuario.activo
                            ? 'rounded-full bg-exito-tinte px-2 py-1 text-xs font-semibold text-exito-texto'
                            : 'rounded-full bg-fondo px-2 py-1 text-xs font-semibold text-texto-suave'
                        "
                        >{{ usuario.activo ? 'Activo' : 'Inactivo' }}</span
                      >
                    </td>
                    <td class="px-5 py-4 text-right">
                      <app-boton variante="fantasma" (activar)="editar(usuario)"
                        >Editar</app-boton
                      >
                    </td>
                  </tr>
                } @empty {
                  <tr>
                    <td class="px-5 py-10 text-center text-sm text-texto-suave" colspan="6">
                      No hay usuarios registrados.
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </app-panel>
      }
    </div>
  `,
})
export class UsuariosPagina {
  private readonly usuariosRepo = inject(USUARIOS_REPOSITORY);
  private readonly cafeteriasRepo = inject(CAFETERIAS_REPOSITORY);

  protected readonly cargando = signal(true);
  protected readonly guardando = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly aviso = signal<string | null>(null);
  protected readonly usuarios = signal<UsuarioOut[]>([]);
  protected readonly cafeterias = signal<Cafeteria[]>([]);
  protected readonly editando = signal<UsuarioOut | null>(null);
  protected formulario: FormularioUsuario = { ...FORMULARIO_INICIAL };

  constructor() {
    void this.cargar();
  }

  async cargar(): Promise<void> {
    this.cargando.set(true);
    try {
      const [usuarios, cafeterias] = await Promise.all([
        this.usuariosRepo.listar(),
        this.cafeteriasRepo.listar(),
      ]);
      this.usuarios.set(usuarios);
      this.cafeterias.set(cafeterias);
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.detail : 'No se pudieron cargar los usuarios.');
    } finally {
      this.cargando.set(false);
    }
  }

  protected nombreCafeteria(id: number | null): string {
    if (!id) return '—';
    return this.cafeterias().find((c) => c.id === id)?.nombre ?? `Cafetería ${id}`;
  }

  protected editar(usuario: UsuarioOut): void {
    this.editando.set(usuario);
    this.formulario = {
      username: usuario.username,
      password: '',
      nombre: usuario.nombre,
      rol: usuario.rol,
      cafeteria_id: usuario.cafeteria_id,
      activo: usuario.activo,
    };
    this.aviso.set(null);
    this.error.set(null);
  }

  protected cancelar(): void {
    this.editando.set(null);
    this.formulario = { ...FORMULARIO_INICIAL };
    this.error.set(null);
  }

  protected async guardar(): Promise<void> {
    if (this.guardando()) return;
    this.error.set(null);
    this.aviso.set(null);
    const cafeteriaId = this.formulario.rol === 'cafeteria' ? this.formulario.cafeteria_id : null;
    if (this.formulario.rol === 'cafeteria' && cafeteriaId === null) {
      this.error.set('Selecciona la cafetería para el rol cafeteria.');
      return;
    }
    if (!this.formulario.username.trim() || !this.formulario.nombre.trim()) {
      this.error.set('Usuario y nombre son obligatorios.');
      return;
    }
    if (!this.editando() && this.formulario.password.length < 8) {
      this.error.set('La contraseña debe tener al menos 8 caracteres.');
      return;
    }

    this.guardando.set(true);
    try {
      const actual = this.editando();
      if (actual) {
        const cambios = {
          nombre: this.formulario.nombre,
          rol: this.formulario.rol,
          cafeteria_id: cafeteriaId,
          activo: this.formulario.activo,
          ...(this.formulario.password ? { password: this.formulario.password } : {}),
        };
        const actualizado = await this.usuariosRepo.actualizar(actual.id, cambios);
        this.usuarios.update((lista) =>
          lista.map((u) => (u.id === actualizado.id ? actualizado : u)),
        );
        this.aviso.set('Usuario actualizado.');
      } else {
        const creado = await this.usuariosRepo.crear({
          username: this.formulario.username,
          password: this.formulario.password,
          nombre: this.formulario.nombre,
          rol: this.formulario.rol,
          cafeteria_id: cafeteriaId,
          activo: this.formulario.activo,
        });
        this.usuarios.update((lista) => [...lista, creado]);
        this.aviso.set('Usuario creado.');
      }
      this.cancelar();
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.detail : 'No se pudo guardar el usuario.');
    } finally {
      this.guardando.set(false);
    }
  }
}
