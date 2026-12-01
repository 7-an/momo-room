import { NIGHT_NOTES, NIGHT_RECIPIENT, NIGHT_MAIL_CONFIG } from '../content/night.js?v=20261202a';

const NOTE_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_OPENED = 300;
const MAX_MAIL_LOG = 20;

export function freshNight() {
  return { opened: [], lastMailAt: 0, mailLog: [] };
}

export function restoreNight(raw, now = Date.now()) {
  const out = freshNight();
  if (!raw || typeof raw !== 'object') return out;

  if (Array.isArray(raw.opened)) {
    const seen = new Set();
    for (const item of raw.opened) {
      const entry = typeof item === 'string' ? { id: item, at: now } : item;
      if (!entry || typeof entry.id !== 'string' || entry.id.length > 48 || !NOTE_ID.test(entry.id) || seen.has(entry.id)) continue;
      if (!Number.isFinite(entry.at) || entry.at <= 0 || entry.at > now) continue;
      seen.add(entry.id);
      out.opened.push({ id: entry.id, at: entry.at });
      if (out.opened.length >= MAX_OPENED) break;
    }
  }

  if (Number.isFinite(raw.lastMailAt) && raw.lastMailAt > 0 && raw.lastMailAt <= now) {
    out.lastMailAt = raw.lastMailAt;
  }

  if (Array.isArray(raw.mailLog)) {
    for (const entry of raw.mailLog) {
      if (!entry || typeof entry.signalId !== 'string' || !NOTE_ID.test(entry.signalId)) continue;
      if (typeof entry.label !== 'string' || !entry.label.trim()) continue;
      if (!Number.isFinite(entry.at) || entry.at <= 0 || entry.at > now) continue;
      out.mailLog.push({
        signalId: entry.signalId,
        label: Array.from(entry.label.trim()).slice(0, 40).join(''),
        hasText: entry.hasText === true,
        mode: entry.mode === 'preview' ? 'preview' : 'live',
        at: entry.at
      });
    }
    out.mailLog = out.mailLog.slice(-MAX_MAIL_LOG);
  }

  return out;
}

export function unopenedNotes(state, notes = NIGHT_NOTES, mood = 'all') {
  const openedIds = new Set((state?.nightBox?.opened ?? []).map(item => item.id));
  return notes.filter(note => !openedIds.has(note.id) && (mood === 'all' || note.mood === mood));
}

export function unopenedCount(state, notes = NIGHT_NOTES) {
  return unopenedNotes(state, notes, 'all').length;
}

// Draws a night note. Always prioritizes unopened notes (matching the chosen mood first),
// and gracefully revisits existing notes once every note in the jar has been opened.
export function drawNightNote(state, { mood = 'all', now = Date.now(), notes = NIGHT_NOTES, random = Math.random, currentId = null } = {}) {
  if (!notes.length) return { ok: false, note: null, isNew: false, revisit: false, fallbackMood: false };
  state.nightBox ??= freshNight();

  const pick = list => {
    const filtered = list.length > 1 && currentId ? list.filter(item => item.id !== currentId) : list;
    const pool = filtered.length ? filtered : list;
    const idx = Math.min(pool.length - 1, Math.max(0, Math.floor(random() * pool.length)));
    return pool[idx];
  };

  let pool = unopenedNotes(state, notes, mood);
  let fallbackMood = false;
  let isNew = false;
  let revisit = false;

  if (pool.length) {
    isNew = true;
  } else if (mood !== 'all') {
    const anyUnopened = unopenedNotes(state, notes, 'all');
    if (anyUnopened.length) {
      pool = anyUnopened;
      isNew = true;
      fallbackMood = true;
    }
  }

  if (!pool.length) {
    const moodPool = mood === 'all' ? notes : notes.filter(note => note.mood === mood);
    pool = moodPool.length ? moodPool : notes;
    revisit = true;
  }

  const note = pick(pool);
  if (isNew && !state.nightBox.opened.some(entry => entry.id === note.id)) {
    state.nightBox.opened.push({ id: note.id, at: now });
    if (state.nightBox.opened.length > MAX_OPENED) {
      state.nightBox.opened = state.nightBox.opened.slice(-MAX_OPENED);
    }
  }

  return { ok: true, note, isNew, revisit, fallbackMood };
}

export function isMailConfigured(config = NIGHT_MAIL_CONFIG) {
  if (!config) return false;
  if (config.provider === 'formspree') return Boolean(config.formspreeEndpoint?.trim());
  return Boolean(config.accessKey?.trim());
}

export function canSendNightMail(state, now = Date.now(), cooldownMs = NIGHT_MAIL_CONFIG.cooldownMs) {
  const last = state?.nightBox?.lastMailAt ?? 0;
  if (!last || now - last >= cooldownMs) return { ok: true, waitSeconds: 0 };
  return { ok: false, waitSeconds: Math.max(1, Math.ceil((cooldownMs - (now - last)) / 1000)) };
}

export function recordNightMail(state, { signalId, label, hasText = false, mode = 'live', now = Date.now() }) {
  state.nightBox ??= freshNight();
  state.nightBox.lastMailAt = now;
  state.nightBox.mailLog.push({
    signalId,
    label: Array.from(String(label || '').trim()).slice(0, 40).join(''),
    hasText: Boolean(hasText),
    mode: mode === 'preview' ? 'preview' : 'live',
    at: now
  });
  if (state.nightBox.mailLog.length > MAX_MAIL_LOG) {
    state.nightBox.mailLog = state.nightBox.mailLog.slice(-MAX_MAIL_LOG);
  }
  return state.nightBox.mailLog.at(-1);
}

export function buildMailPayload({ signal, text = '', characterName = '啵啵', recipient = NIGHT_RECIPIENT, now = Date.now() }) {
  const cleanText = Array.from(String(text || '').trim()).slice(0, 300).join('');
  const d = new Date(now);
  const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const subject = `【${characterName}的小夜灯】${signal.label}`;
  const lines = [
    `收件人：${recipient}`,
    `寄出时间：${stamp}`,
    `小信号：${signal.label}（${signal.summary}）`,
    '',
    cleanText ? `附言：\n${cleanText}` : '（没有附言，只是轻轻敲了敲门。）'
  ];
  return {
    subject,
    message: lines.join('\n'),
    signalId: signal.id,
    signalLabel: signal.label,
    hasText: Boolean(cleanText)
  };
}
