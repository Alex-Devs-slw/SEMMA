const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

function loadImageElement(file) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('No se pudo leer la imagen seleccionada.'));
    };
    img.src = objectUrl;
  });
}

function canvasToBlob(canvas, mimeType, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('No se pudo comprimir la imagen.'));
          return;
        }
        resolve(blob);
      },
      mimeType,
      quality
    );
  });
}

/**
 * Comprime una imagen en el navegador antes de subirla:
 * - Redimensiona proporcionalmente a máx. 1600 px en su lado más largo.
 * - Exporta como JPEG (o WebP si se indica) con calidad ~0.82.
 * - Verifica que el archivo final no exceda 5 MB.
 */
export async function compressImageFile(
  file,
  { maxDimension = 1600, quality = 0.82, outputMime = 'image/jpeg' } = {}
) {
  if (!(file instanceof File)) {
    throw new Error('Selecciona un archivo de imagen válido.');
  }

  const inputType = (file.type || '').toLowerCase();
  if (!ALLOWED_IMAGE_TYPES.has(inputType)) {
    throw new Error('Formato no compatible. Utiliza JPG, PNG o WebP.');
  }

  let source;
  let width;
  let height;
  let cleanup = () => {};

  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file);
    source = bitmap;
    width = bitmap.width;
    height = bitmap.height;
    cleanup = () => bitmap.close();
  } else {
    const img = await loadImageElement(file);
    source = img;
    width = img.naturalWidth;
    height = img.naturalHeight;
  }

  try {
    let targetW = width;
    let targetH = height;
    const longestSide = Math.max(width, height);
    if (longestSide > maxDimension) {
      const ratio = maxDimension / longestSide;
      targetW = Math.max(1, Math.round(width * ratio));
      targetH = Math.max(1, Math.round(height * ratio));
    }

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Tu navegador no soporta procesamiento de imágenes en Canvas.');
    }

    // Fondo blanco para PNG transparentes exportados a JPEG
    if (outputMime === 'image/jpeg') {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, targetW, targetH);
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, 0, 0, targetW, targetH);

    let currentQuality = quality;
    let blob = await canvasToBlob(canvas, outputMime, currentQuality);

    // Si aún excede 5 MB, bajar calidad gradualmente
    while (blob.size > MAX_UPLOAD_BYTES && currentQuality > 0.5) {
      currentQuality = Number((currentQuality - 0.1).toFixed(2));
      blob = await canvasToBlob(canvas, outputMime, currentQuality);
    }

    if (blob.size > MAX_UPLOAD_BYTES) {
      throw new Error('La imagen sigue excediendo el límite de 5 MB tras comprimirla.');
    }

    const ext = outputMime === 'image/webp' ? 'webp' : 'jpg';
    const baseName = (file.name || 'imagen').replace(/\.[^.]+$/, '');
    const compressedFile = new File([blob], `${baseName}.${ext}`, {
      type: outputMime,
      lastModified: Date.now(),
    });

    return {
      file: compressedFile,
      width: targetW,
      height: targetH,
      originalSize: file.size,
      compressedSize: compressedFile.size,
    };
  } finally {
    cleanup();
  }
}
