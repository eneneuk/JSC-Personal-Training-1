import React, { useState, useEffect } from 'react';
import { ExternalLink, Plus, Trash2, RotateCcw, Check, Share2 } from 'lucide-react';
import {
  loadSocialMediaLinks,
  saveSocialMediaLinks,
  resetSocialMediaLinksToDefault,
  SOCIAL_PLATFORM_PRESETS,
  type SocialMediaChannelLink,
  type SocialPlatformType,
} from '../utils/socialMediaLinks';
import { BusinessSocialLinksBar } from './ClientGoalsQuestionnaireModal';

export const AdminFooterSocialLinksManager: React.FC<{
  onStatusNotice?: (message: string) => void;
}> = ({ onStatusNotice }) => {
  const [links, setLinks] = useState<SocialMediaChannelLink[]>(() => loadSocialMediaLinks());
  const [newPlatform, setNewPlatform] = useState<SocialPlatformType>('instagram');
  const [newLabel, setNewLabel] = useState<string>('Instagram');
  const [newHandle, setNewHandle] = useState<string>('@jscptperformance');
  const [newUrl, setNewUrl] = useState<string>('https://www.instagram.com/jscptperformance');
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);

  useEffect(() => {
    const sync = () => setLinks(loadSocialMediaLinks());
    window.addEventListener('jsc-social-links-updated', sync);
    return () => window.removeEventListener('jsc-social-links-updated', sync);
  }, []);

  const handlePlatformSelectChange = (platform: SocialPlatformType) => {
    setNewPlatform(platform);
    const preset = SOCIAL_PLATFORM_PRESETS[platform];
    if (preset) {
      setNewLabel(preset.defaultLabel);
      setNewHandle(preset.placeholderHandle);
      setNewUrl(preset.placeholderUrl);
    }
  };

  const handleUpdateField = (
    id: string,
    field: keyof SocialMediaChannelLink,
    value: string | boolean
  ) => {
    setLinks((prev) => {
      const updated = prev.map((item) =>
        item.id === id ? { ...item, [field]: value } : item
      );
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(
            'jsc_footer_social_media_links_v1',
            JSON.stringify(updated)
          );
          window.dispatchEvent(
            new CustomEvent('jsc-social-links-updated', { detail: updated })
          );
        } catch {
          // Ignore storage errors
        }
      }
      return updated;
    });
  };

  const handleSaveAllLinks = () => {
    const saved = saveSocialMediaLinks(links);
    setLinks(saved);
    const msg = `Saved ${saved.length} Social Media channel link(s) — immediately live in the "Connect With JSC PT & Performance on Instagram, Facebook & Socials" section at the bottom of the homepage!`;
    setSaveFeedback(msg);
    onStatusNotice?.(msg);
  };

  const handleRemoveLink = (id: string, label: string) => {
    const filtered = links.filter((item) => item.id !== id);
    const saved = saveSocialMediaLinks(filtered);
    setLinks(saved);
    const msg = `Removed "${label}" from the homepage social media channels.`;
    setSaveFeedback(msg);
    onStatusNotice?.(msg);
  };

  const handleAddLink = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLabel.trim() || !newUrl.trim()) return;
    const newEntry: SocialMediaChannelLink = {
      id: `social-${newPlatform}-${Date.now()}`,
      platform: newPlatform,
      label: newLabel.trim(),
      handle: newHandle.trim(),
      url: newUrl.trim(),
      enabled: true,
    };
    const next = [...links, newEntry];
    const saved = saveSocialMediaLinks(next);
    setLinks(saved);
    const msg = `Added "${newEntry.label}" (${newEntry.url}) to the "Connect With JSC PT & Performance on Instagram, Facebook & Socials" homepage section!`;
    setSaveFeedback(msg);
    onStatusNotice?.(msg);
  };

  const handleResetDefaults = () => {
    const reset = resetSocialMediaLinksToDefault();
    setLinks(reset);
    const msg =
      'Reset homepage social media links to default JSC PT & Performance channels.';
    setSaveFeedback(msg);
    onStatusNotice?.(msg);
  };

  return (
    <div
      id="admin-homepage-social-links-manager"
      className="border-2 border-slate-900 rounded-xl p-6 bg-white shadow-xs space-y-5"
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider font-bold text-rose-700 mb-1">
            <Share2 className="w-3.5 h-3.5" />
            <span>
              Branding · Homepage Social Media Directory Manager
            </span>
          </div>
          <h3 className="font-display text-[21px] sm:text-[27px] font-bold text-slate-900 uppercase leading-tight">
            Manage &ldquo;Connect With JSC PT &amp; Performance on Instagram, Facebook &amp; Socials&rdquo; Links
          </h3>
          <p className="text-xs text-slate-600 mt-0.5">
            Control the social media cards displayed in the{' '}
            <strong className="text-slate-900">
              Connect With JSC PT &amp; Performance on Instagram, Facebook &amp; Socials
            </strong>{' '}
            section at the bottom of the homepage. Edit profile URLs, handles, channel labels, toggle visibility, add new channels, or remove channels.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleResetDefaults}
            className="px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Defaults</span>
          </button>
          <button
            type="button"
            onClick={handleSaveAllLinks}
            className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-2xs"
          >
            <Check className="w-3.5 h-3.5 text-emerald-400" />
            <span>Save Social Media Links</span>
          </button>
        </div>
      </div>

      {saveFeedback && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-bold text-emerald-900 flex items-center justify-between gap-2">
          <span>{saveFeedback}</span>
          <button
            type="button"
            onClick={() => setSaveFeedback(null)}
            className="text-emerald-700 underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Existing Configured Social Media Channels (Edit Platform, Name, Handle, URL, Visibility, or Remove) */}
      <div className="space-y-3">
        <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
          Homepage Social Media Channels ({links.filter((l) => l.enabled !== false).length} Active / {links.length} Total)
        </div>
        {links.length === 0 ? (
          <div className="p-4 rounded-xl bg-slate-50 border border-dashed border-slate-300 text-xs text-slate-500 text-center">
            No social media channels currently linked. Click &ldquo;Reset Defaults&rdquo; or use the form below to add channels to the homepage section.
          </div>
        ) : (
          <div className="space-y-2.5">
            {links.map((item) => (
              <div
                key={item.id}
                className={`p-3.5 rounded-xl border grid grid-cols-1 md:grid-cols-12 gap-3 items-center transition-colors ${
                  item.enabled !== false
                    ? 'bg-slate-50 border-slate-200'
                    : 'bg-slate-100/70 border-slate-200 opacity-70'
                }`}
              >
                <div className="md:col-span-2">
                  <label className="block text-[10px] font-mono uppercase text-slate-500 font-bold mb-1">
                    Platform Icon
                  </label>
                  <select
                    value={item.platform}
                    onChange={(e) =>
                      handleUpdateField(
                        item.id,
                        'platform',
                        e.target.value as SocialPlatformType
                      )
                    }
                    className="w-full px-2.5 py-1.5 text-xs font-bold bg-white border border-slate-300 rounded-lg text-slate-900"
                  >
                    <option value="instagram">Instagram</option>
                    <option value="facebook">Facebook</option>
                    <option value="tiktok">TikTok</option>
                    <option value="youtube">YouTube</option>
                    <option value="strava">Strava Club</option>
                    <option value="x_twitter">X (Twitter)</option>
                    <option value="linkedin">LinkedIn</option>
                    <option value="threads">Threads</option>
                    <option value="whatsapp">WhatsApp</option>
                    <option value="website">Custom / Other</option>
                  </select>
                </div>
                <div className="md:col-span-2">
                  <label className="block text-[10px] font-mono uppercase text-slate-500 font-bold mb-1">
                    Channel Name
                  </label>
                  <input
                    type="text"
                    value={item.label}
                    onChange={(e) => handleUpdateField(item.id, 'label', e.target.value)}
                    placeholder="e.g. Instagram"
                    className="w-full px-3 py-1.5 text-xs font-bold bg-white border border-slate-300 rounded-lg text-slate-900"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-[10px] font-mono uppercase text-slate-500 font-bold mb-1">
                    Profile Handle / Tag
                  </label>
                  <input
                    type="text"
                    value={item.handle}
                    onChange={(e) => handleUpdateField(item.id, 'handle', e.target.value)}
                    placeholder="e.g. @jscptperformance"
                    className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-800"
                  />
                </div>
                <div className="md:col-span-4">
                  <label className="block text-[10px] font-mono uppercase text-slate-500 font-bold mb-1">
                    Profile URL (Linked on Homepage)
                  </label>
                  <input
                    type="text"
                    value={item.url}
                    onChange={(e) => handleUpdateField(item.id, 'url', e.target.value)}
                    placeholder="https://www.instagram.com/..."
                    className="w-full px-3 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg text-slate-900"
                  />
                </div>
                <div className="md:col-span-2 flex items-center justify-end gap-1.5 pt-3 md:pt-4">
                  <button
                    type="button"
                    onClick={() =>
                      handleUpdateField(item.id, 'enabled', item.enabled === false)
                    }
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer transition-colors ${
                      item.enabled !== false
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100'
                        : 'bg-slate-200 text-slate-600 border-slate-300 hover:bg-slate-300'
                    }`}
                    title="Toggle whether this social channel is displayed in the homepage section"
                  >
                    {item.enabled !== false ? 'Visible' : 'Hidden'}
                  </button>
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Test link in new tab"
                    className="p-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  <button
                    type="button"
                    onClick={() => handleRemoveLink(item.id, item.label)}
                    title={`Remove ${item.label}`}
                    className="p-2 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add Another Social Media Channel to Homepage Section */}
      <form
        onSubmit={handleAddLink}
        className="p-4 rounded-xl bg-indigo-50/60 border border-indigo-200 space-y-3"
      >
        <div className="text-xs font-bold text-indigo-950 flex items-center gap-1.5">
          <Plus className="w-4 h-4 text-indigo-600" />
          <span>
            Add Another Social Media Channel to &ldquo;Connect With JSC PT &amp; Performance on Instagram, Facebook &amp; Socials&rdquo;
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
          <div className="lg:col-span-2">
            <label className="block text-[10px] font-mono uppercase text-slate-600 font-bold mb-1">
              Platform Icon
            </label>
            <select
              value={newPlatform}
              onChange={(e) => handlePlatformSelectChange(e.target.value as SocialPlatformType)}
              className="w-full px-2.5 py-2 text-xs font-bold bg-white border border-slate-300 rounded-lg"
            >
              <option value="instagram">Instagram</option>
              <option value="facebook">Facebook</option>
              <option value="tiktok">TikTok</option>
              <option value="youtube">YouTube</option>
              <option value="strava">Strava Club</option>
              <option value="x_twitter">X (Twitter)</option>
              <option value="linkedin">LinkedIn</option>
              <option value="threads">Threads</option>
              <option value="whatsapp">WhatsApp</option>
              <option value="website">Custom / Other</option>
            </select>
          </div>
          <div className="lg:col-span-2">
            <label className="block text-[10px] font-mono uppercase text-slate-600 font-bold mb-1">
              Channel Label
            </label>
            <input
              type="text"
              required
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              placeholder="e.g. LinkedIn"
              className="w-full px-3 py-2 text-xs font-bold bg-white border border-slate-300 rounded-lg"
            />
          </div>
          <div className="lg:col-span-2">
            <label className="block text-[10px] font-mono uppercase text-slate-600 font-bold mb-1">
              Handle (Optional)
            </label>
            <input
              type="text"
              value={newHandle}
              onChange={(e) => setNewHandle(e.target.value)}
              placeholder="@jscptperformance"
              className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
            />
          </div>
          <div className="lg:col-span-4">
            <label className="block text-[10px] font-mono uppercase text-slate-600 font-bold mb-1">
              Full Profile URL
            </label>
            <input
              type="text"
              required
              value={newUrl}
              onChange={(e) => setNewUrl(e.target.value)}
              placeholder="https://..."
              className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
            />
          </div>
          <div className="lg:col-span-2">
            <button
              type="submit"
              className="w-full px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Channel</span>
            </button>
          </div>
        </div>
      </form>

      {/* Live Preview of Homepage Social Links Section */}
      <div className="pt-4 border-t border-slate-200 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-wider text-rose-700 font-semibold">
              Live Homepage Section Preview · Official Business Channels
            </p>
            <h4 className="font-display text-base sm:text-lg font-bold text-slate-900 uppercase">
              Connect With JSC PT &amp; Performance on Instagram, Facebook &amp; Socials
            </h4>
          </div>
          <span className="text-[11px] font-mono text-slate-500">
            Updates in real time at the bottom of the homepage
          </span>
        </div>
        <BusinessSocialLinksBar variant="cards" />
      </div>
    </div>
  );
};
