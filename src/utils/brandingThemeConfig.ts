export const DEFAULT_LIGHT_LOGO_URL =
  '/assets/aistudio/JSC_Personal_Training_White_9852d599.png';
export const DEFAULT_DARK_LOGO_URL =
  '/assets/aistudio/JSC_Personal_Training_Black_1e5fa38c.png';

export const BRANDING_THEME_STORAGE_KEY = 'jsc_branding_theme_config_v1';
export const BRANDING_THEME_UPDATED_EVENT = 'jsc-branding-theme-updated';

export type BrandThemePresetId =
  | 'gold_obsidian'
  | 'crimson_steel'
  | 'emerald_tactical'
  | 'royal_cobalt'
  | 'sunset_copper'
  | 'editorial_noir'
  | 'custom';

export type BrandSurfaceToneId =
  | 'warm_ivory'
  | 'cool_slate'
  | 'pure_neutral'
  | 'soft_stone';

export type BrandDisplayFontId =
  | 'Oswald'
  | 'Bebas Neue'
  | 'Anton'
  | 'Montserrat'
  | 'Playfair Display'
  | 'Space Grotesk';

export type BrandBodyFontId =
  | 'Plus Jakarta Sans'
  | 'Inter'
  | 'DM Sans'
  | 'Roboto'
  | 'Lato'
  | 'Work Sans';

export type BrandMonoFontId =
  | 'JetBrains Mono'
  | 'Space Mono'
  | 'Fira Code'
  | 'IBM Plex Mono';

export interface BrandingThemeConfig {
  customLightLogoDataUrl: string | null;
  customDarkLogoDataUrl: string | null;
  useUploadedLightLogoInDarkMode: boolean;
  themePresetId: BrandThemePresetId;
  primaryAccentHex: string;
  secondaryAccentHex: string;
  surfaceTone: BrandSurfaceToneId;
  canvasBackgroundHex: string;
  displayFont: BrandDisplayFontId;
  bodyFont: BrandBodyFontId;
  monoFont: BrandMonoFontId;
  updatedAtIso?: string;
}

export const DEFAULT_BRANDING_THEME_CONFIG: BrandingThemeConfig = {
  customLightLogoDataUrl: null,
  customDarkLogoDataUrl: null,
  useUploadedLightLogoInDarkMode: true,
  themePresetId: 'gold_obsidian',
  primaryAccentHex: '#d4af37',
  secondaryAccentHex: '#b48608',
  surfaceTone: 'warm_ivory',
  canvasBackgroundHex: '#ffffff',
  displayFont: 'Oswald',
  bodyFont: 'Plus Jakarta Sans',
  monoFont: 'JetBrains Mono',
};

export interface BrandThemePresetDefinition {
  id: Exclude<BrandThemePresetId, 'custom'>;
  name: string;
  tagline: string;
  primaryAccentHex: string;
  secondaryAccentHex: string;
  surfaceTone: BrandSurfaceToneId;
  canvasBackgroundHex: string;
  displayFont: BrandDisplayFontId;
  bodyFont: BrandBodyFontId;
  monoFont: BrandMonoFontId;
}

