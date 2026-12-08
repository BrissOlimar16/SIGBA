from dataclasses import dataclass

import numpy as np

from app.config import settings
from app.facial import liveness, motor_opencv
from app.modelos import ResultadoVerificacion

DIMENSION = 128
VERSION_MODELO = "yunet-2026may+sface-2021dec-v1"
MIN_IMAGENES = 3
MAX_IMAGENES = 5
MUESTRAS_LIVENESS = 5
CALIDAD_MINIMA = 0.70


class ErrorFacial(Exception):
    pass


class CalidadBajaError(ErrorFacial):
    pass


class LivenessError(ErrorFacial):
    pass


@dataclass(frozen=True)
class Enrolamiento:
    embedding: bytes
    calidad: float
    liveness_score: float


@dataclass(frozen=True)
class Verificacion:
    resultado: ResultadoVerificacion
    similitud: float | None
    liveness_score: float | None
    motivo: str | None


def enrolar(imagenes: list[bytes]) -> Enrolamiento:
    if not MIN_IMAGENES <= len(imagenes) <= MAX_IMAGENES:
        raise CalidadBajaError("Se requieren entre 3 y 5 imágenes")

    vectores: list[np.ndarray] = []
    calidades: list[float] = []
    for contenido in imagenes:
        vector, calidad = motor_opencv.embedding(contenido)
        if calidad < CALIDAD_MINIMA:
            raise CalidadBajaError("Calidad de imagen insuficiente")
        vectores.append(vector[:DIMENSION])
        calidades.append(calidad)

    promedio = np.mean(np.stack(vectores), axis=0).astype(np.float32)
    norma = float(np.linalg.norm(promedio))
    if norma == 0:
        raise CalidadBajaError("Embedding inválido")
    promedio = promedio / norma

    puntuacion = liveness.evaluar(imagenes, MUESTRAS_LIVENESS)
    if puntuacion < settings.liveness_logit_threshold:
        raise LivenessError("Prueba de vida no superada")

    return Enrolamiento(
        embedding=promedio.astype(np.float32).tobytes(),
        calidad=round(float(np.mean(calidades)), 4),
        liveness_score=round(puntuacion, 4),
    )


def verificar(contenido: bytes, embeddings: list[bytes]) -> Verificacion:
    if not embeddings:
        return Verificacion(
            resultado=ResultadoVerificacion.no_encontrado,
            similitud=None,
            liveness_score=None,
            motivo="Sin rostro enrolado",
        )

    try:
        vector, calidad = motor_opencv.embedding(contenido)
    except Exception:
        return Verificacion(
            resultado=ResultadoVerificacion.fallido,
            similitud=None,
            liveness_score=None,
            motivo="No se detectó rostro",
        )
    if calidad < CALIDAD_MINIMA:
        return Verificacion(
            resultado=ResultadoVerificacion.fallido,
            similitud=None,
            liveness_score=None,
            motivo="Calidad de imagen insuficiente",
        )

    try:
        puntuacion = liveness.evaluar([contenido], MUESTRAS_LIVENESS)
    except Exception:
        return Verificacion(
            resultado=ResultadoVerificacion.fallido,
            similitud=None,
            liveness_score=None,
            motivo="Prueba de vida no disponible",
        )
    if puntuacion < settings.liveness_logit_threshold:
        return Verificacion(
            resultado=ResultadoVerificacion.fallido,
            similitud=None,
            liveness_score=round(puntuacion, 4),
            motivo="Prueba de vida no superada",
        )

    similitud = max(
        motor_opencv.similitud(vector.astype(np.float32).tobytes(), registrado)
        for registrado in embeddings
    )
    similitud_redondeada = round(similitud, 4)
    if similitud >= settings.face_match_threshold:
        return Verificacion(
            resultado=ResultadoVerificacion.exitoso,
            similitud=similitud_redondeada,
            liveness_score=round(puntuacion, 4),
            motivo=None,
        )
    return Verificacion(
        resultado=ResultadoVerificacion.fallido,
        similitud=similitud_redondeada,
        liveness_score=round(puntuacion, 4),
        motivo="Rostro no coincide",
    )


def buscar_duplicado(embedding: bytes, candidatos: list[tuple[int, bytes]]) -> int | None:
    for estudiante_id, registrado in candidatos:
        if motor_opencv.similitud(embedding, registrado) >= settings.face_match_threshold:
            return estudiante_id
    return None
