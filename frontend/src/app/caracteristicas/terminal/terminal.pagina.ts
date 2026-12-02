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
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '@nucleo/auth';
import { IconoComponent } from '@nucleo/iconos/icono';
import { MENSAJES } from '@nucleo/mensajes.es';
import { EstadoTerminal, NombreIcono } from '@nucleo/modelos';
import { BotonComponent } from '@compartido/interfaz/boton';
import { CamaraService } from '@nucleo/camara/camara.service';
import { TEXTO_CAMARA } from '@nucleo/camara/texto-camara';
import { SonidosService } from '@nucleo/audio/sonidos.service';
import { esEnter, normalizarCodigo } from '@nucleo/teclado/codigo';
import {
  ApiError,
  Cafeteria,
  CredencialResuelta,
  MetodoIdentificacion,
  ResultadoVerificacion,
} from '@nucleo/dominio';
import {
  ASISTENCIA_REPOSITORY,
  CAFETERIAS_REPOSITORY,
  ESTUDIANTES_REPOSITORY,
  FACIAL_REPOSITORY,
  TIPOS_SERVICIO_REPOSITORY,
} from '@nucleo/repositorios';
import { dataUrlABlob } from '@nucleo/multipart';
import { COMIDA, DESAYUNO, Turno, detectarTurno } from '@nucleo/terminal/turno';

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

interface ResultadoValidacion {
  continuar: boolean;
  fotograma: string | null;
  metodo: MetodoIdentificacion;
  ofrecerContingencia: boolean;
}

function estadoPorError(error: unknown): ClaveEstado {
  const status = error instanceof ApiError ? error.status : (error as { status?: number }).status;
  if (status === 0) return 'sin-conexion';
  if (status === 409) return 'aviso';
  return 'rechazo';
}

function detallePorError(error: unknown): string {
  if (error instanceof ApiError) return error.detail;
  return error instanceof Error ? error.message : MENSAJES.facial.error;
}

