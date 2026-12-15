import { Routes } from '@angular/router';
import { authGuard } from '@nucleo/guards/auth.guard';
import { rolGuard } from '@nucleo/guards/rol.guard';
import { redirigirSegunRol } from '@nucleo/guards/redireccion.guard';
import { rolesDeRuta } from '@nucleo/seguridad';

export const routes: Routes = [
  {
    path: 'login',
    title: 'Inicio de sesión · SIGBA',
    loadComponent: () =>
      import('./caracteristicas/autenticacion/login.pagina').then((modulo) => modulo.LoginPagina),
  },
  { path: '', pathMatch: 'full', redirectTo: redirigirSegunRol },
  {
    path: 'terminal',
    title: 'SIGBA · Terminal de cafetería',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./caracteristicas/terminal/terminal.pagina').then((modulo) => modulo.TerminalPagina),
  },
  {
    path: 'admin',
    canActivate: [authGuard],
    canActivateChild: [rolGuard],
    loadComponent: () =>
      import('@compartido/interfaz/cascaron-admin').then((modulo) => modulo.CascaronAdmin),
    children: [
      {
        path: '',
        pathMatch: 'full',
        redirectTo: 'inicio',
        data: { roles: rolesDeRuta('/admin/inicio') },
      },
      {
        path: 'inicio',
        title: 'Inicio · SIGBA',
        data: { roles: rolesDeRuta('/admin/inicio') },
        loadComponent: () =>
          import('./caracteristicas/inicio/inicio.pagina').then((modulo) => modulo.InicioPagina),
      },
      {
        path: 'alumnos',
        title: 'Alumnos · SIGBA',
        data: { roles: rolesDeRuta('/admin/alumnos') },
        loadComponent: () =>
          import('./caracteristicas/alumnos/lista-alumnos.pagina').then(
            (modulo) => modulo.ListaAlumnosPagina,
          ),
      },
      {
        path: 'alumnos/nuevo',
        title: 'Registrar alumno · SIGBA',
        data: { roles: rolesDeRuta('/admin/alumnos') },
        loadComponent: () =>
          import('./caracteristicas/alumnos/registro-alumno.pagina').then(
            (modulo) => modulo.RegistroAlumnoPagina,
          ),
      },
      {
        path: 'alumnos/:id',
        title: 'Detalle de alumno · SIGBA',
        data: { roles: rolesDeRuta('/admin/alumnos') },
        loadComponent: () =>
          import('./caracteristicas/alumnos/detalle-alumno.pagina').then(
            (modulo) => modulo.DetalleAlumnoPagina,
          ),
      },
      {
        path: 'becas',
        title: 'Becas · SIGBA',
        data: { roles: rolesDeRuta('/admin/becas') },
        loadComponent: () =>
          import('./caracteristicas/becas/becas.pagina').then((modulo) => modulo.BecasPagina),
      },
      {
        path: 'enrolamiento',
        title: 'Enrolamiento · SIGBA',
        data: { roles: rolesDeRuta('/admin/enrolamiento') },
        loadComponent: () =>
          import('./caracteristicas/enrolamiento/enrolamiento.pagina').then(
            (modulo) => modulo.EnrolamientoPagina,
          ),
      },
      {
        path: 'lista-espera',
        title: 'Lista de espera · SIGBA',
        data: { roles: rolesDeRuta('/admin/lista-espera') },
        loadComponent: () =>
          import('./caracteristicas/lista-espera/lista-espera.pagina').then(
            (modulo) => modulo.ListaEsperaPagina,
          ),
      },
      {
        path: 'bajas-alertas',
        title: 'Bajas y alertas · SIGBA',
        data: { roles: rolesDeRuta('/admin/bajas-alertas') },
        loadComponent: () =>
          import('./caracteristicas/alertas/alertas.pagina').then(
            (modulo) => modulo.AlertasPagina,
          ),
      },
      {
        path: 'casos',
        title: 'Casos · SIGBA',
        data: { roles: rolesDeRuta('/admin/casos') },
        loadComponent: () =>
          import('./caracteristicas/casos/casos.pagina').then((modulo) => modulo.CasosPagina),
      },
      {
        path: 'justificaciones',
        title: 'Justificaciones · SIGBA',
        data: { roles: rolesDeRuta('/admin/justificaciones') },
        loadComponent: () =>
          import('./caracteristicas/genericas/justificaciones.pagina').then(
            (modulo) => modulo.JustificacionesPagina,
          ),
      },
      {
        path: 'calendario',
        title: 'Calendario · SIGBA',
        data: { roles: rolesDeRuta('/admin/calendario') },
        loadComponent: () =>
          import('./caracteristicas/especiales/calendario.pagina').then(
            (modulo) => modulo.CalendarioPagina,
          ),
      },
      {
        path: 'periodos',
        title: 'Periodos · SIGBA',
        data: { roles: rolesDeRuta('/admin/periodos') },
        loadComponent: () =>
          import('./caracteristicas/periodos/periodos.pagina').then(
            (modulo) => modulo.PeriodosPagina,
          ),
      },
      {
        path: 'reportes',
        title: 'Reportes · SIGBA',
        data: { roles: rolesDeRuta('/admin/reportes') },
        loadComponent: () =>
          import('./caracteristicas/especiales/reportes.pagina').then(
            (modulo) => modulo.ReportesPagina,
          ),
      },
      {
        path: 'usuarios',
        title: 'Usuarios · SIGBA',
        data: { roles: rolesDeRuta('/admin/usuarios') },
        loadComponent: () =>
          import('./caracteristicas/usuarios/usuarios.pagina').then(
            (modulo) => modulo.UsuariosPagina,
          ),
      },
      {
        path: 'configuracion',
        title: 'Configuración · SIGBA',
        data: { roles: rolesDeRuta('/admin/configuracion') },
        loadComponent: () =>
          import('./caracteristicas/especiales/configuracion.pagina').then(
            (modulo) => modulo.ConfiguracionPagina,
          ),
      },
      {
        path: 'bitacora',
        title: 'Bitácora · SIGBA',
        data: { roles: rolesDeRuta('/admin/bitacora') },
        loadComponent: () =>
          import('./caracteristicas/auditoria/auditoria.pagina').then(
            (modulo) => modulo.AuditoriaPagina,
          ),
      },
    ],
  },
  { path: '**', redirectTo: redirigirSegunRol },
];
