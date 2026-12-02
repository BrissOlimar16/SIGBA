from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app import modelos
from app import repositorio_universidad as universidad
from app.asistencia.servicio import beca_vigente
from app.becas import servicio as becas_servicio
from app.database import get_db
from app.dependencias import require_roles
from app.esquemas import (
    BajaRequest,
    BecaCreate,
    ConsentimientoCreate,
    ConsentimientoOut,
    CredencialCreate,
    EstudianteCreate,
    EstudianteExternoOut,
    EstudianteOut,
    EstudianteUpdate,
    RegistroEstudianteCreate,
    RegistroEstudianteOut,
    ResolverCredencialOut,
)
from app.facial import repositorio as repositorio_facial
from app.modelos import OrigenRegistro, Rol, TipoCredencial

router = APIRouter(prefix="/api/estudiantes", tags=["estudiantes"])


def _audit(db: Session, usuario_id: int, accion: str, estudiante_id: int, detalle: dict) -> None:
    db.add(
        modelos.Auditoria(
            usuario_id=usuario_id,
            accion=accion,
            entidad="estudiantes",
            entidad_id=estudiante_id,
            detalle=detalle,
        )
    )


def _audit_universidad(db: Session, usuario_id: int, accion: str, detalle: dict) -> None:
    db.add(
        modelos.Auditoria(
            usuario_id=usuario_id,
            accion=accion,
            entidad="universidad",
            entidad_id=None,
            detalle=detalle,
        )
    )


def _borrar_rostros(db: Session, usuario_id: int, estudiante_id: int, motivo: str) -> None:
    eliminados = repositorio_facial.borrar(db, estudiante_id)
    db.add(
        modelos.Auditoria(
            usuario_id=usuario_id,
            accion="borrado_rostros",
            entidad="rostros",
            entidad_id=estudiante_id,
            detalle={"motivo": motivo, "registros": eliminados},
        )
    )


def _validar_codigo_lector(db: Session, codigo: str, estudiante_id: int | None = None) -> None:
    estudiantes = db.query(modelos.Estudiante).filter(
        modelos.Estudiante.codigo_lector == codigo,
        modelos.Estudiante.activo.is_(True),
    )
    credenciales = (
        db.query(modelos.Credencial)
        .join(modelos.Estudiante, modelos.Estudiante.id == modelos.Credencial.estudiante_id)
        .filter(
            modelos.Credencial.codigo_lector == codigo,
            modelos.Credencial.activa.is_(True),
            modelos.Estudiante.activo.is_(True),
        )
    )
    if estudiante_id is not None:
        estudiantes = estudiantes.filter(modelos.Estudiante.id != estudiante_id)
        credenciales = credenciales.filter(modelos.Estudiante.id != estudiante_id)
    conflicto = estudiantes.first()
    if conflicto is None:
        credencial = credenciales.first()
        if credencial is not None:
            conflicto = db.get(modelos.Estudiante, credencial.estudiante_id)
    if conflicto is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "mensaje": f"RFID ya asignado a la matrícula {conflicto.matricula}. Reportar a Servicios Escolares.",
                "matricula": conflicto.matricula,
                "codigo_lector": codigo,
            },
        )


def _desactivar_credenciales(db: Session, estudiante: modelos.Estudiante) -> int:
    desactivadas = (
        db.query(modelos.Credencial)
        .filter(
            modelos.Credencial.estudiante_id == estudiante.id,
            modelos.Credencial.activa.is_(True),
        )
        .update(
            {
                modelos.Credencial.activa: False,
                modelos.Credencial.desactivada_en: datetime.now(UTC),
            },
            synchronize_session=False,
        )
    )
    estudiante.codigo_lector = None
    return int(desactivadas)


