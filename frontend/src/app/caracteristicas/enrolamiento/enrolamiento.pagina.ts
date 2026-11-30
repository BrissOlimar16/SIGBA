import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { BotonComponent } from '@compartido/interfaz/boton';
import { DistintivoEstadoComponent } from '@compartido/interfaz/distintivo-estado';
import { IconoComponent } from '@nucleo/iconos/icono';
import { PanelComponent } from '@compartido/interfaz/panel';
import { MENSAJES } from '@nucleo/mensajes.es';
import { CamaraService } from '@nucleo/camara/camara.service';
import { TEXTO_CAMARA } from '@nucleo/camara/texto-camara';
import { FACIAL_REPOSITORY } from '@nucleo/repositorios';

const REFERENCIA_MOCK = '202410284';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-enrolamiento-pagina',
  imports: [BotonComponent, DistintivoEstadoComponent, IconoComponent, PanelComponent],
  templateUrl: './enrolamiento.pagina.html',
})
export class EnrolamientoPagina {
  protected readonly MENSAJES = MENSAJES;
  protected readonly consentimiento = signal(false);
  protected readonly capturas = signal(0);
  protected readonly mensaje = signal('');
  protected readonly camara = inject(CamaraService);
  protected readonly ultimoFotograma = this.camara.ultimoFotograma;
  protected readonly fotogramas = signal<string[]>([]);
  protected readonly guardando = signal(false);
  protected readonly tituloCapturas = computed(
    () => `${MENSAJES.enrolamiento.capturas} (${this.capturas()}/3)`,
  );
  protected readonly capturasReales = computed(() => this.fotogramas().length);
  protected readonly camaraActiva = computed(() => this.camara.estado() === 'activa');
  protected readonly requiereReanudar = computed(() => {
    const estado = this.camara.estado();
    return estado === 'pausada' || estado === 'desconectada';
  });
  protected readonly textoCamara = computed(() => TEXTO_CAMARA[this.camara.estado()]);

  private readonly facial = inject(FACIAL_REPOSITORY);
  private readonly video = viewChild<ElementRef<HTMLVideoElement>>('video');
  private readonly destroyRef = inject(DestroyRef);
  private destruido = false;

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.destruido = true;
      this.camara.detener();
    });
  }

  protected alternarCamara(): void {
    const elemento = this.video()?.nativeElement;
    if (!elemento) return;
    if (this.camara.estado() === 'activa' || this.camara.estado() === 'solicitando') {
      this.camara.detener();
      return;
    }
    void this.camara.conectar(elemento);
  }

  protected async reanudarCamara(): Promise<void> {
    await this.camara.reanudar(this.video()?.nativeElement);
  }

  protected reiniciar(): void {
    this.capturas.set(0);
    this.fotogramas.set([]);
    this.mensaje.set('');
  }

  protected capturar(): void {
    if (!this.consentimiento()) {
      this.mensaje.set(MENSAJES.enrolamiento.avisoCapturas);
      return;
    }
    if (this.capturas() >= 3) return;

    const elemento = this.video()?.nativeElement;
    const fotograma = elemento ? this.camara.capturarFotograma(elemento) : null;
    if (fotograma) this.fotogramas.update((valor) => [...valor, fotograma].slice(-3));
    this.capturas.update((valor) => Math.min(valor + 1, 3));
    this.mensaje.set(fotograma ? MENSAJES.camara.fotograma : MENSAJES.camara.demo);
  }

  protected async guardar(): Promise<void> {
    if (this.guardando()) return;
    if (this.capturas() < 3 || !this.consentimiento()) {
      this.mensaje.set(MENSAJES.enrolamiento.avisoCapturas);
      return;
    }

    this.guardando.set(true);
    this.mensaje.set(MENSAJES.facial.registrando);
    try {
      const registrados = await this.facial.registrar({
        referencia: REFERENCIA_MOCK,
        fotogramas: [...this.fotogramas()],
        consentimiento: true,
      });
      if (!this.destruido) {
        this.mensaje.set(`${MENSAJES.enrolamiento.guardado} (${registrados.length})`);
      }
    } catch {
      if (!this.destruido) this.mensaje.set(MENSAJES.facial.errorRegistro);
    } finally {
      if (!this.destruido) this.guardando.set(false);
    }
  }
}
