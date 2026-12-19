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

function rgbToHue(r: number, g: number, b: number): number {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const delta = max - min;
  if (delta < 0.001) return 0;
  let h = 0;
  if (max === rn) h = ((gn - bn) / delta) % 6;
  else if (max === gn) h = (bn - rn) / delta + 2;
  else h = (rn - gn) / delta + 4;
  return (h * 60 + 360) % 360;
}

function hueDistance(h1: number, h2: number): number {
  const diff = Math.abs(h1 - h2);
  return Math.min(diff, 360 - diff);
}

function hslToRgb(h: number, s: number, l: number): { r: number; g: number; b: number } {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (h < 60) {
    r = c;
    g = x;
  } else if (h < 120) {
    r = x;
    g = c;
  } else if (h < 180) {
    g = c;
    b = x;
  } else if (h < 240) {
    g = x;
    b = c;
  } else if (h < 300) {
    r = x;
    b = c;
  } else {
    r = c;
    b = x;
  }
  return {
    r: clamp(Math.round((r + m) * 255), 0, 255),
    g: clamp(Math.round((g + m) * 255), 0, 255),
    b: clamp(Math.round((b + m) * 255), 0, 255),
  };
}

function getLuminance(r: number, g: number, b: number): number {
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

function formatRgb(r: number, g: number, b: number): string {
  return `${Math.round(clamp(r, 0, 255))}, ${Math.round(clamp(g, 0, 255))}, ${Math.round(clamp(b, 0, 255))}`;
}

function deriveHarmoniousSecondary(r: number, g: number, b: number): { r: number; g: number; b: number } {
  const hue = rgbToHue(r, g, b);
  return hslToRgb((hue + 48) % 360, 0.72, 0.62);
}

function liftForAuraCore(r: number, g: number, b: number): { r: number; g: number; b: number } {
  return {
    r: clamp(r * 0.68 + 255 * 0.32, 0, 255),
    g: clamp(g * 0.68 + 255 * 0.32, 0, 255),
    b: clamp(b * 0.68 + 255 * 0.32, 0, 255),
  };
}

export function buildPaletteFromHex(
  hex: string,
  themeMode: ThemeMode,
  secondaryOverride?: { r: number; g: number; b: number }
): DynamicPalette {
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

  let sec = secondaryOverride ?? deriveHarmoniousSecondary(adjR, adjG, adjB);
  const secLum = getLuminance(sec.r, sec.g, sec.b);
  if (themeMode === 'dark' && secLum < 0.2) {
    sec = {
      r: clamp(sec.r * 1.45 + 36, 0, 255),
      g: clamp(sec.g * 1.45 + 36, 0, 255),
      b: clamp(sec.b * 1.45 + 36, 0, 255),
    };
  }

  const core = liftForAuraCore(adjR, adjG, adjB);
  const finalLum = getLuminance(adjR, adjG, adjB);
  const contrastText = finalLum > 0.42 ? '#09090B' : '#FFFFFF';
  const finalHex = rgbToHex(adjR, adjG, adjB);
  const rgbStr = formatRgb(adjR, adjG, adjB);
  const secondaryRgbStr = formatRgb(sec.r, sec.g, sec.b);
  const auraCoreRgbStr = formatRgb(core.r, core.g, core.b);

  return {
    accentHex: finalHex,
    accentRgb: rgbStr,
    secondaryRgb: secondaryRgbStr,
    auraCoreRgb: auraCoreRgbStr,
    contrastText,
    glowPrimary: `rgba(${rgbStr}, ${themeMode === 'dark' ? '0.28' : '0.16'})`,
    glowSecondary: `rgba(${secondaryRgbStr}, ${themeMode === 'dark' ? '0.2' : '0.12'})`,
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
        const size = 40;
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          resolve(fallback);
          return;
        }
        ctx.drawImage(img, 0, 0, size, size);
        const { data } = ctx.getImageData(0, 0, size, size);

        // 12 hue buckets (30° each) to extract real primary + distinct secondary colors
        const buckets = Array.from({ length: 12 }, () => ({
          weight: 0,
          rSum: 0,
          gSum: 0,
          bSum: 0,
          count: 0,
        }));

        let sumR = 0;
        let sumG = 0;
        let sumB = 0;
        let totalCount = 0;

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
          totalCount++;

          if (brightness > 0.11 && brightness < 0.9 && sat > 0.12) {
            const hue = rgbToHue(r, g, b);
            const idx = Math.floor(hue / 30) % 12;
            const lumWeight = 1 - Math.abs(brightness - 0.52);
            const weight = sat * sat * 2.4 + lumWeight * 0.65;
            buckets[idx].weight += weight;
            buckets[idx].rSum += r * weight;
            buckets[idx].gSum += g * weight;
            buckets[idx].bSum += b * weight;
            buckets[idx].count++;
          }
        }

        const ranked = buckets
          .map((bucket, idx) => ({
            idx,
            weight: bucket.weight,
            count: bucket.count,
            r: bucket.weight > 0 ? bucket.rSum / bucket.weight : 0,
            g: bucket.weight > 0 ? bucket.gSum / bucket.weight : 0,
            b: bucket.weight > 0 ? bucket.bSum / bucket.weight : 0,
          }))
          .filter((b) => b.count > 0)
          .sort((a, b) => b.weight - a.weight);

        let primaryR = 229;
        let primaryG = 152;
        let primaryB = 102;
        let secondaryOverride: { r: number; g: number; b: number } | undefined;

        if (ranked.length > 0) {
          primaryR = ranked[0].r;
          primaryG = ranked[0].g;
          primaryB = ranked[0].b;
          const primaryHue = rgbToHue(primaryR, primaryG, primaryB);

          // Find a distinctly separated secondary hue from the artwork itself
          const distinct = ranked.find(
            (b, i) =>
              i > 0 &&
              b.weight >= ranked[0].weight * 0.16 &&
              hueDistance(primaryHue, rgbToHue(b.r, b.g, b.b)) >= 36
          );
          if (distinct) {
            secondaryOverride = { r: distinct.r, g: distinct.g, b: distinct.b };
          }
        } else if (totalCount > 0) {
          primaryR = sumR / totalCount;
          primaryG = sumG / totalCount;
          primaryB = sumB / totalCount;
        }

        resolve(buildPaletteFromHex(rgbToHex(primaryR, primaryG, primaryB), themeMode, secondaryOverride));
      } catch {
        resolve(fallback);
      }
    };

    img.onerror = () => resolve(fallback);
    img.src = imageUrl;
  });
}
