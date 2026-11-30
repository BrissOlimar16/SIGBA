import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { IconoComponent } from '@nucleo/iconos/icono';
import { MENSAJES } from '@nucleo/mensajes.es';
import { EstadoTerminal, NombreIcono } from '@nucleo/modelos';
import { BotonComponent } from '@compartido/interfaz/boton';
import { CamaraService } from '@nucleo/camara/camara.service';
import { TEXTO_CAMARA } from '@nucleo/camara/texto-camara';
import { SonidosService } from '@nucleo/audio/sonidos.service';
import { normalizarCodigo } from '@nucleo/teclado/codigo';
import { ResultadoVerificacion } from '@nucleo/dominio';
import { FACIAL_REPOSITORY } from '@nucleo/repositorios';

type ClaveEstado = EstadoTerminal['clave'];
type EstadoFacial =
  | 'omitido'
  | 'capturando'
  | 'validando'
  | 'validado'
  | 'sinCamara'
  | 'sinFotograma'
  | 'fallido'
  | 'error';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-terminal-pagina',
  imports: [RouterLink, IconoComponent, BotonComponent],
  templateUrl: './terminal.pagina.html',
})
export class TerminalPagina {
  protected readonly MENSAJES = MENSAJES;
  protected readonly codigo = signal('');
  protected readonly estado = signal<ClaveEstado>('espera');
  protected readonly procesando = signal(false);
  protected readonly estadoFacial = signal<EstadoFacial>('omitido');
  protected readonly latenciaMs = signal<number | null>(null);
  protected readonly modoDemo = signal(false);

  /** Configurables desde la ruta o desde specs; defaults = maqueta offline. */
  protected readonly requiereValidacionFacial = input(true);
  protected readonly permitirFallbackLocal = input(true);
  protected readonly umbralLatenciaMs = input(2000);

  protected readonly camara = inject(CamaraService);
  protected readonly sonidos = inject(SonidosService);
  protected readonly textoCamara = computed(() => TEXTO_CAMARA[this.camara.estado()]);
  protected readonly camaraActiva = computed(() => this.camara.estado() === 'activa');
  protected readonly requiereReanudar = computed(() => {
    const estado = this.camara.estado();
    return estado === 'pausada' || estado === 'desconectada';
  });
  protected readonly cumpleUmbral = computed(() => {
    const latencia = this.latenciaMs();
    return latencia === null || latencia < this.umbralLatenciaMs();
  });
  protected readonly textoFacial = computed(() => MENSAJES.facial[this.estadoFacial()]);
  protected readonly iconoFacial = computed<NombreIcono>(() => {
    switch (this.estadoFacial()) {
      case 'validado':
        return 'correcto';
      case 'sinCamara':
        return 'camara';
      case 'sinFotograma':
      case 'validando':
      case 'capturando':
        return 'escudo';
      case 'fallido':
      case 'error':
        return 'alerta';
      default:
        return 'informacion';
    }
  });

  private readonly estados: Record<ClaveEstado, EstadoTerminal> = {
    espera: {
      clave: 'espera',
      fondo: 'bg-fondo text-texto',
      icono: 'credencial',
      titulo: MENSAJES.terminal.paseCredencial,
      mensaje: MENSAJES.terminal.acerque,
      detalle: MENSAJES.terminal.ayuda,
    },
    aprobado: {
      clave: 'aprobado',
      fondo: 'bg-exito text-white',
      icono: 'correcto',
      titulo: MENSAJES.terminal.aprobadoTitulo,
      mensaje: MENSAJES.terminal.aprobadoMensaje,
      detalle: MENSAJES.terminal.aprobadoDetalle,
    },
    aviso: {
      clave: 'aviso',
      fondo: 'bg-advertencia text-texto',
      icono: 'alerta',
      titulo: MENSAJES.terminal.avisoTitulo,
      mensaje: MENSAJES.terminal.avisoMensaje,
      detalle: MENSAJES.terminal.avisoDetalle,
    },
    rechazo: {
      clave: 'rechazo',
      fondo: 'bg-error text-white',
      icono: 'incorrecto',
      titulo: MENSAJES.terminal.rechazoTitulo,
      mensaje: MENSAJES.terminal.rechazoMensaje,
      detalle: MENSAJES.terminal.rechazoDetalle,
    },
    'sin-conexion': {
      clave: 'sin-conexion',
      fondo: 'bg-terminal-gris text-white',
      icono: 'sin-wifi',
      titulo: MENSAJES.terminal.sinConexionTitulo,
      mensaje: MENSAJES.terminal.sinConexionMensaje,
      detalle: MENSAJES.terminal.sinConexionDetalle,
    },
  };

  private readonly etiquetas: Record<ClaveEstado, string> = {
    espera: MENSAJES.terminal.paseCredencial,
    aprobado: MENSAJES.terminal.verAprobado,
    aviso: MENSAJES.terminal.verAviso,
    rechazo: MENSAJES.terminal.verRechazo,
    'sin-conexion': MENSAJES.terminal.sinConexionBoton,
  };