def _externo_verificado(datos: RegistroEstudianteCreate) -> dict | None:
    if not datos.verificado_externo:
        return None
    try:
        if datos.codigo_lector:
            resultados = universidad.listar_alumnos(rfid=datos.codigo_lector, limite=2)
        else:
            externo = universidad.buscar_alumno_exacto(datos.matricula)
            resultados = [externo] if externo is not None else []
    except universidad.UniversidadNoDisponible as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Padrón universitario no disponible. Intenta más tarde.",
        ) from exc

    if not resultados:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "mensaje": "No se encontró la credencial en el padrón universitario.",
                "codigo_lector": datos.codigo_lector,
                "matricula": datos.matricula,
            },
        )
    if len(resultados) > 1:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "mensaje": "El RFID está duplicado en el padrón universitario. Reportar a Servicios Escolares.",
                "codigo_lector": datos.codigo_lector,
                "matriculas": [fila["matricula"] for fila in resultados],
            },
        )

    externo = resultados[0]
    if externo["matricula"] != datos.matricula:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "mensaje": "El RFID pertenece a otra matrícula. Reportar a Servicios Escolares.",
                "codigo_lector": datos.codigo_lector,
                "matricula_padron": externo["matricula"],
                "matricula_capturada": datos.matricula,
            },
        )
    if externo.get("tipo_persona") in {"T1", "trabajador"}:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="T1 no es alumno")
    return externo


def _activar_credencial(
    db: Session,
    estudiante: modelos.Estudiante,
    datos: CredencialCreate,
) -> None:
    _validar_codigo_lector(db, datos.codigo_lector, estudiante.id)
    db.query(modelos.Credencial).filter(
        modelos.Credencial.estudiante_id == estudiante.id,
        modelos.Credencial.activa.is_(True),
    ).update(
        {
            modelos.Credencial.activa: False,
            modelos.Credencial.desactivada_en: datetime.now(UTC),
        },
        synchronize_session=False,
    )
    db.add(
        modelos.Credencial(
            estudiante_id=estudiante.id,
            codigo_lector=datos.codigo_lector,
            tipo=datos.tipo,
        )
    )
    estudiante.codigo_lector = datos.codigo_lector


@router.get("/resolver-credencial", response_model=ResolverCredencialOut)
def resolver_credencial(
    codigo: str,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin, Rol.cafeteria)),
) -> ResolverCredencialOut:
    if len(codigo) != 10 or not codigo.isdigit():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Credencial no encontrada")

    credencial = (
        db.query(modelos.Credencial)
        .filter(
            modelos.Credencial.codigo_lector == codigo,
            modelos.Credencial.activa.is_(True),
        )
        .first()
    )
    if credencial is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Credencial no encontrada")

    estudiante = db.get(modelos.Estudiante, credencial.estudiante_id)
    if estudiante is None or not estudiante.activo:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Estudiante no activo")

    beca = beca_vigente(db, estudiante.id, usuario.cafeteria_id)
    if beca is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "mensaje": "Sin beca vigente para el periodo/cafetería",
                "estudiante_id": estudiante.id,
                "cafeteria_id": usuario.cafeteria_id,
                "codigo_lector": codigo,
            },
        )
    cafeteria = db.get(modelos.Cafeteria, beca.cafeteria_id)
    if cafeteria is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cafetería de la beca no encontrada",
        )

    nombre_completo = " ".join(
        parte for parte in (estudiante.nombres, estudiante.apellidos) if parte
    )
    return ResolverCredencialOut(
        estudiante_id=estudiante.id,
        matricula=estudiante.matricula,
        nombre_completo=nombre_completo,
        codigo_lector=codigo,
        activo=estudiante.activo,
        beca_id=beca.id,
        cafeteria_id=cafeteria.id,
        cafeteria_nombre=cafeteria.nombre,
        mensaje="Credencial válida",
    )


@router.get("", response_model=list[EstudianteOut])
def listar_estudiantes(
    matricula: str | None = None,
    nombres: str | None = None,
    codigo_lector: str | None = None,
    activo: bool | None = None,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin, Rol.cafeteria)),
) -> list[modelos.Estudiante]:
    consulta = db.query(modelos.Estudiante)
    if matricula:
        consulta = consulta.filter(modelos.Estudiante.matricula.ilike(f"%{matricula}%"))
    if nombres:
        consulta = consulta.filter(
            (modelos.Estudiante.nombres.ilike(f"%{nombres}%"))
            | (modelos.Estudiante.apellidos.ilike(f"%{nombres}%"))
        )
    if codigo_lector:
        consulta = consulta.filter(modelos.Estudiante.codigo_lector == codigo_lector)
    if activo is not None:
        consulta = consulta.filter(modelos.Estudiante.activo.is_(activo))
    return consulta.order_by(modelos.Estudiante.apellidos, modelos.Estudiante.nombres).all()


