const LIVERC_ROOT_HOST = 'liverc.com';

function clean(value = '') {
  return String(value ?? '').trim();
}

/**
 * Extract a genuine LiveRC hostname from user-entered text.
 *
 * Racers frequently paste addresses with a missing or misspelled protocol
 * (for example `htps\://track.liverc.com`). Finding the hostname first lets
 * us safely discard that broken prefix and rebuild one consistent HTTPS URL.
 */
export function getLiveRcHost(value = '') {
  const input = clean(value).toLowerCase();
  if (!input) return '';

  const pattern = /(?:^|[^a-z0-9-])((?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)*liverc\.com)(?![a-z0-9.-])/gi;
  const matches = [];
  let match;

  while ((match = pattern.exec(input)) !== null) {
    matches.push(match[1]);
  }

  for (const candidate of matches) {
    const host = candidate.toLowerCase().replace(/^www\./, '');
    if (host === LIVERC_ROOT_HOST || host.endsWith(`.${LIVERC_ROOT_HOST}`)) {
      return host;
    }
  }

  return '';
}

export function imrcTrackUrl(value = '') {
  const match = String(value).trim().match(/^(?:https?:\/\/)?live\.shopimrc\.com\/([a-z0-9]+(?:-[a-z0-9]+)*)\/?(?:[?#][^\s]*)?$/i);
  return match ? 'https://live.shopimrc.com/' + match[1].toLowerCase() : '';
}

export function normalizeLiveRcOrigin(value = '') {
  const track = imrcTrackUrl(value);
  if (track) return track;
  const host = getLiveRcHost(value);
  return host ? `https://${host}` : '';
}

export function isLiveRcUrl(value = '') {
  return Boolean(normalizeLiveRcOrigin(value));
}

export function trackLiveUrl(track = {}) {
  return track.liveUrlDraft ?? (track.liveRcUrl || track.livercUrl || track.liveRCUrl || track.liveRc || track.liverc || track.imrcLiveUrl || '');
}

export function applyTrackLiveUrl(track) {
  const { liveUrlDraft, ...saved } = track;
  if (liveUrlDraft === undefined) return saved;
  const raw = liveUrlDraft.trim();
  const normalized = normalizeLiveRcOrigin(raw);
  if (normalized && normalized === normalizeLiveRcOrigin(trackLiveUrl(saved))) return saved;
  const imrcLiveUrl = imrcTrackUrl(raw);
  for (const alias of ['livercUrl', 'liveRCUrl', 'liveRc', 'liverc']) delete saved[alias];
  return { ...saved, imrcLiveUrl, liveRcUrl: imrcLiveUrl ? '' : normalized || raw };
}