  protected readonly resultado = computed(() => this.estados[this.estado()]);
  protected readonly etiquetaEstado = computed(
    () => `${MENSAJES.terminal.estado}: ${this.etiquetas[this.estado()]}`,
  );
  protected readonly clasesPantalla = computed(
    () => `fixed inset-0 z-50 flex flex-col ${this.resultado().fondo}`,
  );
  protected readonly clasesControl = computed(() =>
    [
      'inline-flex min-h-9 items-center justify-center gap-2 rounded-lg px-3 text-xs font-semibold transition-colors',
      this.esEspera()
        ? 'border border-borde-control bg-superficie text-texto-suave hover:bg-fondo'
        : 'border border-white/20 bg-white/10 text-white hover:bg-white/20',
    ].join(' '),
  );
  protected readonly esEspera = computed(() => this.estado() === 'espera');

  private readonly facial = inject(FACIAL_REPOSITORY);
  private readonly entradaCodigo = viewChild<ElementRef<HTMLInputElement>>('entradaCodigo');
  private readonly video = viewChild<ElementRef<HTMLVideoElement>>('video');
  private readonly destroyRef = inject(DestroyRef);
  private destruido = false;

  constructor() {
    effect(() => {
      const entrada = this.entradaCodigo();
      if (this.esEspera() && entrada) {
        queueMicrotask(() => this.enfocarSiCorresponde(entrada.nativeElement));
      } else if (!this.esEspera()) {
        this.camara.detener();
      }
    });
    this.destroyRef.onDestroy(() => {
      this.destruido = true;
      this.camara.detener();
    });
  }

  protected async procesar(evento: Event): Promise<void> {
    evento.preventDefault();
    if (this.procesando()) return;
    const valor = normalizarCodigo(this.codigo());
    if (!valor) return;

    this.procesando.set(true);
    this.modoDemo.set(false);
    this.latenciaMs.set(null);
    try {
      const clave = this.clavePorCodigo(valor);
      const resultado = await this.validarFacial(valor, clave);
      if (!this.destruido) this.estado.set(resultado);
    } catch {
      if (!this.destruido) {
        // Volvemos a espera con el código intacto para permitir reintentar.
        this.estadoFacial.set('error');
        this.estado.set('espera');
        this.procesando.set(false);
      }
    } finally {
      if (!this.destruido && this.estado() !== 'espera') {
        this.codigo.set('');
        this.sonidos.reproducir(this.estado());
      }
    }
  }

  protected actualizarCodigo(evento: Event): void {
    const entrada = evento.target as HTMLInputElement;
    const valor = normalizarCodigo(entrada.value);
    entrada.value = valor;
    this.codigo.set(valor);
  }

  protected forzar(estado: ClaveEstado): void {
    if (estado !== 'espera' && this.procesando()) return;
    this.estado.set(estado);
    this.codigo.set('');
    this.procesando.set(estado !== 'espera');
    this.estadoFacial.set('omitido');
    this.latenciaMs.set(null);
    this.modoDemo.set(estado !== 'espera');
    if (estado !== 'espera') this.sonidos.reproducir(estado);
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

  private async validarFacial(codigo: string, claveBase: ClaveEstado): Promise<ClaveEstado> {
    if (!this.requiereValidacionFacial()) {
      this.estadoFacial.set('omitido');
      return claveBase;
    }

    const elemento = this.video()?.nativeElement;
    if (!elemento || this.camara.estado() !== 'activa') {
      this.estadoFacial.set('sinCamara');
      return this.aplicarFallback(claveBase);
    }

    this.estadoFacial.set('capturando');
    const fotograma = this.camara.capturarFotograma(elemento);
    if (!fotograma) {
      this.estadoFacial.set('sinFotograma');
      return this.aplicarFallback(claveBase);
    }

    this.estadoFacial.set('validando');
    const inicio = performance.now();
    let resultado: ResultadoVerificacion;
    try {
      resultado = await this.facial.validar({ codigo_lector: codigo, fotograma });
    } finally {
      this.latenciaMs.set(Math.round(performance.now() - inicio));
    }
    if (this.destruido) return claveBase;

    if (resultado === 'exitoso') {
      this.estadoFacial.set('validado');
      return claveBase;
    }
    if (resultado === 'duplicado') {
      this.estadoFacial.set('validado');
      return 'aviso';
    }
    this.estadoFacial.set('fallido');
    return 'rechazo';
  }

  private aplicarFallback(claveBase: ClaveEstado): ClaveEstado {
    if (!this.permitirFallbackLocal()) return 'rechazo';
    this.modoDemo.set(true);
    return claveBase;
  }

  private clavePorCodigo(valor: string): ClaveEstado {
    if (valor.endsWith('4')) return 'aprobado';
    if (valor.endsWith('5')) return 'aviso';
    if (valor.endsWith('9')) return 'sin-conexion';
    return 'rechazo';
  }

  private enfocarSiCorresponde(entrada: HTMLInputElement): void {
    if (document.activeElement === entrada) return;
    const activo = document.activeElement;
    // Si el usuario está en un control que sigue en pantalla (cámara, sonido,
    // menú), no le robamos el foco. Solo lo recuperamos si quedó en el body o
    // en un botón de resultado que ya fue eliminado al volver a espera.
    if (activo instanceof HTMLElement && activo !== document.body && activo.isConnected) return;
    entrada.focus();
  }
}