@router.get("/externos", response_model=list[EstudianteExternoOut])
def buscar_estudiantes_externos(
    matricula: str | None = None,
    nombres: str | None = None,
    licenciatura_codigo: str | None = None,
    periodo_codigo: str | None = None,
    rfid: str | None = Query(default=None, pattern=r"^\d{10}$"),
    limite: int = 50,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin)),
) -> list[dict]:
    try:
        resultados = universidad.listar_alumnos(
            matricula=matricula,
            nombres=nombres,
            licenciatura_codigo=licenciatura_codigo,
            periodo_codigo=periodo_codigo,
            rfid=rfid,
            limite=max(1, min(limite, 200)),
        )
    except universidad.UniversidadNoDisponible as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Padrón universitario no disponible. Intenta más tarde.",
        ) from exc
    _audit_universidad(
        db,
        usuario.id,
        "consulta_padron",
        {
            "rfid": rfid,
            "matricula": matricula,
            "nombres": nombres,
            "resultados": len(resultados),
        },
    )
    return resultados


@router.get("/{estudiante_id}", response_model=EstudianteOut)
def obtener_estudiante(
    estudiante_id: int,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin, Rol.cafeteria)),
) -> modelos.Estudiante:
    estudiante = db.get(modelos.Estudiante, estudiante_id)
    if estudiante is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Estudiante no encontrado")
    return estudiante


@router.post("/registro", response_model=RegistroEstudianteOut, status_code=status.HTTP_201_CREATED)
def registrar_estudiante(
    datos: RegistroEstudianteCreate,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin)),
) -> RegistroEstudianteOut:
    existe = (
        db.query(modelos.Estudiante)
        .filter(modelos.Estudiante.matricula == datos.matricula)
        .first()
    )
    if existe is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "mensaje": "Matrícula ya registrada. Use la ficha del alumno para actualizar su credencial.",
                "estudiante_id": existe.id,
                "matricula": existe.matricula,
            },
        )

    externo = _externo_verificado(datos)
    if datos.codigo_lector:
        _validar_codigo_lector(db, datos.codigo_lector)

    nombres = (externo or {}).get("nombres") or datos.nombres
    carrera_codigo = (externo or {}).get("licenciatura_codigo") or datos.carrera_codigo
    carrera_nombre = (externo or {}).get("carrera_nombre") or datos.carrera_nombre

    estudiante = modelos.Estudiante(
        matricula=datos.matricula,
        nombres=nombres,
        apellidos=datos.apellidos,
        carrera_codigo=carrera_codigo,
        carrera_nombre=carrera_nombre,
        contacto=datos.contacto,
        codigo_lector=datos.codigo_lector,
        origen=OrigenRegistro.externo if externo is not None else OrigenRegistro.manual,
        verificado_externo=externo is not None,
    )
    db.add(estudiante)
    db.flush()

    if datos.codigo_lector:
        db.add(
            modelos.Credencial(
                estudiante_id=estudiante.id,
                codigo_lector=datos.codigo_lector,
                tipo=TipoCredencial.credencial,
            )
        )

    beca = None
    lista_espera_id = None
    mensaje = "Alumno registrado con credencial."
    try:
        beca = becas_servicio.crear_beca(
            db,
            usuario.id,
            BecaCreate(
                estudiante_id=estudiante.id,
                periodo_id=datos.periodo_id,
                cafeteria_id=datos.cafeteria_id,
            ),
        )
        mensaje = "Alumno registrado y beca asignada."
    except becas_servicio.CupoLleno as exc:
        lista_espera_id = exc.lista_espera_id
        mensaje = "Alumno registrado. Sin cupo: quedó en lista de espera."

    _audit(
        db,
        usuario.id,
        "registro_rfid" if datos.verificado_externo else "alta",
        estudiante.id,
        {
            "matricula": estudiante.matricula,
            "codigo_lector": datos.codigo_lector,
            "verificado_externo": datos.verificado_externo,
            "beca_id": beca.id if beca is not None else None,
            "lista_espera_id": lista_espera_id,
        },
    )
    db.commit()
    return RegistroEstudianteOut(
        estudiante=estudiante,
        beca=beca,
        lista_espera_id=lista_espera_id,
        mensaje=mensaje,
    )


