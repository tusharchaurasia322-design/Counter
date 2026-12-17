export interface PreparedImage {
  dataUrl: string;
  base64: string;
  mimeType: string;
  thumbnailUrl: string;
  width: number;
  height: number;
}

const MAX_ANALYSIS_DIMENSION = 1600;
const THUMBNAIL_MAX_DIMENSION = 720;

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode the selected image.'));
    img.src = src;
  });
}

function renderScaledCanvas(
  img: HTMLImageElement,
  maxDim: number,
  quality: number
): { dataUrl: string; width: number; height: number } {
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
  const targetW = Math.max(1, Math.round(srcW * scale));
  const targetH = Math.max(1, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable.');
  }
  ctx.drawImage(img, 0, 0, targetW, targetH);
  const dataUrl = canvas.toDataURL('image/jpeg', quality);
  return { dataUrl, width: targetW, height: targetH };
}

export async function prepareImageFromSource(src: string): Promise<PreparedImage> {
  const img = await loadHtmlImage(src);
  const main = renderScaledCanvas(img, MAX_ANALYSIS_DIMENSION, 0.9);
  const thumb = renderScaledCanvas(img, THUMBNAIL_MAX_DIMENSION, 0.72);
  const base64 = main.dataUrl.split(',')[1] ?? '';

  return {
    dataUrl: main.dataUrl,
    base64,
    mimeType: 'image/jpeg',
    thumbnailUrl: thumb.dataUrl,
    width: main.width,
    height: main.height,
  };
}

export async function prepareImageFromFile(file: File): Promise<PreparedImage> {
  const objectUrl = URL.createObjectURL(file);
  try {
    return await prepareImageFromSource(objectUrl);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function prepareImageFromUrl(url: string): Promise<PreparedImage> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error('Failed to load sample image.');
  }
  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  try {
    return await prepareImageFromSource(objectUrl);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
