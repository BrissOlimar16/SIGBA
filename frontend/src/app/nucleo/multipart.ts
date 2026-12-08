export function dataUrlABlob(dataUrl: string): Blob {
  const [cabecera, contenido = ''] = dataUrl.split(',');
  const tipo = cabecera?.match(/^data:([^;]+)/)?.[1] ?? 'image/jpeg';
  const binario = atob(contenido);
  const bytes = new Uint8Array(binario.length);
  for (let i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i);
  return new Blob([bytes], { type: tipo });
}

export function agregarImagen(
  form: FormData,
  campo: string,
  imagen: Blob | string | null | undefined,
  nombre = 'foto.jpg',
): void {
  if (!imagen) return;
  form.append(campo, typeof imagen === 'string' ? dataUrlABlob(imagen) : imagen, nombre);
}
