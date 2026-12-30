import type { DocumentRole, UploadedDoc } from '../../shared/types';

const MAX_PDF_BYTES = 6 * 1024 * 1024; // 6 MB
const MAX_VIDEO_BYTES = 80 * 1024 * 1024; // 80 MB (processed strictly locally in browser)
const MAX_IMAGE_DIM = 1600;
const JPEG_QUALITY = 0.82;
const MAX_VIDEO_DIM = 1400;
const VIDEO_JPEG_QUALITY = 0.8;

const IMAGE_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp', 'heic', 'heif']);
const VIDEO_EXTENSIONS = new Set(['mp4', 'mov', 'webm', 'm4v']);

function getExtension(filename: string): string {
  const parts = filename.toLowerCase().split('.');
  return parts.length > 1 ? parts[parts.length - 1] : '';
}

function readAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('讀取檔案失敗，請重試。'));
    reader.readAsDataURL(file);
  });
}

function loadImage(dataUrl: string, isHeic: boolean): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () =>
      reject(
        new Error(
          isHeic
            ? '此瀏覽器暫不支援直接讀取 iPhone HEIC 原圖，請改用截圖（PNG/JPG）或改用 Safari 開啟。'
            : '圖片格式無法解析，請改用 JPG、PNG 或 WEBP。'
        )
      );
    img.src = dataUrl;
  });
}

async function compressImage(file: File, isHeic: boolean): Promise<{
  mimeType: string;
  base64: string;
  sizeBytes: number;
}> {
  const originalDataUrl = await readAsDataUrl(file);
  const img = await loadImage(originalDataUrl, isHeic);

  let width = img.width;
  let height = img.height;
  if (width > MAX_IMAGE_DIM || height > MAX_IMAGE_DIM) {
    const ratio = Math.min(MAX_IMAGE_DIM / width, MAX_IMAGE_DIM / height);
    width = Math.round(width * ratio);
    height = Math.round(height * ratio);
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const base64 = originalDataUrl.split(',')[1] || '';
    return { mimeType: file.type || 'image/jpeg', base64, sizeBytes: file.size };
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  const compressedUrl = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
  const base64 = compressedUrl.split(',')[1] || '';
  const approxBytes = Math.floor((base64.length * 3) / 4);

  return {
    mimeType: 'image/jpeg',
    base64,
    sizeBytes: approxBytes,
  };
}

function formatTimestamp(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const mm = String(Math.floor(total / 60)).padStart(2, '0');
  const ss = String(total % 60).padStart(2, '0');
  return `${mm}m${ss}s`;
}

function waitForEvent(
  target: HTMLVideoElement,
  eventName: 'loadedmetadata' | 'seeked' | 'error'
): Promise<void> {
  return new Promise((resolve, reject) => {
    const onSuccess = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error('此影片無法在瀏覽器內解析，請改用截圖（PNG/JPG）或較常見的 MP4 格式。'));
    };
    const cleanup = () => {
      target.removeEventListener(eventName, onSuccess);
      target.removeEventListener('error', onError);
    };
    target.addEventListener(eventName, onSuccess, { once: true });
    target.addEventListener('error', onError, { once: true });
  });
}

function computeFrameDiff(prev: Uint8ClampedArray, curr: Uint8ClampedArray): number {
  let sum = 0;
  const pixelCount = prev.length / 4;
  for (let i = 0; i < prev.length; i += 4) {
    sum +=
      Math.abs(prev[i] - curr[i]) +
      Math.abs(prev[i + 1] - curr[i + 1]) +
      Math.abs(prev[i + 2] - curr[i + 2]);
  }
  return pixelCount > 0 ? sum / (pixelCount * 3) : 0;
}

