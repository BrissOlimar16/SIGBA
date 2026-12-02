from functools import lru_cache
from pathlib import Path

import cv2
import numpy as np

from app.config import settings
from app.facial.motor_opencv import decodificar, detectar_rostro, recorte_rostro

TAMANO = 128
MUESTRAS = 5


@lru_cache(maxsize=1)
def _sesion():
    import onnxruntime as ort

    ruta = Path(settings.models_dir) / "best_model_quantized.onnx"
    if not ruta.is_file():
        raise FileNotFoundError(f"Modelo MiniFASNet no encontrado: {ruta}")
    opciones = ort.SessionOptions()
    opciones.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
    sesion = ort.InferenceSession(
        str(ruta), sess_options=opciones, providers=["CPUExecutionProvider"]
    )
    return sesion, sesion.get_inputs()[0].name


def preprocesar(imagen: np.ndarray) -> np.ndarray:
    altura, anchura = imagen.shape[:2]
    proporcion = TAMANO / max(altura, anchura)
    nueva_anchura, nueva_altura = int(anchura * proporcion), int(altura * proporcion)
    interpolacion = cv2.INTER_LANCZOS4 if proporcion > 1.0 else cv2.INTER_AREA
    redimensionada = cv2.resize(
        imagen, (nueva_anchura, nueva_altura), interpolation=interpolacion
    )
    diferencia_x, diferencia_y = TAMANO - nueva_anchura, TAMANO - nueva_altura
    superior, inferior = diferencia_y // 2, diferencia_y - diferencia_y // 2
    izquierda, derecha = diferencia_x // 2, diferencia_x - diferencia_x // 2
    acolchada = cv2.copyMakeBorder(
        redimensionada,
        superior,
        inferior,
        izquierda,
        derecha,
        cv2.BORDER_REFLECT_101,
    )
    return acolchada.transpose(2, 0, 1).astype(np.float32) / 255.0


def puntuacion(contenido: bytes) -> float:
    imagen = decodificar(contenido)
    rostro = detectar_rostro(imagen)
    if rostro is None:
        raise ValueError("No se detectó rostro para liveness")
    rgb = cv2.cvtColor(imagen, cv2.COLOR_BGR2RGB)
    recorte = recorte_rostro(rgb, rostro)
    sesion, nombre_entrada = _sesion()
    lote = preprocesar(recorte)[None, ...]
    logits = sesion.run([], {nombre_entrada: lote})[0][0]
    return float(logits[0]) - float(logits[1])


def evaluar(contenidos: list[bytes], muestras: int = MUESTRAS) -> float:
    if not contenidos:
        raise ValueError("Sin muestras de liveness")
    valores = [puntuacion(contenido) for contenido in contenidos[:muestras]]
    while len(valores) < muestras:
        valores.append(valores[-1])
    return sum(valores) / len(valores)
