export type SocialPlatformType =
  | 'instagram'
  | 'facebook'
  | 'tiktok'
  | 'youtube'
  | 'strava'
  | 'x_twitter'
  | 'linkedin'
  | 'threads'
  | 'whatsapp'
  | 'website';

export interface SocialMediaChannelLink {
  id: string;
  platform: SocialPlatformType;
  label: string;
  handle: string;
  url: string;
  enabled: boolean;
}

const SOCIAL_LINKS_STORAGE_KEY = 'jsc_footer_social_media_links_v1';

export const DEFAULT_SOCIAL_MEDIA_LINKS: SocialMediaChannelLink[] = [
  {
    id: 'social-instagram',
    platform: 'instagram',
    label: 'Instagram',
    handle: '@jscptperformance',
    url: 'https://www.instagram.com/jscptperformance',
    enabled: true,
  },
  {
    id: 'social-facebook',
    platform: 'facebook',
    label: 'Facebook',
    handle: 'JSC PT & Performance',
    url: 'https://www.facebook.com/jscptperformance',
    enabled: true,
  },
  {
    id: 'social-tiktok',
    platform: 'tiktok',
    label: 'TikTok',
    handle: '@jscptperformance',
    url: 'https://www.tiktok.com/@jscptperformance',
    enabled: true,
  },
  {
    id: 'social-youtube',
    platform: 'youtube',
    label: 'YouTube',
    handle: 'JSC PT & Performance',
    url: 'https://www.youtube.com/@jscptperformance',
    enabled: true,
  },
  {
    id: 'social-strava',
    platform: 'strava',
    label: 'Strava Club',
    handle: 'JSC Run & Conditioning',
    url: 'https://www.strava.com/clubs/jscptperformance',
    enabled: true,
  },
];

export const SOCIAL_PLATFORM_PRESETS: Record<
  SocialPlatformType,
  { defaultLabel: string; placeholderHandle: string; placeholderUrl: string; badgeText: string }
> = {
  instagram: {
    defaultLabel: 'Instagram',
    placeholderHandle: '@jscptperformance',
    placeholderUrl: 'https://www.instagram.com/jscptperformance',
    badgeText: 'IG',
  },
  facebook: {
    defaultLabel: 'Facebook',
    placeholderHandle: 'JSC PT & Performance',
    placeholderUrl: 'https://www.facebook.com/jscptperformance',
    badgeText: 'FB',
  },
  tiktok: {
    defaultLabel: 'TikTok',
    placeholderHandle: '@jscptperformance',
    placeholderUrl: 'https://www.tiktok.com/@jscptperformance',
    badgeText: 'TT',
  },
  youtube: {
    defaultLabel: 'YouTube',
    placeholderHandle: 'JSC PT & Performance',
    placeholderUrl: 'https://www.youtube.com/@jscptperformance',
    badgeText: 'YT',
  },
  strava: {
    defaultLabel: 'Strava Club',
    placeholderHandle: 'JSC Run & Conditioning',
    placeholderUrl: 'https://www.strava.com/clubs/jscptperformance',
    badgeText: 'ST',
  },
  x_twitter: {
    defaultLabel: 'X (Twitter)',
    placeholderHandle: '@jscptperformance',
    placeholderUrl: 'https://x.com/jscptperformance',
    badgeText: 'X',
  },
  linkedin: {
    defaultLabel: 'LinkedIn',
    placeholderHandle: 'JSC PT & Performance',
    placeholderUrl: 'https://www.linkedin.com/company/jscptperformance',
    badgeText: 'IN',
  },
  threads: {
    defaultLabel: 'Threads',
    placeholderHandle: '@jscptperformance',
    placeholderUrl: 'https://www.threads.net/@jscptperformance',
    badgeText: 'TH',
  },
  whatsapp: {
    defaultLabel: 'WhatsApp',
    placeholderHandle: '07714 252 674',
    placeholderUrl: 'https://wa.me/447714252674',
    badgeText: 'WA',
  },
  website: {
    defaultLabel: 'Custom Channel',
    placeholderHandle: 'Official Link',
    placeholderUrl: 'https://',
    badgeText: 'WEB',
  },
};

export function normalizeSocialUrl(rawUrl: string): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return 'https://';
  if (/^https?:\/\//i.test(trimmed) || /^mailto:/i.test(trimmed) || /^tel:/i.test(trimmed)) {
    return trimmed;
  }
  return `https://${trimmed}`;
}

export function loadSocialMediaLinks(): SocialMediaChannelLink[] {
  if (typeof window === 'undefined') {
    return DEFAULT_SOCIAL_MEDIA_LINKS;
  }
  try {
    const raw = window.localStorage.getItem(SOCIAL_LINKS_STORAGE_KEY);
    if (!raw) {
      return DEFAULT_SOCIAL_MEDIA_LINKS;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return DEFAULT_SOCIAL_MEDIA_LINKS;
    }
    const valid = parsed
      .filter((item): item is SocialMediaChannelLink => Boolean(item && typeof item.id === 'string' && typeof item.label === 'string'))
      .map((item) => ({
        id: item.id,
        platform: item.platform || 'website',
        label: item.label.trim() || 'Social Channel',
        handle: (item.handle || '').trim(),
        url: normalizeSocialUrl(item.url || 'https://'),
        enabled: item.enabled !== false,
      }));
    return valid.length > 0 ? valid : DEFAULT_SOCIAL_MEDIA_LINKS;
  } catch {
    return DEFAULT_SOCIAL_MEDIA_LINKS;
  }
}

export function saveSocialMediaLinks(links: SocialMediaChannelLink[]): SocialMediaChannelLink[] {
  const sanitized = links.map((item) => ({
    ...item,
    label: (item.label || '').trim() || 'Social Channel',
    handle: (item.handle || '').trim(),
    url: normalizeSocialUrl(item.url),
    enabled: item.enabled !== false,
  }));
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(SOCIAL_LINKS_STORAGE_KEY, JSON.stringify(sanitized));
      window.dispatchEvent(new CustomEvent('jsc-social-links-updated', { detail: sanitized }));
    } catch {
      // Ignore storage errors
    }
  }
  return sanitized;
}

export function resetSocialMediaLinksToDefault(): SocialMediaChannelLink[] {
  return saveSocialMediaLinks(DEFAULT_SOCIAL_MEDIA_LINKS);
}