export const BRAND_THEME_PRESETS: BrandThemePresetDefinition[] = [
  {
    id: 'gold_obsidian',
    name: 'JSC Black & Gold (Default)',
    tagline: 'Signature metallic gold, warm ivory surfaces & obsidian charcoal contrast',
    primaryAccentHex: '#d4af37',
    secondaryAccentHex: '#b48608',
    surfaceTone: 'warm_ivory',
    canvasBackgroundHex: '#ffffff',
    displayFont: 'Oswald',
    bodyFont: 'Plus Jakarta Sans',
    monoFont: 'JetBrains Mono',
  },
  {
    id: 'crimson_steel',
    name: 'Crimson Performance & Steel',
    tagline: 'High-energy athletic crimson paired with cool graphite slate tones',
    primaryAccentHex: '#dc2626',
    secondaryAccentHex: '#b91c1c',
    surfaceTone: 'cool_slate',
    canvasBackgroundHex: '#ffffff',
    displayFont: 'Bebas Neue',
    bodyFont: 'Inter',
    monoFont: 'JetBrains Mono',
  },
  {
    id: 'emerald_tactical',
    name: 'Emerald Athletic & Slate',
    tagline: 'Crisp endurance emerald green with modern geometric typography',
    primaryAccentHex: '#059669',
    secondaryAccentHex: '#0f766e',
    surfaceTone: 'cool_slate',
    canvasBackgroundHex: '#f8fafc',
    displayFont: 'Space Grotesk',
    bodyFont: 'DM Sans',
    monoFont: 'Space Mono',
  },
  {
    id: 'royal_cobalt',
    name: 'Royal Electric Blue',
    tagline: 'Precision electric blue highlights on clean monochrome surfaces',
    primaryAccentHex: '#2563eb',
    secondaryAccentHex: '#1d4ed8',
    surfaceTone: 'pure_neutral',
    canvasBackgroundHex: '#ffffff',
    displayFont: 'Montserrat',
    bodyFont: 'Inter',
    monoFont: 'IBM Plex Mono',
  },
  {
    id: 'sunset_copper',
    name: 'Burnished Copper & Espresso',
    tagline: 'Punchy terracotta orange accents with warm stone neutrals',
    primaryAccentHex: '#ea580c',
    secondaryAccentHex: '#c2410c',
    surfaceTone: 'soft_stone',
    canvasBackgroundHex: '#fffcf7',
    displayFont: 'Anton',
    bodyFont: 'Work Sans',
    monoFont: 'Space Mono',
  },
  {
    id: 'editorial_noir',
    name: 'Editorial Monochrome Noir',
    tagline: 'Minimalist studio charcoal & high-contrast editorial serif headings',
    primaryAccentHex: '#27272a',
    secondaryAccentHex: '#52525b',
    surfaceTone: 'pure_neutral',
    canvasBackgroundHex: '#fafafa',
    displayFont: 'Playfair Display',
    bodyFont: 'Lato',
    monoFont: 'Fira Code',
  },
];

export const SURFACE_TONE_SCALES: Record<
  BrandSurfaceToneId,
  {
    label: string;
    description: string;
    shades: Record<'50' | '100' | '200' | '300' | '400' | '500' | '600' | '700' | '800' | '900' | '950', string>;
  }
> = {
  warm_ivory: {
    label: 'Warm Ivory & Obsidian (Default)',
    description: 'Signature warm sand & espresso-black neutrals',
    shades: {
      '50': '#fcfbf8',
      '100': '#f6f3eb',
      '200': '#e6dfd1',
      '300': '#d4c8b2',
      '400': '#9c8f79',
      '500': '#6b6150',
      '600': '#4a4236',
      '700': '#2e2921',
      '800': '#1f1b16',
      '900': '#12100d',
      '950': '#090806',
    },
  },
  cool_slate: {
    label: 'Cool Steel Slate',
    description: 'Crisp blue-grey athletic neutrals',
    shades: {
      '50': '#f8fafc',
      '100': '#f1f5f9',
      '200': '#e2e8f0',
      '300': '#cbd5e1',
      '400': '#94a3b8',
      '500': '#64748b',
      '600': '#475569',
      '700': '#334155',
      '800': '#1e293b',
      '900': '#0f172a',
      '950': '#020617',
    },
  },
  pure_neutral: {
    label: 'Pure Neutral Graphite',
    description: 'Zero-tint studio black, white & zinc greys',
    shades: {
      '50': '#fafafa',
      '100': '#f4f4f5',
      '200': '#e4e4e7',
      '300': '#d4d4d8',
      '400': '#a1a1aa',
      '500': '#71717a',
      '600': '#52525b',
      '700': '#3f3f46',
      '800': '#27272a',
      '900': '#18181b',
      '950': '#09090b',
    },
  },
  soft_stone: {
    label: 'Soft Stone & Charcoal',
    description: 'Balanced mineral grey with subtle warmth',
    shades: {
      '50': '#fafaf9',
      '100': '#f5f5f4',
      '200': '#e7e5e4',
      '300': '#d6d3d1',
      '400': '#a8a29e',
      '500': '#78716c',
      '600': '#57534e',
      '700': '#44403c',
      '800': '#292524',
      '900': '#1c1917',
      '950': '#0c0a09',
    },
  },
};

export const DISPLAY_FONT_OPTIONS: { id: BrandDisplayFontId; label: string; styleNote: string }[] = [
  { id: 'Oswald', label: 'Oswald (Default)', styleNote: 'Condensed athletic impact' },
  { id: 'Bebas Neue', label: 'Bebas Neue', styleNote: 'Tall championship headline' },
  { id: 'Anton', label: 'Anton', styleNote: 'Bold heavy poster display' },
  { id: 'Montserrat', label: 'Montserrat', styleNote: 'Clean geometric luxury' },
  { id: 'Space Grotesk', label: 'Space Grotesk', styleNote: 'Modern tech performance' },
  { id: 'Playfair Display', label: 'Playfair Display', styleNote: 'High-contrast editorial serif' },
];

