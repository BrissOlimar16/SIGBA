import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { BotonComponent } from '@compartido/interfaz/boton';
import { IconoComponent } from '@nucleo/iconos/icono';
import { PanelComponent } from '@compartido/interfaz/panel';
import { MENSAJES } from '@nucleo/mensajes.es';
import { Cafeteria } from '@nucleo/dominio';
import { CAFETERIAS_REPOSITORY } from '@nucleo/repositorios';
import { environment } from '../../../environments/environment';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-configuracion-pagina',
  imports: [BotonComponent, IconoComponent, PanelComponent],
  templateUrl: './configuracion.pagina.html',
})
export class ConfiguracionPagina implements OnInit {
  protected readonly MENSAJES = MENSAJES;
  protected readonly appVersion = environment.appVersion;
  protected readonly cafeterias = signal<Cafeteria[]>([]);
  protected readonly cafeteriaId = signal<number | null>(null);
  protected readonly errorCafeterias = signal<string | null>(null);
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

  private readonly cafeteriasRepo = inject(CAFETERIAS_REPOSITORY);

  ngOnInit(): void {
    void this.cargarCafeterias();
  }

  protected cambiarCafeteria(evento: Event): void {
    const valor = Number((evento.target as HTMLSelectElement).value);
    this.cafeteriaId.set(Number.isFinite(valor) ? valor : null);
    this.pendiente.set(false);
  }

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

  private async cargarCafeterias(): Promise<void> {
    try {
      const cafeterias = await this.cafeteriasRepo.listar(true);
      this.cafeterias.set(cafeterias);
      if (cafeterias.length > 0 && this.cafeteriaId() === null)
        this.cafeteriaId.set(cafeterias[0].id);
    } catch {
      this.errorCafeterias.set(MENSAJES.configuracion.sinCafeterias);
    }
  }
}
