import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { BotonComponent } from '@compartido/interfaz/boton';
import { IconoComponent } from '@nucleo/iconos/icono';
import { PanelComponent } from '@compartido/interfaz/panel';
import { MENSAJES } from '@nucleo/mensajes.es';
import { ESTUDIANTES_REPOSITORY } from '@nucleo/repositorios';
import { ApiError } from '@nucleo/dominio';

@Component({
  selector: 'app-registro-alumno-pagina',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, ReactiveFormsModule, BotonComponent, IconoComponent, PanelComponent],
  templateUrl: './registro-alumno.pagina.html',
})
export class RegistroAlumnoPagina {
  protected readonly MENSAJES = MENSAJES;
  private readonly fb = inject(FormBuilder);
  private readonly repo = inject(ESTUDIANTES_REPOSITORY);

  protected readonly pasos = [
    MENSAJES.registro.credencial,
    MENSAJES.registro.datos,
    MENSAJES.registro.resumen,
  ];
  protected readonly pasoActivo = signal(0);
  protected readonly enviando = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly guardado = signal(false);

  protected readonly form = this.fb.nonNullable.group({
    codigo_lector: ['', [Validators.pattern(/^\d{10}$/)]],
    matricula: ['', [Validators.required, Validators.maxLength(40)]],
    nombres: ['', [Validators.required, Validators.maxLength(200)]],
    apellidos: ['', [Validators.maxLength(200)]],
    carrera_codigo: ['', [Validators.maxLength(20)]],
    carrera_nombre: ['', [Validators.maxLength(160)]],
    contacto: ['', [Validators.maxLength(200)]],
  });

  protected avanzar(): void {
    this.pasoActivo.update((v) => Math.min(v + 1, this.pasos.length - 1));
  }
  protected retroceder(): void {
    this.pasoActivo.update((v) => Math.max(v - 1, 0));
  }

  protected async guardar(): Promise<void> {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.enviando.set(true);
    this.error.set(null);
    const v = this.form.getRawValue();
    try {
      await this.repo.crear({
        matricula: v.matricula,
        nombres: v.nombres,
        apellidos: v.apellidos || undefined,
        carrera_codigo: v.carrera_codigo || null,
        carrera_nombre: v.carrera_nombre || null,
        contacto: v.contacto || null,
        codigo_lector: v.codigo_lector || null,
      });
      this.guardado.set(true);
    } catch (e) {
      this.error.set(e instanceof ApiError ? `${e.detail} (${e.status})` : 'No se pudo registrar.');
    } finally {
      this.enviando.set(false);
    }
  }
}