/** `409` de asistencia ya registrada para la beca, fecha y turno. */
function esDuplicado(error: ApiError): boolean {
  const texto = JSON.stringify(error.estructurado ?? error.detail).toLowerCase();
  return texto.includes('duplicad');
}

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
  protected readonly credencial = signal<CredencialResuelta | null>(null);
  protected readonly errorResolucion = signal<string | null>(null);
  protected readonly detalleResolucion = signal<string | null>(null);
  protected readonly contingencia = signal(false);
  protected readonly motivo = signal('');
  protected readonly registrando = signal(false);

  protected readonly requiereValidacionFacial = input(true);
  protected readonly permitirContingencia = input(true);
  protected readonly umbralLatenciaMs = input(2000);
  /** Turno inicial. Si no se indica se detecta por la hora local. */
  protected readonly tipoServicioId = input<Turno | null>(null);

  protected readonly turno = signal<Turno>(detectarTurno());
  private readonly idsServicio = signal<Record<Turno, number>>({ 1: DESAYUNO, 2: COMIDA });
  protected readonly cafeterias = signal<Cafeteria[]>([]);
  protected readonly cafeteriaId = signal<number | null>(null);
  protected readonly nombreTurno = computed(() =>
    this.turno() === DESAYUNO ? MENSAJES.terminal.desayuno : MENSAJES.terminal.comida,
  );
  protected readonly cafeteriaActual = computed<Cafeteria | null>(
    () => this.cafeterias().find((c) => c.id === this.cafeteriaId()) ?? null,
  );
  protected readonly nombreCafeteria = computed(() => {
    if (this.esCafeteria()) {
      return this.credencial()?.cafeteria_nombre ?? MENSAJES.terminal.cafeteriaPendiente;
    }
    return (
      this.cafeteriaActual()?.nombre ??
      this.credencial()?.cafeteria_nombre ??
      this.cafeterias()[0]?.nombre ??
      MENSAJES.terminal.cafeteriaPendiente
    );
  });
  protected readonly tituloAviso = computed(
    () => `${MENSAJES.terminal.avisoRecibido} ${this.nombreTurno().toLowerCase()} de hoy`,
  );

  protected readonly auth = inject(AuthService);
  protected readonly camara = inject(CamaraService);
  protected readonly sonidos = inject(SonidosService);
  /** El operador de cafetería no elige turno ni cafetería: los toma de la cuenta. */
  protected readonly esCafeteria = computed(() => this.auth.rol() === 'cafeteria');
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

  protected readonly resultado = computed(() => {
    const base = this.estados[this.estado()];
    return base.clave === 'aviso' ? { ...base, titulo: this.tituloAviso() } : base;
  });
  protected readonly detalle = computed(() => {
    if (this.detalleResolucion()) return this.detalleResolucion();
    if (this.estado() === 'aviso') return `${this.nombreCafeteria()} · ${this.nombreTurno()}`;
    return this.resultado().detalle;
  });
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

  private readonly router = inject(Router);
  private readonly estudiantes = inject(ESTUDIANTES_REPOSITORY);
  private readonly asistencia = inject(ASISTENCIA_REPOSITORY);
  private readonly facial = inject(FACIAL_REPOSITORY);
  private readonly cafeteriasRepo = inject(CAFETERIAS_REPOSITORY);
  private readonly tiposServicioRepo = inject(TIPOS_SERVICIO_REPOSITORY);
  private readonly entradaCodigo = viewChild<ElementRef<HTMLInputElement>>('entradaCodigo');
  private readonly video = viewChild<ElementRef<HTMLVideoElement>>('video');
  private readonly destroyRef = inject(DestroyRef);
  private destruido = false;

  constructor() {
    effect(() => {
      const tipo = this.tipoServicioId();
      if (tipo !== null) this.turno.set(tipo);
    });
    void this.cargarCafeterias();
    void this.cargarTiposServicio();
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
    if (this.procesando() || this.credencial()) return;
    const valor = normalizarCodigo(this.codigo());
    if (valor.length !== 10) {
      this.errorResolucion.set(MENSAJES.terminal.codigoInvalido);
      return;
    }

    this.procesando.set(true);
    this.errorResolucion.set(null);
    this.latenciaMs.set(null);
    this.estadoFacial.set('omitido');
    try {
      const resuelta = await this.estudiantes.resolverCredencial(valor);
      if (!this.destruido) {
        if (!this.esCafeteria() && resuelta.cafeteria_id !== null)
          this.cafeteriaId.set(resuelta.cafeteria_id);
        this.credencial.set(resuelta);
      }
    } catch (e) {
      if (!this.destruido) {
        this.estadoFacial.set('error');
        this.finalizar(estadoPorError(e), detallePorError(e));
      }
    } finally {
      if (!this.destruido) this.procesando.set(false);
    }
  }

  protected alTeclear(evento: KeyboardEvent): void {
    if (!esEnter(evento) || normalizarCodigo(this.codigo()).length === 10) return;
    evento.preventDefault();
    this.errorResolucion.set(MENSAJES.terminal.codigoInvalido);
  }

  protected actualizarCodigo(evento: Event): void {
    const entrada = evento.target as HTMLInputElement;
    const valor = normalizarCodigo(entrada.value);
    entrada.value = valor;
    this.codigo.set(valor);
    this.errorResolucion.set(null);
  }

  protected actualizarMotivo(evento: Event): void {
    this.motivo.set((evento.target as HTMLTextAreaElement).value);
  }

  protected seleccionarTurno(turno: Turno): void {
    this.turno.set(turno);
  }

  protected cambiarCafeteria(evento: Event): void {
    const valor = Number((evento.target as HTMLSelectElement).value);
    this.cafeteriaId.set(Number.isFinite(valor) ? valor : null);
  }

  protected cancelar(): void {
    this.credencial.set(null);
    this.contingencia.set(false);
    this.motivo.set('');
    this.errorResolucion.set(null);
    this.estadoFacial.set('omitido');
    this.codigo.set('');
  }

  protected async confirmar(): Promise<void> {
    const resuelta = this.credencial();
    if (!resuelta || this.registrando()) return;
    this.registrando.set(true);
    this.errorResolucion.set(null);
    try {
      const verificacion = await this.verificar(resuelta);
      if (this.destruido || !verificacion.continuar) {
        if (verificacion.ofrecerContingencia) {
          if (this.permitirContingencia()) this.contingencia.set(true);
          else this.finalizar('rechazo', MENSAJES.facial.sinCamara);
        }
        return;
      }

      await this.asistencia.registrar({
        estudiante_id: resuelta.estudiante_id,
        tipo_servicio_id: this.idServicio(),
        cafeteria_id: this.cafeteriaParaEnvio(),
        metodo: verificacion.metodo,
        imagen: verificacion.fotograma ? dataUrlABlob(verificacion.fotograma) : null,
        codigo_lector: resuelta.codigo_lector,
      });
      if (!this.destruido)
        this.finalizar(
          'aprobado',
          `${resuelta.nombre_completo} · ${
            this.turno() === DESAYUNO
              ? MENSAJES.terminal.desayunoRegistrado
              : MENSAJES.terminal.comidaRegistrada
          }`,
        );
    } catch (e) {
      if (!this.destruido) {
        this.estadoFacial.set('error');
        if (e instanceof ApiError && e.status === 409) {
          this.finalizar(
            'aviso',
            esDuplicado(e) ? MENSAJES.terminal.asistenciaDuplicada : e.detail,
          );
        } else {
          this.errorResolucion.set(detallePorError(e));
        }
      }
    } finally {
      if (!this.destruido) this.registrando.set(false);
    }
  }

  protected async registrarContingencia(): Promise<void> {
    const resuelta = this.credencial();
    if (!resuelta || this.registrando()) return;
    const motivo = this.motivo().trim();
    if (!motivo) {
      this.errorResolucion.set(MENSAJES.terminal.motivoRequerido);
      return;
    }

    this.registrando.set(true);
    this.errorResolucion.set(null);
    try {
      await this.asistencia.contingencia({
        estudiante_id: resuelta.estudiante_id,
        tipo_servicio_id: this.idServicio(),
        cafeteria_id: this.cafeteriaParaEnvio(),
        metodo: 'credencial',
        codigo_lector: resuelta.codigo_lector,
        motivo,
      });
      if (!this.destruido)
        this.finalizar(
          'aprobado',
          `${resuelta.nombre_completo} · ${MENSAJES.terminal.contingenciaRegistrada}`,
        );
    } catch (e) {
      if (!this.destruido) this.errorResolucion.set(detallePorError(e));
    } finally {
      if (!this.destruido) this.registrando.set(false);
    }
  }

  protected forzar(estado: ClaveEstado): void {
    if (estado !== 'espera' && this.procesando()) return;
    this.cancelar();
    this.detalleResolucion.set(null);
    this.estado.set(estado);
    this.procesando.set(estado !== 'espera');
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

  private idServicio(): number {
    return this.idsServicio()[this.turno()];
  }

  private async cargarTiposServicio(): Promise<void> {
    try {
      const tipos = await this.tiposServicioRepo.listar();
      if (this.destruido) return;
      const desayuno = tipos.find((t) => t.nombre === 'desayuno')?.id ?? DESAYUNO;
      const comida = tipos.find((t) => t.nombre === 'comida')?.id ?? COMIDA;
      this.idsServicio.set({ 1: desayuno, 2: comida });
    } catch {
      // Se conservan los ids semánticos si el catálogo no está disponible.
    }
  }

  private async cargarCafeterias(): Promise<void> {
    try {
      const cafeterias = await this.cafeteriasRepo.listar(true);
      if (this.destruido) return;
      this.cafeterias.set(cafeterias);
      if (!this.esCafeteria() && cafeterias.length > 0 && this.cafeteriaId() === null)
        this.cafeteriaId.set(cafeterias[0].id);
    } catch {
      // La cafetería de la credencial se usa como respaldo si el catálogo falla.
    }
  }

  /** La cuenta de cafetería no envía `cafeteria_id`: el backend usa la asignada. */
  private cafeteriaParaEnvio(): number | undefined {
    return this.esCafeteria() ? undefined : (this.cafeteriaId() ?? undefined);
  }

  protected async cerrarSesion(): Promise<void> {
    try {
      await this.auth.logout();
    } catch {
      // La sesión local ya se limpió; no se bloquea la salida si falla la API.
    }
    await this.router.navigate(['/login']);
  }

  private async verificar(resuelta: CredencialResuelta): Promise<ResultadoValidacion> {
    const sinCamara: ResultadoValidacion = {
      continuar: false,
      fotograma: null,
      metodo: 'credencial',
      ofrecerContingencia: true,
    };
    if (!this.requiereValidacionFacial()) {
      this.estadoFacial.set('omitido');
      return { continuar: true, fotograma: null, metodo: 'credencial', ofrecerContingencia: false };
    }

    const elemento = this.video()?.nativeElement;
    if (!elemento || this.camara.estado() !== 'activa') {
      this.estadoFacial.set('sinCamara');
      return sinCamara;
    }

    this.estadoFacial.set('capturando');
    const fotograma = this.camara.capturarFotograma(elemento);
    if (!fotograma) {
      this.estadoFacial.set('sinFotograma');
      return sinCamara;
    }

    this.estadoFacial.set('validando');
    const inicio = performance.now();
    let resultado: ResultadoVerificacion;
    try {
      resultado = await this.facial.validar({
        codigo_lector: resuelta.codigo_lector,
        estudiante_id: resuelta.estudiante_id,
        fotograma,
      });
    } finally {
      this.latenciaMs.set(Math.round(performance.now() - inicio));
    }
    if (this.destruido) return { ...sinCamara, ofrecerContingencia: false };

    if (resultado === 'exitoso') {
      this.estadoFacial.set('validado');
      return { continuar: true, fotograma, metodo: 'rostro', ofrecerContingencia: false };
    }
    if (resultado === 'duplicado') {
      this.estadoFacial.set('validado');
      this.finalizar('aviso', MENSAJES.terminal.asistenciaDuplicada);
      return { ...sinCamara, ofrecerContingencia: false };
    }
    this.estadoFacial.set('fallido');
    this.finalizar('rechazo', MENSAJES.facial.fallido);
    return { ...sinCamara, ofrecerContingencia: false };
  }

  private finalizar(clave: ClaveEstado, detalle: string): void {
    this.detalleResolucion.set(detalle);
    this.estado.set(clave);
    this.credencial.set(null);
    this.contingencia.set(false);
    this.motivo.set('');
    this.errorResolucion.set(null);
    this.codigo.set('');
    this.sonidos.reproducir(clave);
  }

  private enfocarSiCorresponde(entrada: HTMLInputElement): void {
    if (document.activeElement === entrada) return;
    const activo = document.activeElement;
    // No robar el foco a un control que sigue en pantalla (cámara, sonido, menú).
    if (activo instanceof HTMLElement && activo !== document.body && activo.isConnected) return;
    entrada.focus();
  }
}