export const BODY_FONT_OPTIONS: { id: BrandBodyFontId; label: string; styleNote: string }[] = [
  { id: 'Plus Jakarta Sans', label: 'Plus Jakarta Sans (Default)', styleNote: 'Crisp studio readability' },
  { id: 'Inter', label: 'Inter', styleNote: 'Neutral modern UI sans' },
  { id: 'DM Sans', label: 'DM Sans', styleNote: 'Friendly geometric sans' },
  { id: 'Roboto', label: 'Roboto', styleNote: 'Classic clean utility' },
  { id: 'Lato', label: 'Lato', styleNote: 'Warm balanced sans' },
  { id: 'Work Sans', label: 'Work Sans', styleNote: 'Structured editorial sans' },
];

export const MONO_FONT_OPTIONS: { id: BrandMonoFontId; label: string; styleNote: string }[] = [
  { id: 'JetBrains Mono', label: 'JetBrains Mono (Default)', styleNote: 'Sharp tabular metrics' },
  { id: 'Space Mono', label: 'Space Mono', styleNote: 'Editorial monospace' },
  { id: 'Fira Code', label: 'Fira Code', styleNote: 'Precision technical mono' },
  { id: 'IBM Plex Mono', label: 'IBM Plex Mono', styleNote: 'Clean industrial numerals' },
];

function parseHexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const cleaned = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(cleaned)) return null;
  return {
    r: parseInt(cleaned.slice(0, 2), 16),
    g: parseInt(cleaned.slice(2, 4), 16),
    b: parseInt(cleaned.slice(4, 6), 16),
  };
}

function mixRgb(
  a: { r: number; g: number; b: number },
  b: { r: number; g: number; b: number },
  weightB: number
): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  const r = clamp(a.r * (1 - weightB) + b.r * weightB);
  const g = clamp(a.g * (1 - weightB) + b.g * weightB);
  const bl = clamp(a.b * (1 - weightB) + b.b * weightB);
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${bl.toString(16).padStart(2, '0')}`;
}

export function generateShadeScaleFromHex(
  baseHex: string
): Record<'50' | '100' | '200' | '300' | '400' | '500' | '600' | '700' | '800' | '900' | '950', string> {
  const base = parseHexToRgb(baseHex) || { r: 212, g: 175, b: 55 };
  const white = { r: 255, g: 255, b: 255 };
  const black = { r: 10, g: 10, b: 12 };
  return {
    '50': mixRgb(base, white, 0.92),
    '100': mixRgb(base, white, 0.82),
    '200': mixRgb(base, white, 0.65),
    '300': mixRgb(base, white, 0.42),
    '400': mixRgb(base, white, 0.2),
    '500': mixRgb(base, white, 0),
    '600': mixRgb(base, black, 0.16),
    '700': mixRgb(base, black, 0.34),
    '800': mixRgb(base, black, 0.52),
    '900': mixRgb(base, black, 0.7),
    '950': mixRgb(base, black, 0.84),
  };
}

export function loadBrandingThemeConfig(): BrandingThemeConfig {
  if (typeof window === 'undefined') return DEFAULT_BRANDING_THEME_CONFIG;
  try {
    const raw = window.localStorage.getItem(BRANDING_THEME_STORAGE_KEY);
    if (!raw) return DEFAULT_BRANDING_THEME_CONFIG;
    const parsed = JSON.parse(raw) as Partial<BrandingThemeConfig>;
    if (
      typeof parsed.customLightLogoDataUrl === 'string' &&
      parsed.customLightLogoDataUrl.includes('JSC_PT_Performance_Logo_4_2784e8b5')
    ) {
      parsed.customLightLogoDataUrl = null;
    }
    if (
      typeof parsed.customDarkLogoDataUrl === 'string' &&
      parsed.customDarkLogoDataUrl.includes('IMG-20261103-WA0002_5d41b8c2')
    ) {
      parsed.customDarkLogoDataUrl = null;
    }
    return {
      ...DEFAULT_BRANDING_THEME_CONFIG,
      ...parsed,
    };
  } catch {
    return DEFAULT_BRANDING_THEME_CONFIG;
  }
}

export function isBrandingThemeDefault(config: BrandingThemeConfig): boolean {
  return (
    !config.customLightLogoDataUrl &&
    !config.customDarkLogoDataUrl &&
    config.themePresetId === 'gold_obsidian' &&
    config.primaryAccentHex.toLowerCase() ===
      DEFAULT_BRANDING_THEME_CONFIG.primaryAccentHex.toLowerCase() &&
    config.secondaryAccentHex.toLowerCase() ===
      DEFAULT_BRANDING_THEME_CONFIG.secondaryAccentHex.toLowerCase() &&
    config.surfaceTone === DEFAULT_BRANDING_THEME_CONFIG.surfaceTone &&
    config.canvasBackgroundHex.toLowerCase() ===
      DEFAULT_BRANDING_THEME_CONFIG.canvasBackgroundHex.toLowerCase() &&
    config.displayFont === DEFAULT_BRANDING_THEME_CONFIG.displayFont &&
    config.bodyFont === DEFAULT_BRANDING_THEME_CONFIG.bodyFont &&
    config.monoFont === DEFAULT_BRANDING_THEME_CONFIG.monoFont
  );
}

function ensureGoogleFontsLoaded(config: BrandingThemeConfig) {
  if (typeof document === 'undefined') return;
  const defaults = ['Oswald', 'Plus Jakarta Sans', 'JetBrains Mono'];
  const needed = [config.displayFont, config.bodyFont, config.monoFont].filter(
    (f) => !defaults.includes(f)
  );
  if (needed.length === 0) return;

  const families = Array.from(new Set(needed))
    .map((f) => {
      const encoded = encodeURIComponent(f).replace(/%20/g, '+');
      if (f === 'Anton' || f === 'Bebas Neue') return `family=${encoded}`;
      return `family=${encoded}:wght@400;500;600;700;800`;
    })
    .join('&');

  const linkId = 'jsc-custom-branding-fonts-link';
  let linkEl = document.getElementById(linkId) as HTMLLinkElement | null;
  const href = `https://fonts.googleapis.com/css2?${families}&display=swap`;
  if (!linkEl) {
    linkEl = document.createElement('link');
    linkEl.id = linkId;
    linkEl.rel = 'stylesheet';
    document.head.appendChild(linkEl);
  }
  if (linkEl.href !== href) {
    linkEl.href = href;
  }
}

