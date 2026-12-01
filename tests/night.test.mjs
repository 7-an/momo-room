import assert from 'node:assert/strict';
import {
  freshState,
  restoreState,
  unopenedCount,
  drawNightNote,
  canSendNightMail,
  recordNightMail,
  buildMailPayload,
  isMailConfigured
} from '../src/core/index.js';
import {
  NIGHT_RECIPIENT,
  NIGHT_MOODS,
  NIGHT_NOTES,
  NIGHT_SIGNALS,
  NIGHT_SOUNDS,
  BREATH_PATTERNS
} from '../src/content/night.js';

const lateNight = new Date(2026, 11, 1, 2, 30).getTime();

// 1. Content integrity
assert.equal(NIGHT_RECIPIENT, '呱');
assert.ok(NIGHT_NOTES.length >= 5, '至少有 5 封打样纸条');
const moodIds = new Set(NIGHT_MOODS.map(m => m.id));
const noteIds = new Set();
for (const note of NIGHT_NOTES) {
  assert.match(note.id, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
  assert.ok(!noteIds.has(note.id), `纸条 id 重复：${note.id}`);
  noteIds.add(note.id);
  assert.ok(moodIds.has(note.mood), `纸条 ${note.id} 的心情分类无效：${note.mood}`);
  assert.ok(note.title.trim() && note.body.trim());
}
assert.ok(NIGHT_SIGNALS.length >= 4);
assert.ok(NIGHT_SOUNDS.length >= 3);
assert.ok(BREATH_PATTERNS.length >= 2);

// 2. Lv. 1 at 02:30 AM can draw notes without any relationship gate
const state = freshState(lateNight);
assert.equal(state.xp, 0);
assert.equal(unopenedCount(state, NIGHT_NOTES), NIGHT_NOTES.length);

const first = drawNightNote(state, { mood: 'racing', now: lateNight, random: () => 0 });
assert.equal(first.ok, true);
assert.equal(first.isNew, true);
assert.equal(first.revisit, false);
assert.equal(first.note.mood, 'racing');
assert.equal(unopenedCount(state, NIGHT_NOTES), NIGHT_NOTES.length - 1);

// Draw remaining notes; never duplicate unopened ones, and fall back smoothly when one mood runs out.
const drawnIds = new Set([first.note.id]);
for (let i = 1; i < NIGHT_NOTES.length; i++) {
  const res = drawNightNote(state, { mood: 'racing', now: lateNight + i * 1000, random: () => 0 });
  assert.equal(res.ok, true);
  assert.equal(res.isNew, true);
  assert.ok(!drawnIds.has(res.note.id), '未拆完前不应重复抽到已拆纸条');
  drawnIds.add(res.note.id);
}
assert.equal(unopenedCount(state, NIGHT_NOTES), 0);

// Once all notes are opened, drawing revisits gracefully instead of failing.
const revisit = drawNightNote(state, { mood: 'all', now: lateNight + 90000, random: () => 0, currentId: NIGHT_NOTES[0].id });
assert.equal(revisit.ok, true);
assert.equal(revisit.isNew, false);
assert.equal(revisit.revisit, true);
assert.notEqual(revisit.note.id, NIGHT_NOTES[0].id);

// 3. Mail payload supports one-tap zero-text signal and optional message, plus cooldown.
const signal = NIGHT_SIGNALS[0];
const quietPayload = buildMailPayload({ signal, text: '', characterName: '啵啵', recipient: NIGHT_RECIPIENT, now: lateNight });
assert.match(quietPayload.subject, /啵啵/);
assert.match(quietPayload.message, /收件人：呱/);
assert.equal(quietPayload.hasText, false);

const withText = buildMailPayload({ signal, text: '明天一起喝热可可吧', characterName: '啵啵', recipient: NIGHT_RECIPIENT, now: lateNight });
assert.equal(withText.hasText, true);
assert.match(withText.message, /明天一起喝热可可吧/);

assert.equal(canSendNightMail(state, lateNight, 180000).ok, true);
recordNightMail(state, { signalId: signal.id, label: signal.label, hasText: false, mode: 'live', now: lateNight });
assert.equal(canSendNightMail(state, lateNight + 10000, 180000).ok, false);
assert.equal(canSendNightMail(state, lateNight + 180000, 180000).ok, true);

// Mail config detection
assert.equal(isMailConfigured({ provider: 'web3forms', accessKey: '' }), false);
assert.equal(isMailConfigured({ provider: 'web3forms', accessKey: 'abc-123' }), true);
assert.equal(isMailConfigured({ provider: 'formspree', formspreeEndpoint: 'https://formspree.io/f/xyz' }), true);

// 4. Persistence & dirty data cleaning
state.nightBox.opened.push({ id: 'future-note-99', at: lateNight });
const roundTrip = restoreState(JSON.parse(JSON.stringify(state)), lateNight + 5000);
assert.ok(roundTrip.nightBox.opened.some(item => item.id === 'future-note-99'), '保留以后可能新增或改动过的旧纸条记录');
assert.equal(roundTrip.nightBox.mailLog.length, 1);

const cleaned = restoreState({
  ...freshState(lateNight),
  nightBox: {
    opened: [{ id: 'note-01', at: lateNight }, { id: 'note-01', at: lateNight }, { id: 'BAD ID', at: lateNight }, { id: 'note-02', at: lateNight + 99999 }],
    lastMailAt: lateNight + 99999,
    mailLog: [{ signalId: 'cant-sleep', label: '今晚有点睡不着', at: lateNight }, { signalId: 'bad', label: '', at: lateNight }]
  }
}, lateNight);
assert.deepEqual(cleaned.nightBox.opened, [{ id: 'note-01', at: lateNight }]);
assert.equal(cleaned.nightBox.lastMailAt, 0);
assert.equal(cleaned.nightBox.mailLog.length, 1);

console.log('小夜灯数据校验、Lv.1 深夜抽纸条、防重复与重读、寄给呱的小信号、冷却与存档清洗检查通过。');
