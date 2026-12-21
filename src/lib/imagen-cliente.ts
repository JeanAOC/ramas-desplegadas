// Utilidades de imágenes para el navegador: se reducen antes de enviarlas, para que
// el envío sea rápido y quepa en el límite de tamaño de una petición en Vercel.

type Opciones = { anchoMax?: number; formato?: "png" | "jpeg"; calidad?: number };

/** Reduce una imagen a un ancho máximo y la vuelve a codificar (JPG por defecto, PNG para logos y firmas). */
export async function reducirImagen(
  archivo: Blob,
  { anchoMax = 1600, formato = "jpeg", calidad = 0.88 }: Opciones = {},
): Promise<{ blob: Blob; tipo: string }> {
  const mapa = await createImageBitmap(archivo);
  const escala = Math.min(1, anchoMax / mapa.width);
  const ancho = Math.max(1, Math.round(mapa.width * escala));
  const alto = Math.max(1, Math.round(mapa.height * escala));

  const lienzo = document.createElement("canvas");
  lienzo.width = ancho;
  lienzo.height = alto;
  const ctx = lienzo.getContext("2d");
  if (!ctx) throw new Error("El navegador no pudo procesar la imagen.");
  if (formato === "jpeg") {
    // el JPG no tiene transparencia: se pinta fondo blanco
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, ancho, alto);
  }
  ctx.drawImage(mapa, 0, 0, ancho, alto);
  mapa.close();

  const tipo = formato === "png" ? "image/png" : "image/jpeg";
  const blob = await new Promise<Blob | null>((resolver) => lienzo.toBlob(resolver, tipo, calidad));
  if (!blob) throw new Error("El navegador no pudo procesar la imagen.");
  return { blob, tipo };
}

/** Contenido en base64 (sin el prefijo «data:…») de un archivo. */
export function aBase64(blob: Blob): Promise<string> {
  return new Promise((resolver, rechazar) => {
    const lector = new FileReader();
    lector.onload = () => resolver(String(lector.result).split(",")[1] ?? "");
    lector.onerror = () => rechazar(new Error("No se pudo leer la imagen."));
    lector.readAsDataURL(blob);
  });
}
