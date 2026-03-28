/**
 * Canvas'tan screenshot alma yardımcı fonksiyonları
 */

export interface ScreenshotOptions {
  format?: 'png' | 'jpeg';
  quality?: number; // 0-1 arası, sadece JPEG için
  filename?: string;
}

/**
 * Canvas'tan screenshot alır ve indirir
 */
export const captureScreenshot = (
  canvas: HTMLCanvasElement,
  options: ScreenshotOptions = {}
): void => {
  const {
    format = 'png',
    quality = 0.92,
    filename,
  } = options;

  try {
    // Canvas'tan data URL oluştur
    const dataUrl = canvas.toDataURL(
      `image/${format}`,
      format === 'jpeg' ? quality : undefined
    );

    // Blob oluştur ve indir
    const link = document.createElement('a');
    link.href = dataUrl;
    
    // Dosya adı oluştur
    const defaultFilename = `screenshot_${new Date().toISOString().split('T')[0]}_${Date.now()}.${format}`;
    link.download = filename || defaultFilename;
    
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } catch (error) {
    console.error('Screenshot alma hatası:', error);
    throw new Error('Screenshot alınamadı: ' + (error instanceof Error ? error.message : 'Bilinmeyen hata'));
  }
};

/**
 * Canvas'tan screenshot alır ve Blob olarak döndürür
 */
export const captureScreenshotAsBlob = async (
  canvas: HTMLCanvasElement,
  options: ScreenshotOptions = {}
): Promise<Blob> => {
  const {
    format = 'png',
    quality = 0.92,
  } = options;

  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob(
        (blob) => {
          if (blob) {
            resolve(blob);
          } else {
            reject(new Error('Blob oluşturulamadı'));
          }
        },
        `image/${format}`,
        format === 'jpeg' ? quality : undefined
      );
    } catch (error) {
      reject(error);
    }
  });
};

/**
 * Canvas'tan screenshot alır ve data URL olarak döndürür
 */
export const captureScreenshotAsDataURL = (
  canvas: HTMLCanvasElement,
  options: ScreenshotOptions = {}
): string => {
  const {
    format = 'png',
    quality = 0.92,
  } = options;

  return canvas.toDataURL(
    `image/${format}`,
    format === 'jpeg' ? quality : undefined
  );
};

