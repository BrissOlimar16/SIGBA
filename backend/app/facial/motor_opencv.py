from functools import lru_cache
from pathlib import Path
from threading import Lock

import cv2
import numpy as np

from app.config import settings

DIMENSION = 128
CONFIANZA_DETECCION = 0.9
MAX_LADO = 960
BLOQUEO_DETECTOR = Lock()


@lru_cache(maxsize=1)
def detector() -> cv2.FaceDetectorYN:
    ruta = Path(settings.models_dir) / "face_detection_yunet_2026may.onnx"
    if not ruta.is_file():
        raise FileNotFoundError(f"Modelo YuNet no encontrado: {ruta}")
    return cv2.FaceDetectorYN.create(str(ruta), "", (320, 320), CONFIANZA_DETECCION, 0.3, 5000)


@lru_cache(maxsize=1)
def reconocedor() -> cv2.FaceRecognizerSF:
    ruta = Path(settings.models_dir) / "face_recognition_sface_2021dec.onnx"
    if not ruta.is_file():
        raise FileNotFoundError(f"Modelo SFace no encontrado: {ruta}")
    return cv2.FaceRecognizerSF.create(str(ruta), "")


def decodificar(contenido: bytes) -> np.ndarray:
    arreglo = np.frombuffer(contenido, dtype=np.uint8)
    imagen = cv2.imdecode(arreglo, cv2.IMREAD_COLOR)
    if imagen is None:
        raise ValueError("Imagen no válida")
    return imagen


def detectar_rostro(imagen: np.ndarray) -> np.ndarray | None:
    altura, anchura = imagen.shape[:2]
    escala = min(1.0, MAX_LADO / max(altura, anchura))
    if escala < 1.0:
        analizada = cv2.resize(
            imagen, (int(anchura * escala), int(altura * escala)), interpolation=cv2.INTER_AREA
        )
    else:
        analizada = imagen
        escala = 1.0
    detector_instancia = detector()
    with BLOQUEO_DETECTOR:
        detector_instancia.setInputSize((analizada.shape[1], analizada.shape[0]))
        _, rostros = detector_instancia.detect(analizada)
    if rostros is None or len(rostros) == 0:
        return None
    mejor = max(rostros, key=lambda rostro: float(rostro[-1])).copy()
    mejor[:14] /= escala
    return mejor


def calidad_rostro(rostro: np.ndarray) -> float:
    return float(rostro[-1])


def recorte_rostro(imagen: np.ndarray, rostro: np.ndarray, expansion: float = 1.5) -> np.ndarray:
    x, y, anchura, altura = (int(valor) for valor in rostro[:4])
    lado = max(anchura, altura)
    centro_x, centro_y = x + anchura / 2, y + altura / 2
    tamano = int(lado * expansion)
    x1, y1 = int(centro_x - tamano / 2), int(centro_y - tamano / 2)
    x2, y2 = x1 + tamano, y1 + tamano
    alto, ancho = imagen.shape[:2]
    recorte = imagen[max(0, y1):min(alto, y2), max(0, x1):min(ancho, x2)]
    if recorte.size == 0:
        raise ValueError("Recorte de rostro vacío")
    return cv2.copyMakeBorder(
        recorte,
        max(0, -y1),
        max(0, y2 - alto),
        max(0, -x1),
        max(0, x2 - ancho),
        cv2.BORDER_REFLECT_101,
    )


def embedding(contenido: bytes) -> tuple[np.ndarray, float]:
    imagen = decodificar(contenido)
    rostro = detectar_rostro(imagen)
    if rostro is None:
        raise ValueError("No se detectó rostro")
    alineado = reconocedor().alignCrop(imagen, rostro)
    vector = np.asarray(reconocedor().feature(alineado), dtype=np.float32).reshape(-1)
    if vector.size < DIMENSION:
        raise ValueError("Embedding de dimensiones inválidas")
    vector = vector[:DIMENSION]
    norma = float(np.linalg.norm(vector))
    if norma == 0:
        raise ValueError("Embedding inválido")
    return vector / norma, calidad_rostro(rostro)


def similitud(embedding_a: bytes, embedding_b: bytes) -> float:
    vector_a = np.frombuffer(embedding_a, dtype=np.float32)
    vector_b = np.frombuffer(embedding_b, dtype=np.float32)
    if vector_a.shape != vector_b.shape or vector_a.size == 0:
        raise ValueError("Embeddings incompatibles")
    denominador = float(np.linalg.norm(vector_a) * np.linalg.norm(vector_b))
    if denominador == 0:
        return 0.0
    return float(np.clip(np.dot(vector_a, vector_b) / denominador, -1.0, 1.0))
