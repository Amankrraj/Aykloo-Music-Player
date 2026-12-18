import type { DynamicPalette, ThemeMode } from '../types/music';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return { r: 229, g: 152, b: 102 };
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

function getLuminance(r: number, g: number, b: number): number {
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

export function buildPaletteFromHex(hex: string, themeMode: ThemeMode): DynamicPalette {
  const { r, g, b } = hexToRgb(hex);
  const lum = getLuminance(r, g, b);

  let adjR = r;
  let adjG = g;
  let adjB = b;

  if (themeMode === 'dark' && lum < 0.22) {
    const boost = 1.45;
    adjR = clamp(r * boost + 38, 0, 255);
    adjG = clamp(g * boost + 38, 0, 255);
    adjB = clamp(b * boost + 38, 0, 255);
  } else if (themeMode === 'light' && lum > 0.55) {
    const scale = 0.65;
    adjR = clamp(r * scale, 0, 255);
    adjG = clamp(g * scale, 0, 255);
    adjB = clamp(b * scale, 0, 255);
  }

  const finalLum = getLuminance(adjR, adjG, adjB);
  const contrastText = finalLum > 0.42 ? '#09090B' : '#FFFFFF';
  const finalHex = rgbToHex(adjR, adjG, adjB);
  const rgbStr = `${Math.round(adjR)}, ${Math.round(adjG)}, ${Math.round(adjB)}`;

  return {
    accentHex: finalHex,
    accentRgb: rgbStr,
    contrastText,
    glowPrimary: `rgba(${rgbStr}, ${themeMode === 'dark' ? '0.26' : '0.16'})`,
    glowSecondary: `rgba(${Math.round(adjB * 0.7 + 40)}, ${Math.round(adjR * 0.6 + 50)}, ${Math.round(adjG * 0.7 + 60)}, ${themeMode === 'dark' ? '0.16' : '0.1'})`,
  };
}

export async function extractPaletteFromImage(
  imageUrl: string,
  themeMode: ThemeMode
): Promise<DynamicPalette> {
  return new Promise((resolve) => {
    const fallback = buildPaletteFromHex('#E59866', themeMode);
    if (!imageUrl) {
      resolve(fallback);
      return;
    }

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';

    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        const size = 32;
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          resolve(fallback);
          return;
        }
        ctx.drawImage(img, 0, 0, size, size);
        const { data } = ctx.getImageData(0, 0, size, size);

        let bestR = 229;
        let bestG = 152;
        let bestB = 102;
        let bestScore = -1;

        let sumR = 0;
        let sumG = 0;
        let sumB = 0;
        let count = 0;

        for (let i = 0; i < data.length; i += 4) {
          const a = data[i + 3];
          if (a < 180) continue;
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];

          const maxC = Math.max(r, g, b);
          const minC = Math.min(r, g, b);
          const sat = maxC === 0 ? 0 : (maxC - minC) / maxC;
          const brightness = (r + g + b) / (3 * 255);

          sumR += r;
          sumG += g;
          sumB += b;
          count++;

          if (brightness > 0.14 && brightness < 0.88) {
            const score = sat * 1.8 + (1 - Math.abs(brightness - 0.55));
            if (score > bestScore) {
              bestScore = score;
              bestR = r;
              bestG = g;
              bestB = b;
            }
          }
        }

        if (bestScore < 0.25 && count > 0) {
          bestR = sumR / count;
          bestG = sumG / count;
          bestB = sumB / count;
        }

        resolve(buildPaletteFromHex(rgbToHex(bestR, bestG, bestB), themeMode));
      } catch {
        resolve(fallback);
      }
    };

    img.onerror = () => resolve(fallback);
    img.src = imageUrl;
  });
}