export function applyBrandingThemeToDocument(config: BrandingThemeConfig): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;

  const allVarKeys: string[] = [];
  (['50', '100', '200', '300', '400', '500', '600', '700', '800', '900', '950'] as const).forEach(
    (step) => {
      allVarKeys.push(
        `--color-amber-${step}`,
        `--color-rose-${step}`,
        `--color-emerald-${step}`,
        `--color-slate-${step}`
      );
    }
  );
  allVarKeys.push('--font-display', '--font-sans', '--font-mono');

  const isColorsDefault =
    config.themePresetId === 'gold_obsidian' &&
    config.primaryAccentHex.toLowerCase() ===
      DEFAULT_BRANDING_THEME_CONFIG.primaryAccentHex.toLowerCase() &&
    config.secondaryAccentHex.toLowerCase() ===
      DEFAULT_BRANDING_THEME_CONFIG.secondaryAccentHex.toLowerCase() &&
    config.surfaceTone === DEFAULT_BRANDING_THEME_CONFIG.surfaceTone &&
    config.canvasBackgroundHex.toLowerCase() ===
      DEFAULT_BRANDING_THEME_CONFIG.canvasBackgroundHex.toLowerCase();

  if (isColorsDefault) {
    allVarKeys.forEach((k) => {
      if (!k.startsWith('--font-')) {
        root.style.removeProperty(k);
      }
    });
    root.style.removeProperty('background-color');
    document.body?.style.removeProperty('background-color');
  } else {
    const primaryScale = generateShadeScaleFromHex(config.primaryAccentHex);
    const secondaryScale = generateShadeScaleFromHex(config.secondaryAccentHex);
    const slateScale =
      SURFACE_TONE_SCALES[config.surfaceTone]?.shades ||
      SURFACE_TONE_SCALES.warm_ivory.shades;

    (['50', '100', '200', '300', '400', '500', '600', '700', '800', '900', '950'] as const).forEach(
      (step) => {
        root.style.setProperty(`--color-amber-${step}`, primaryScale[step]);
        root.style.setProperty(`--color-rose-${step}`, primaryScale[step]);
        root.style.setProperty(`--color-emerald-${step}`, secondaryScale[step]);
        root.style.setProperty(`--color-slate-${step}`, slateScale[step]);
      }
    );

    if (!root.classList.contains('dark') && config.canvasBackgroundHex) {
      root.style.backgroundColor = config.canvasBackgroundHex;
      if (document.body) {
        document.body.style.backgroundColor = config.canvasBackgroundHex;
      }
    } else {
      root.style.removeProperty('background-color');
      document.body?.style.removeProperty('background-color');
    }
  }

  ensureGoogleFontsLoaded(config);

  if (config.displayFont !== DEFAULT_BRANDING_THEME_CONFIG.displayFont) {
    root.style.setProperty('--font-display', `'${config.displayFont}', sans-serif`);
  } else {
    root.style.removeProperty('--font-display');
  }

  if (config.bodyFont !== DEFAULT_BRANDING_THEME_CONFIG.bodyFont) {
    root.style.setProperty(
      '--font-sans',
      `'${config.bodyFont}', -apple-system, BlinkMacSystemFont, sans-serif`
    );
  } else {
    root.style.removeProperty('--font-sans');
  }

  if (config.monoFont !== DEFAULT_BRANDING_THEME_CONFIG.monoFont) {
    root.style.setProperty('--font-mono', `'${config.monoFont}', monospace`);
  } else {
    root.style.removeProperty('--font-mono');
  }

  // Sync favicon with custom light logo if provided
  const faviconEl = document.querySelector("link[rel='icon']") as HTMLLinkElement | null;
  if (faviconEl) {
    faviconEl.href = config.customLightLogoDataUrl || DEFAULT_LIGHT_LOGO_URL;
  }
}

