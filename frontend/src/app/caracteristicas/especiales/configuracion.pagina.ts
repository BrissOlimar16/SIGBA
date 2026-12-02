import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { BotonComponent } from '@compartido/interfaz/boton';
import { IconoComponent } from '@nucleo/iconos/icono';
import { PanelComponent } from '@compartido/interfaz/panel';
import { MENSAJES } from '@nucleo/mensajes.es';
import { environment } from '../../../environments/environment';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-configuracion-pagina',
  imports: [BotonComponent, IconoComponent, PanelComponent],
  templateUrl: './configuracion.pagina.html',
})
export class ConfiguracionPagina {
  protected readonly MENSAJES = MENSAJES;
  protected readonly appVersion = environment.appVersion;
  protected readonly inicioDesayuno = signal('07:30');
  protected readonly finDesayuno = signal('12:00');
  protected readonly inicioComida = signal('13:00');
  protected readonly finComida = signal('15:30');
  protected readonly umbral = signal(5); // umbral_alerta backend
  protected readonly maximoFaltas = signal(6); // max_faltas backend
  protected readonly cuentaRegresiva = signal(30);
  protected readonly fotogramas = signal(3);
  protected readonly mostrarResultado = signal(4);
  protected readonly pendiente = signal(false);

  protected actualizarUmbral(evento: Event): void {
    this.umbral.set(Number((evento.target as HTMLInputElement).value));
  }

  protected actualizarNumero(senal: (valor: number) => void, evento: Event): void {
    senal(Number((evento.target as HTMLInputElement).value));
  }

  protected guardar(): void {
    // No existe endpoint de configuración: no se simula persistencia.
    this.pendiente.set(true);
  }
}