@router.post("", response_model=EstudianteOut, status_code=status.HTTP_201_CREATED)
def crear_estudiante(
    datos: EstudianteCreate,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin)),
) -> modelos.Estudiante:
    existe = db.query(modelos.Estudiante).filter(modelos.Estudiante.matricula == datos.matricula).first()
    if existe is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Matrícula ya registrada")

    if datos.codigo_lector:
        _validar_codigo_lector(db, datos.codigo_lector)

    estudiante = modelos.Estudiante(
        matricula=datos.matricula,
        nombres=datos.nombres,
        apellidos=datos.apellidos,
        carrera_codigo=datos.carrera_codigo,
        carrera_nombre=datos.carrera_nombre,
        contacto=datos.contacto,
        codigo_lector=datos.codigo_lector,
        origen=OrigenRegistro.manual,
    )
    db.add(estudiante)
    db.flush()

    if datos.codigo_lector:
        db.add(
            modelos.Credencial(
                estudiante_id=estudiante.id,
                codigo_lector=datos.codigo_lector,
                tipo=TipoCredencial.ficha,
            )
        )
    _audit(db, usuario.id, "alta", estudiante.id, {"matricula": estudiante.matricula})
    db.commit()
    return estudiante


@router.post("/importar", response_model=EstudianteOut)
def importar_estudiante(
    matricula: str,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin)),
) -> modelos.Estudiante:
    try:
        externo = universidad.buscar_alumno_exacto(matricula)
    except universidad.UniversidadNoDisponible as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Padrón universitario no disponible. Intenta más tarde.",
        ) from exc
    if externo is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Alumno no encontrado en el snapshot")
    if externo["tipo_persona"] in {"T1", "trabajador"}:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="T1 no es alumno")
    _audit_universidad(
        db,
        usuario.id,
        "consulta_padron_importacion",
        {"matricula": matricula, "encontrado": True, "rfid": externo.get("rfid")},
    )

    estudiante = (
        db.query(modelos.Estudiante)
        .filter(modelos.Estudiante.matricula == externo["matricula"])
        .first()
    )
    if estudiante is None:
        estudiante = modelos.Estudiante(matricula=externo["matricula"])
        db.add(estudiante)

    estudiante.nombres = externo["nombres"]
    estudiante.carrera_codigo = externo["licenciatura_codigo"]
    estudiante.carrera_nombre = externo.get("carrera_nombre")
    estudiante.origen = OrigenRegistro.externo
    estudiante.verificado_externo = True
    db.flush()

    _audit(
        db,
        usuario.id,
        "importacion_externa",
        estudiante.id,
        {"matricula": estudiante.matricula, "carrera_codigo": estudiante.carrera_codigo},
    )
    db.commit()
    return estudiante


@router.patch("/{estudiante_id}", response_model=EstudianteOut)
def actualizar_estudiante(
    estudiante_id: int,
    datos: EstudianteUpdate,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin)),
) -> modelos.Estudiante:
    estudiante = db.get(modelos.Estudiante, estudiante_id)
    if estudiante is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Estudiante no encontrado")

    cambios = datos.model_dump(exclude_unset=True)
    for campo, valor in cambios.items():
        setattr(estudiante, campo, valor)
    credenciales_desactivadas = 0
    if cambios.get("activo") is False:
        _borrar_rostros(db, usuario.id, estudiante_id, "baja por edición")
        credenciales_desactivadas = _desactivar_credenciales(db, estudiante)
    _audit(
        db,
        usuario.id,
        "edicion",
        estudiante.id,
        {"campos": sorted(cambios), "credenciales_desactivadas": credenciales_desactivadas},
    )
    db.commit()
    return estudiante


