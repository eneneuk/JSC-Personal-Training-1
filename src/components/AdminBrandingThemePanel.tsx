import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Image as ImageIcon,
  Palette,
  RotateCcw,
  Sparkles,
  Type,
  Upload,
} from 'lucide-react';
import {
  BODY_FONT_OPTIONS,
  BRAND_THEME_PRESETS,
  BRANDING_THEME_UPDATED_EVENT,
  BrandBodyFontId,
  BrandDisplayFontId,
  BrandingThemeConfig,
  BrandMonoFontId,
  BrandSurfaceToneId,
  DEFAULT_BRANDING_THEME_CONFIG,
  DEFAULT_DARK_LOGO_URL,
  DEFAULT_LIGHT_LOGO_URL,
  DISPLAY_FONT_OPTIONS,
  isBrandingThemeDefault,
  loadBrandingThemeConfig,
  MONO_FONT_OPTIONS,
  processLogoUploadFile,
  resetBrandingThemeConfigToDefault,
  saveBrandingThemeConfig,
  SURFACE_TONE_SCALES,
} from '../utils/brandingThemeConfig';

interface AdminBrandingThemePanelProps {
  onStatusNotice?: (message: string) => void;
}

export const AdminBrandingThemePanel: React.FC<AdminBrandingThemePanelProps> = ({
  onStatusNotice,
}) => {
  const [savedConfig, setSavedConfig] = useState<BrandingThemeConfig>(() =>
    loadBrandingThemeConfig()
  );
  const [draft, setDraft] = useState<BrandingThemeConfig>(() => loadBrandingThemeConfig());
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [uploadingTarget, setUploadingTarget] = useState<'light' | 'dark' | null>(null);

  const lightLogoInputRef = useRef<HTMLInputElement | null>(null);
  const darkLogoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const sync = () => {
      const latest = loadBrandingThemeConfig();
      setSavedConfig(latest);
      setDraft(latest);
    };
    window.addEventListener(BRANDING_THEME_UPDATED_EVENT, sync);
    return () => window.removeEventListener(BRANDING_THEME_UPDATED_EVENT, sync);
  }, []);

  const hasUnsavedChanges = JSON.stringify(draft) !== JSON.stringify(savedConfig);
  const isDefault = isBrandingThemeDefault(draft) && isBrandingThemeDefault(savedConfig);

  const handleLogoFileSelected = async (
    target: 'light' | 'dark',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingTarget(target);
    try {
      const dataUrl = await processLogoUploadFile(file);
      setDraft((prev) =>
        target === 'light'
          ? { ...prev, customLightLogoDataUrl: dataUrl }
          : { ...prev, customDarkLogoDataUrl: dataUrl }
      );
      setFeedback({
        type: 'success',
        text: `Loaded new ${target === 'light' ? 'Primary (Light Mode)' : 'Dark Mode'} logo preview ("${file.name}"). Click "Save & Apply Branding" to set it live across the app.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to process uploaded image.',
      });
    } finally {
      setUploadingTarget(null);
    }
  };

  const handleSelectPreset = (presetId: (typeof BRAND_THEME_PRESETS)[number]['id']) => {
    const preset = BRAND_THEME_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setDraft((prev) => ({
      ...prev,
      themePresetId: preset.id,
      primaryAccentHex: preset.primaryAccentHex,
      secondaryAccentHex: preset.secondaryAccentHex,
      surfaceTone: preset.surfaceTone,
      canvasBackgroundHex: preset.canvasBackgroundHex,
      displayFont: preset.displayFont,
      bodyFont: preset.bodyFont,
      monoFont: preset.monoFont,
    }));
  };

  const handleSaveAndApply = () => {
    const saved = saveBrandingThemeConfig(draft);
    setSavedConfig(saved);
    setDraft(saved);
    const msg =
      'Saved & applied Branding, Logo, Colours, Theme & Fonts globally across the platform!';
    setFeedback({ type: 'success', text: msg });
    onStatusNotice?.(msg);
  };

  const handleRestoreDefaults = () => {
    const reset = resetBrandingThemeConfigToDefault();
    setSavedConfig(reset);
    setDraft(reset);
    const msg =
      'Restored default JSC PT & Performance Black & Gold logo, colours, theme & fonts!';
    setFeedback({ type: 'success', text: msg });
    onStatusNotice?.(msg);
  };

  const previewLightLogo = draft.customLightLogoDataUrl || DEFAULT_LIGHT_LOGO_URL;
  const previewDarkLogo =
    draft.customDarkLogoDataUrl ||
    (draft.useUploadedLightLogoInDarkMode && draft.customLightLogoDataUrl
      ? draft.customLightLogoDataUrl
      : DEFAULT_DARK_LOGO_URL);

  return (
    <div
      id="admin-branding-theme-studio"
      className="border-2 border-slate-900 rounded-2xl p-5 sm:p-6 bg-white shadow-xs space-y-6"
    >
      {/* Header & Save / Restore Controls */}
      <div className="flex flex-col gap-4 pb-4 border-b border-slate-200">
        <div className="w-full">
          <div className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider font-bold text-amber-700 mb-1">
            <Palette className="w-3.5 h-3.5" />
            <span>Brand Identity · Logo Upload, Colours, Themes &amp; Typography</span>
          </div>
          <h3 className="w-full font-display text-[21px] sm:text-[27px] font-bold text-slate-900 uppercase leading-tight">
            Branding Studio — Custom Logo, Theme Colours &amp; Fonts
          </h3>
          <p className="w-full text-xs sm:text-sm text-slate-600 mt-1">
            Upload a new brand logo, choose a curated colour palette or custom hex shades, and
            select display/body typography. Changes go live across headers, cards, buttons, and
            modals when saved — and you can restore the original default Black &amp; Gold branding
            anytime.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-mono text-slate-600">
            {hasUnsavedChanges ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-100 text-amber-900 font-bold border border-amber-300">
                ● Unsaved Branding Draft — Click &ldquo;Save &amp; Apply Branding&rdquo; to publish
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-semibold border border-slate-200">
                Active Status:{' '}
                {isDefault ? 'Default JSC Black & Gold' : 'Custom Branding Published'}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleRestoreDefaults}
              className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-xs font-bold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Restore Default Logo &amp; Theme</span>
            </button>
            <button
              type="button"
              onClick={handleSaveAndApply}
              className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-400 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Check className="w-4 h-4" />
              <span>Save &amp; Apply Branding</span>
            </button>
          </div>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs font-bold flex items-center justify-between gap-2 ${
            feedback.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-900'
              : 'bg-emerald-50 border-emerald-200 text-emerald-900'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* SECTION 1: LOGO UPLOADER */}
      <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="text-[11px] font-mono uppercase tracking-wider text-amber-700 font-bold flex items-center gap-1.5">
              <ImageIcon className="w-3.5 h-3.5" />
              <span>1. Brand Logo Upload (Headers, Footers, Modals &amp; Favicon)</span>
            </div>
            <p className="text-xs text-slate-600 mt-0.5">
              Upload a PNG, JPG, WebP, or SVG logo. Click &ldquo;Save &amp; Apply Branding&rdquo;
              to replace the current logo across the entire site.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={draft.useUploadedLightLogoInDarkMode}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  useUploadedLightLogoInDarkMode: e.target.checked,
                }))
              }
              className="rounded border-slate-300"
            />
            <span>Also use Light logo in Dark Mode if no dark logo uploaded</span>
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Primary Light Mode Logo */}
          <div className="p-4 rounded-xl bg-white border border-slate-200 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-900">
                Primary Logo (Light Mode &amp; Favicon)
              </span>
              {draft.customLightLogoDataUrl && (
                <button
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({ ...prev, customLightLogoDataUrl: null }))
                  }
                  className="text-[11px] font-semibold text-rose-700 hover:underline cursor-pointer"
                >
                  Revert to Default
                </button>
              )}
            </div>
            <div className="h-24 rounded-xl bg-white border border-dashed border-slate-300 flex items-center justify-center p-3 overflow-hidden">
              <img
                src={previewLightLogo}
                alt="Primary Brand Logo Preview"
                className="max-h-full max-w-full object-contain"
              />
            </div>
            <div className="flex items-center gap-2">
              <input
                ref={lightLogoInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                onChange={(e) => handleLogoFileSelected('light', e)}
                className="hidden"
              />
              <button
                type="button"
                disabled={uploadingTarget === 'light'}
                onClick={() => lightLogoInputRef.current?.click()}
                className="w-full px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-amber-400 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>
                  {uploadingTarget === 'light'
                    ? 'Processing Image…'
                    : draft.customLightLogoDataUrl
                      ? 'Upload Different Primary Logo'
                      : 'Upload New Primary Logo'}
                </span>
              </button>
            </div>
          </div>

          {/* Dark Mode Logo Variant */}
          <div className="p-4 rounded-xl bg-white border border-slate-200 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-900">
                Dark Mode Logo (Optional Override)
              </span>
              {draft.customDarkLogoDataUrl && (
                <button
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({ ...prev, customDarkLogoDataUrl: null }))
                  }
                  className="text-[11px] font-semibold text-rose-700 hover:underline cursor-pointer"
                >
                  Revert to Default
                </button>
              )}
            </div>
            <div className="h-24 rounded-xl bg-black border border-dashed border-slate-700 flex items-center justify-center p-3 overflow-hidden">
              <img
                src={previewDarkLogo}
                alt="Dark Mode Brand Logo Preview"
                className="max-h-full max-w-full object-contain"
              />
            </div>
            <div className="flex items-center gap-2">
              <input
                ref={darkLogoInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                onChange={(e) => handleLogoFileSelected('dark', e)}
                className="hidden"
              />
              <button
                type="button"
                disabled={uploadingTarget === 'dark'}
                onClick={() => darkLogoInputRef.current?.click()}
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300 bg-slate-100 hover:bg-slate-200 text-slate-900 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>
                  {uploadingTarget === 'dark'
                    ? 'Processing Image…'
                    : draft.customDarkLogoDataUrl
                      ? 'Upload Different Dark Mode Logo'
                      : 'Upload Dark Mode Logo (Optional)'}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* SECTION 2: CURATED THEME PRESETS */}
      <div className="space-y-3">
        <div className="text-[11px] font-mono uppercase tracking-wider text-amber-700 font-bold flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5" />
          <span>2. Theme Presets (1-Click Colour, Surface &amp; Typography Bundles)</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {BRAND_THEME_PRESETS.map((preset) => {
            const active = draft.themePresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleSelectPreset(preset.id)}
                className={`p-3.5 rounded-xl border-2 text-left transition-all cursor-pointer space-y-2 ${
                  active
                    ? 'border-slate-900 bg-amber-50/60 shadow-xs'
                    : 'border-slate-200 bg-white hover:border-slate-400'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-slate-900">{preset.name}</span>
                  <div className="flex items-center gap-1 shrink-0">
                    <span
                      className="w-4 h-4 rounded-full border border-slate-300"
                      style={{ backgroundColor: preset.primaryAccentHex }}
                    />
                    <span
                      className="w-4 h-4 rounded-full border border-slate-300"
                      style={{ backgroundColor: preset.secondaryAccentHex }}
                    />
                  </div>
                </div>
                <p className="text-[11px] text-slate-600 leading-snug">{preset.tagline}</p>
                <div className="text-[10px] font-mono text-slate-500">
                  Fonts: {preset.displayFont} + {preset.bodyFont}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* SECTION 3: FINE-TUNE COLOURS & SURFACE TONE */}
      <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-4">
        <div className="text-[11px] font-mono uppercase tracking-wider text-amber-700 font-bold">
          3. Custom Colour Palette &amp; Surface Neutrals
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-2">
            <label className="block text-[11px] font-bold uppercase text-slate-700">
              Primary Brand Accent
            </label>
            <div className="flex items-center gap-2.5">
              <input
                type="color"
                value={draft.primaryAccentHex}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    themePresetId: 'custom',
                    primaryAccentHex: e.target.value,
                  }))
                }
                className="w-10 h-9 rounded-lg border border-slate-300 cursor-pointer p-0.5 bg-white"
              />
              <input
                type="text"
                value={draft.primaryAccentHex}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    themePresetId: 'custom',
                    primaryAccentHex: e.target.value,
                  }))
                }
                className="flex-1 px-2.5 py-1.5 text-xs font-mono uppercase rounded-lg border border-slate-300 bg-white"
              />
            </div>
            <p className="text-[10px] text-slate-500">Highlights, badges &amp; focus accents</p>
          </div>

          <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-2">
            <label className="block text-[11px] font-bold uppercase text-slate-700">
              Secondary Highlight
            </label>
            <div className="flex items-center gap-2.5">
              <input
                type="color"
                value={draft.secondaryAccentHex}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    themePresetId: 'custom',
                    secondaryAccentHex: e.target.value,
                  }))
                }
                className="w-10 h-9 rounded-lg border border-slate-300 cursor-pointer p-0.5 bg-white"
              />
              <input
                type="text"
                value={draft.secondaryAccentHex}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    themePresetId: 'custom',
                    secondaryAccentHex: e.target.value,
                  }))
                }
                className="flex-1 px-2.5 py-1.5 text-xs font-mono uppercase rounded-lg border border-slate-300 bg-white"
              />
            </div>
            <p className="text-[10px] text-slate-500">Status indicators &amp; secondary badges</p>
          </div>

          <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-2">
            <label className="block text-[11px] font-bold uppercase text-slate-700">
              Light Canvas Background
            </label>
            <div className="flex items-center gap-2.5">
              <input
                type="color"
                value={draft.canvasBackgroundHex}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    themePresetId: 'custom',
                    canvasBackgroundHex: e.target.value,
                  }))
                }
                className="w-10 h-9 rounded-lg border border-slate-300 cursor-pointer p-0.5 bg-white"
              />
              <input
                type="text"
                value={draft.canvasBackgroundHex}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    themePresetId: 'custom',
                    canvasBackgroundHex: e.target.value,
                  }))
                }
                className="flex-1 px-2.5 py-1.5 text-xs font-mono uppercase rounded-lg border border-slate-300 bg-white"
              />
            </div>
            <p className="text-[10px] text-slate-500">Outer page background in Light Mode</p>
          </div>

          <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-2">
            <label className="block text-[11px] font-bold uppercase text-slate-700">
              Neutral Surface Tone
            </label>
            <select
              value={draft.surfaceTone}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  themePresetId: 'custom',
                  surfaceTone: e.target.value as BrandSurfaceToneId,
                }))
              }
              className="w-full px-2.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-900"
            >
              {(Object.keys(SURFACE_TONE_SCALES) as BrandSurfaceToneId[]).map((key) => (
                <option key={key} value={key}>
                  {SURFACE_TONE_SCALES[key].label}
                </option>
              ))}
            </select>
            <p className="text-[10px] text-slate-500">
              {SURFACE_TONE_SCALES[draft.surfaceTone]?.description}
            </p>
          </div>
        </div>
      </div>

      {/* SECTION 4: TYPOGRAPHY (DISPLAY, BODY & MONOSPACE FONTS) + LIVE PREVIEW */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-7 p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-4">
          <div className="text-[11px] font-mono uppercase tracking-wider text-amber-700 font-bold flex items-center gap-1.5">
            <Type className="w-3.5 h-3.5" />
            <span>4. Brand Typography &amp; Fonts</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-700 mb-1">
                Display / Headings Font
              </label>
              <select
                value={draft.displayFont}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    themePresetId: 'custom',
                    displayFont: e.target.value as BrandDisplayFontId,
                  }))
                }
                className="w-full px-2.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-900"
              >
                {DISPLAY_FONT_OPTIONS.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}
                  </option>
                ))}
              </select>
              <p className="text-[10px] text-slate-500 mt-1">
                {DISPLAY_FONT_OPTIONS.find((f) => f.id === draft.displayFont)?.styleNote}
              </p>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-700 mb-1">
                Body &amp; UI Font
              </label>
              <select
                value={draft.bodyFont}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    themePresetId: 'custom',
                    bodyFont: e.target.value as BrandBodyFontId,
                  }))
                }
                className="w-full px-2.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-900"
              >
                {BODY_FONT_OPTIONS.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}
                  </option>
                ))}
              </select>
              <p className="text-[10px] text-slate-500 mt-1">
                {BODY_FONT_OPTIONS.find((f) => f.id === draft.bodyFont)?.styleNote}
              </p>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-700 mb-1">
                Metrics &amp; Numbers Font
              </label>
              <select
                value={draft.monoFont}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    themePresetId: 'custom',
                    monoFont: e.target.value as BrandMonoFontId,
                  }))
                }
                className="w-full px-2.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-900"
              >
                {MONO_FONT_OPTIONS.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}
                  </option>
                ))}
              </select>
              <p className="text-[10px] text-slate-500 mt-1">
                {MONO_FONT_OPTIONS.find((f) => f.id === draft.monoFont)?.styleNote}
              </p>
            </div>
          </div>
        </div>

        {/* Live Draft Card Preview */}
        <div
          className="lg:col-span-5 p-4 sm:p-5 rounded-2xl border-2 flex flex-col justify-between gap-3"
          style={{
            backgroundColor: draft.canvasBackgroundHex || '#ffffff',
            borderColor: draft.primaryAccentHex,
          }}
        >
          <div className="flex items-center justify-between gap-3">
            <img
              src={previewLightLogo}
              alt="Draft Logo Preview"
              className="h-10 max-w-[140px] object-contain"
            />
            <span
              className="px-2.5 py-1 rounded-md text-[10px] font-bold uppercase text-white"
              style={{
                backgroundColor: draft.secondaryAccentHex,
                fontFamily: `'${draft.monoFont}', monospace`,
              }}
            >
              LIVE THEME PREVIEW
            </span>
          </div>
          <div>
            <h4
              className="text-xl font-bold uppercase leading-tight text-slate-900"
              style={{ fontFamily: `'${draft.displayFont}', sans-serif` }}
            >
              Strength · Nutrition · Results
            </h4>
            <p
              className="text-xs text-slate-600 mt-1"
              style={{ fontFamily: `'${draft.bodyFont}', sans-serif` }}
            >
              Previewing <strong>{draft.displayFont}</strong> headings with{' '}
              <strong>{draft.bodyFont}</strong> body text.
            </p>
          </div>
          <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200">
            <span
              className="text-xs font-bold"
              style={{
                color: draft.primaryAccentHex,
                fontFamily: `'${draft.monoFont}', monospace`,
              }}
            >
              1RM BENCH · 105.0 KG
            </span>
            <button
              type="button"
              onClick={handleSaveAndApply}
              className="px-3 py-1.5 rounded-lg text-[11px] font-bold text-white cursor-pointer"
              style={{ backgroundColor: draft.primaryAccentHex }}
            >
              Apply Preview
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
