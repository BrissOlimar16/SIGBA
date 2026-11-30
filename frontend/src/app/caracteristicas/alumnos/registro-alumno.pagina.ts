import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { BotonComponent } from '@compartido/interfaz/boton';
import { IconoComponent } from '@nucleo/iconos/icono';
import { PanelComponent } from '@compartido/interfaz/panel';
import { MENSAJES } from '@nucleo/mensajes.es';
import { ESTUDIANTES_REPOSITORY } from '@nucleo/repositorios';
import { ApiError } from '@nucleo/dominio';
import { esEnter, normalizarCodigo } from '@nucleo/teclado/codigo';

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
  protected readonly pasando = signal(false);

  private readonly cdr = inject(ChangeDetectorRef);
  private readonly matricula = viewChild<ElementRef<HTMLInputElement>>('matricula');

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

  /** Enter del lector: avanza de paso una sola vez y deja el foco en Matrícula. */
  protected alEnterCodigo(evento: Event): void {
    if (!esEnter(evento as KeyboardEvent)) return;
    evento.preventDefault();
    if (this.pasando() || this.pasoActivo() !== 0) return;

    const control = this.form.controls.codigo_lector;
    const codigo = normalizarCodigo(control.value);
    control.setValue(codigo, { emitEvent: false });
    if (codigo.length !== 10) {
      control.markAsTouched();
      return;
    }

    this.pasando.set(true);
    this.avanzar();
    this.cdr.detectChanges();
    this.matricula()?.nativeElement.focus();
    this.pasando.set(false);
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