@router.post("/{estudiante_id}/baja", response_model=EstudianteOut)
def dar_baja_estudiante(
    estudiante_id: int,
    datos: BajaRequest,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin)),
) -> modelos.Estudiante:
    estudiante = db.get(modelos.Estudiante, estudiante_id)
    if estudiante is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Estudiante no encontrado")

    estudiante.activo = False
    _borrar_rostros(db, usuario.id, estudiante_id, datos.motivo)
    credenciales_desactivadas = _desactivar_credenciales(db, estudiante)
    _audit(
        db,
        usuario.id,
        "baja",
        estudiante.id,
        {"motivo": datos.motivo, "credenciales_desactivadas": credenciales_desactivadas},
    )
    db.commit()
    return estudiante


@router.post("/{estudiante_id}/reactivar", response_model=EstudianteOut)
def reactivar_estudiante(
    estudiante_id: int,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin)),
) -> modelos.Estudiante:
    estudiante = db.get(modelos.Estudiante, estudiante_id)
    if estudiante is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Estudiante no encontrado")

    estudiante.activo = True
    _audit(db, usuario.id, "reactivacion", estudiante.id, {})
    db.commit()
    return estudiante


@router.post("/{estudiante_id}/credenciales", response_model=EstudianteOut)
def registrar_credencial(
    estudiante_id: int,
    datos: CredencialCreate,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin)),
) -> modelos.Estudiante:
    estudiante = db.get(modelos.Estudiante, estudiante_id)
    if estudiante is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Estudiante no encontrado")

    _activar_credencial(db, estudiante, datos)
    _audit(
        db,
        usuario.id,
        "credencial",
        estudiante.id,
        {"codigo_lector": datos.codigo_lector, "tipo": datos.tipo.value},
    )
    db.commit()
    return estudiante


@router.post("/{estudiante_id}/consentimiento", response_model=ConsentimientoOut)
def registrar_consentimiento(
    estudiante_id: int,
    datos: ConsentimientoCreate,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin, Rol.cafeteria)),
) -> modelos.Consentimiento:
    estudiante = db.get(modelos.Estudiante, estudiante_id)
    if estudiante is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Estudiante no encontrado")

    consentimiento = (
        db.query(modelos.Consentimiento)
        .filter(
            modelos.Consentimiento.estudiante_id == estudiante_id,
            modelos.Consentimiento.version_politica == datos.version_politica,
        )
        .first()
    )
    if consentimiento is None:
        consentimiento = modelos.Consentimiento(
            estudiante_id=estudiante_id,
            version_politica=datos.version_politica,
        )
        db.add(consentimiento)

    consentimiento.aceptado = datos.aceptado
    consentimiento.fecha_aceptacion = datetime.now(UTC) if datos.aceptado else None
    db.flush()
    if not datos.aceptado:
        _borrar_rostros(db, usuario.id, estudiante_id, "revocación de consentimiento")
    _audit(
        db,
        usuario.id,
        "consentimiento",
        estudiante.id,
        {"aceptado": datos.aceptado, "version": datos.version_politica},
    )
    db.commit()
    return consentimiento


@router.get("/{estudiante_id}/consentimiento", response_model=ConsentimientoOut)
def obtener_consentimiento(
    estudiante_id: int,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin, Rol.cafeteria)),
) -> modelos.Consentimiento:
    estudiante = db.get(modelos.Estudiante, estudiante_id)
    if estudiante is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Estudiante no encontrado")

    consentimiento = (
        db.query(modelos.Consentimiento)
        .filter(modelos.Consentimiento.estudiante_id == estudiante_id)
        .order_by(modelos.Consentimiento.id.desc())
        .first()
    )
    if consentimiento is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Consentimiento no encontrado")
    return consentimiento