async function extractVideoKeyframes(
  file: File,
  role: DocumentRole,
  maxFrames: number
): Promise<UploadedDoc[]> {
  if (file.size > MAX_VIDEO_BYTES) {
    throw new Error(
      `影片「${file.name}」大小為 ${(file.size / 1024 / 1024).toFixed(1)} MB，超過本機處理上限 80 MB。建議剪短到只保留「保障明細頁」片段後再試，或改用截圖。`
    );
  }
  if (maxFrames <= 0) {
    throw new Error('已達目前模式的檔案數量上限，請先移除不需要的檔案後再上傳錄影。');
  }

  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';

  try {
    const metaPromise = waitForEvent(video, 'loadedmetadata');
    video.src = objectUrl;
    await metaPromise;

    const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
    const rawWidth = video.videoWidth || 720;
    const rawHeight = video.videoHeight || 1280;

    if (duration <= 0) {
      throw new Error('無法讀取影片長度，請改用手機截圖上傳。');
    }

    // Step A: Scan candidate timestamps (~1.2-1.5s apart, max 20 seeks) on a tiny 64x64 canvas
    // to detect distinct screens and skip static duplicates.
    const startT = Math.min(0.15, duration * 0.05);
    const endT = Math.max(startT, duration - Math.min(0.15, duration * 0.05));
    const candidateCount =
      duration <= 2
        ? 1
        : Math.min(20, Math.max(3, Math.ceil((endT - startT) / 1.25) + 1));

    const candidates =
      candidateCount === 1
        ? [duration * 0.3]
        : Array.from(
            { length: candidateCount },
            (_, i) => startT + ((endT - startT) * i) / (candidateCount - 1)
          );

    const diffSize = 64;
    const diffCanvas = document.createElement('canvas');
    diffCanvas.width = diffSize;
    diffCanvas.height = diffSize;
    const diffCtx = diffCanvas.getContext('2d', { willReadFrequently: true });

    const SCENE_CHANGE_THRESHOLD = 12; // Mean absolute RGB diff (0-255)
    let distinctTimestamps: number[] = [];

    if (diffCtx && candidates.length > 1) {
      const keptFrames: Uint8ClampedArray[] = [];
      for (const t of candidates) {
        const seekPromise = waitForEvent(video, 'seeked');
        video.currentTime = t;
        await seekPromise;

        diffCtx.drawImage(video, 0, 0, diffSize, diffSize);
        const currPixels = diffCtx.getImageData(0, 0, diffSize, diffSize).data;

        const isDistinctFromAll = keptFrames.every(
          (prev) => computeFrameDiff(prev, currPixels) >= SCENE_CHANGE_THRESHOLD
        );
        if (isDistinctFromAll) {
          distinctTimestamps.push(t);
          keptFrames.push(new Uint8ClampedArray(currPixels));
        }
      }
    } else {
      distinctTimestamps = candidates;
    }

    // Step B: Downsample evenly if more distinct screens than allowed `maxFrames`.
    const frameCap = Math.min(maxFrames, 5);
    const chosenTimestamps =
      distinctTimestamps.length <= frameCap
        ? distinctTimestamps
        : Array.from({ length: frameCap }, (_, i) => {
            const idx = Math.round((i * (distinctTimestamps.length - 1)) / (frameCap - 1));
            return distinctTimestamps[idx];
          });

    // Step C: Render ONLY the selected distinct timestamps at full JPEG quality.
    let width = rawWidth;
    let height = rawHeight;
    if (width > MAX_VIDEO_DIM || height > MAX_VIDEO_DIM) {
      const ratio = Math.min(MAX_VIDEO_DIM / width, MAX_VIDEO_DIM / height);
      width = Math.round(width * ratio);
      height = Math.round(height * ratio);
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('瀏覽器無法建立畫面擷取畫布，請改用截圖上傳。');
    }

    const baseName = file.name.replace(/\.[^.]+$/, '') || '螢幕錄影';
    const docs: UploadedDoc[] = [];

    for (const targetTime of chosenTimestamps) {
      const seekPromise = waitForEvent(video, 'seeked');
      video.currentTime = targetTime;
      await seekPromise;

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(video, 0, 0, width, height);

      const dataUrl = canvas.toDataURL('image/jpeg', VIDEO_JPEG_QUALITY);
      const base64 = dataUrl.split(',')[1] || '';
      const approxBytes = Math.floor((base64.length * 3) / 4);

      docs.push({
        id: crypto.randomUUID(),
        name: `${baseName}_${formatTimestamp(targetTime)}.jpg`,
        role,
        mimeType: 'image/jpeg',
        sizeBytes: approxBytes,
        base64,
      });
    }

    return docs;
  } finally {
    video.pause();
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(objectUrl);
  }
}

export async function processUploadedFile(
  file: File,
  role: DocumentRole,
  remainingSlots = 5
): Promise<UploadedDoc[]> {
  const mime = (file.type || '').toLowerCase();
  const ext = getExtension(file.name);

  if (mime === 'application/pdf' || ext === 'pdf') {
    if (file.size > MAX_PDF_BYTES) {
      throw new Error(
        `PDF「${file.name}」大小為 ${(file.size / 1024 / 1024).toFixed(1)} MB，超過 6 MB 上限。建議只擷取「保障明細頁＋給付條款頁」再上傳，或先補充文字說明。`
      );
    }
    const dataUrl = await readAsDataUrl(file);
    const base64 = dataUrl.split(',')[1] || '';
    return [
      {
        id: crypto.randomUUID(),
        name: file.name,
        role,
        mimeType: 'application/pdf',
        sizeBytes: file.size,
        base64,
      },
    ];
  }

  const isHeic =
    mime === 'image/heic' || mime === 'image/heif' || ext === 'heic' || ext === 'heif';
  const isImage =
    ['image/jpeg', 'image/png', 'image/webp'].includes(mime) ||
    isHeic ||
    IMAGE_EXTENSIONS.has(ext);

  if (isImage) {
    const compressed = await compressImage(file, isHeic);
    return [
      {
        id: crypto.randomUUID(),
        name: file.name,
        role,
        mimeType: compressed.mimeType,
        sizeBytes: compressed.sizeBytes,
        base64: compressed.base64,
      },
    ];
  }

  const isVideo =
    mime.startsWith('video/') ||
    ['video/mp4', 'video/quicktime', 'video/webm', 'video/x-m4v'].includes(mime) ||
    VIDEO_EXTENSIONS.has(ext);

  if (isVideo) {
    return extractVideoKeyframes(file, role, Math.min(5, remainingSlots));
  }

  throw new Error(
    `不支援「${file.name}」的格式。目前支援 PDF、JPG、PNG、WEBP、HEIC 截圖，以及 MP4 / MOV / WEBM 螢幕錄影。`
  );
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