export function saveBrandingThemeConfig(config: BrandingThemeConfig): BrandingThemeConfig {
  const next: BrandingThemeConfig = {
    ...config,
    updatedAtIso: new Date().toISOString(),
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(BRANDING_THEME_STORAGE_KEY, JSON.stringify(next));
      applyBrandingThemeToDocument(next);
      window.dispatchEvent(new CustomEvent(BRANDING_THEME_UPDATED_EVENT, { detail: next }));
    } catch {
      // Ignore storage quota errors
    }
  }
  return next;
}

export function resetBrandingThemeConfigToDefault(): BrandingThemeConfig {
  const reset: BrandingThemeConfig = {
    ...DEFAULT_BRANDING_THEME_CONFIG,
    updatedAtIso: new Date().toISOString(),
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(BRANDING_THEME_STORAGE_KEY, JSON.stringify(reset));
      applyBrandingThemeToDocument(reset);
      window.dispatchEvent(new CustomEvent(BRANDING_THEME_UPDATED_EVENT, { detail: reset }));
    } catch {
      // Ignore storage errors
    }
  }
  return reset;
}

export function resolveActiveBrandLogoUrl(
  isDarkMode: boolean,
  config?: BrandingThemeConfig
): string {
  const active = config || loadBrandingThemeConfig();
  if (isDarkMode) {
    if (active.customDarkLogoDataUrl) return active.customDarkLogoDataUrl;
    if (active.useUploadedLightLogoInDarkMode && active.customLightLogoDataUrl) {
      return active.customLightLogoDataUrl;
    }
    return DEFAULT_DARK_LOGO_URL;
  }
  return active.customLightLogoDataUrl || DEFAULT_LIGHT_LOGO_URL;
}

export function processLogoUploadFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith('image/')) {
      reject(new Error('Please select a valid image file (PNG, JPG, WebP, or SVG).'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Unable to read the selected logo file.'));
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) {
        reject(new Error('Empty image data.'));
        return;
      }
      if (file.type === 'image/svg+xml') {
        resolve(result);
        return;
      }
      const img = new window.Image();
      img.onload = () => {
        const maxWidth = 640;
        const maxHeight = 320;
        let { width, height } = img;
        if (width > maxWidth || height > maxHeight) {
          const ratio = Math.min(maxWidth / width, maxHeight / height);
          width = Math.max(1, Math.round(width * ratio));
          height = Math.max(1, Math.round(height * ratio));
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(result);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        try {
          resolve(canvas.toDataURL('image/png'));
        } catch {
          resolve(result);
        }
      };
      img.onerror = () => reject(new Error('Unable to decode the uploaded logo image.'));
      img.src = result;
    };
    reader.readAsDataURL(file);
  });
}
