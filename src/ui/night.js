import {
  unopenedCount,
  drawNightNote,
  isMailConfigured,
  canSendNightMail,
  recordNightMail,
  buildMailPayload
} from '../core/index.js?v=20261202a';
import {
  NIGHT_RECIPIENT,
  NIGHT_FEATURES,
  NIGHT_MAIL_CONFIG,
  NIGHT_MOODS,
  NIGHT_NOTES,
  NIGHT_SIGNALS,
  NIGHT_SOUNDS,
  BREATH_PATTERNS
} from '../content/night.js?v=20261202a';
import { state, save } from './session.js?v=20261202a';
import { render } from './render.js?v=20261202a';
import { $, el, toast } from './dom.js?v=20261202a';
import {
  setAmbientListener,
  ambientStatus,
  toggleAmbient,
  stopAmbient,
  setAmbientVolume,
  setAmbientTimer
} from './ambient.js?v=20261202a';

const TABS = [
  { id: 'calm', label: '深夜白噪音' },
  ...(NIGHT_FEATURES.notes ? [{ id: 'notes', label: '晚安纸条' }] : []),
  { id: 'mail', label: `寄给${NIGHT_RECIPIENT}的信` }
];

let activeTab = 'calm';
let selectedMood = 'all';
let currentNote = null;
let currentNoteMeta = null;
let selectedSignal = NIGHT_SIGNALS[0].id;
let mailDraft = '';
let sendingMail = false;
let mailFeedback = null;

// Breathing session state (UI-only; resets when stopped or dialog closes).
let breathPatternId = BREATH_PATTERNS[0].id;
let breathRunning = false;
let breathPhaseIndex = 0;
let breathRemaining = 0;
let breathCycles = 0;
let breathTimer = null;

const formatShortDate = at => new Intl.DateTimeFormat('zh-CN', {
  month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit'
}).format(at);

const formatCountdown = sec => {
  const m = Math.floor(sec / 60), s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
};

function currentPattern() {
  return BREATH_PATTERNS.find(p => p.id === breathPatternId) ?? BREATH_PATTERNS[0];
}

function stopBreath({ redraw = true } = {}) {
  if (breathTimer) { clearInterval(breathTimer); breathTimer = null; }
  breathRunning = false;
  breathPhaseIndex = 0;
  breathRemaining = 0;
  if (redraw && $('#night-dialog')?.open && activeTab === 'calm') drawBody();
}

function startBreath() {
  const pattern = currentPattern();
  breathRunning = true;
  breathPhaseIndex = 0;
  breathRemaining = pattern.phases[0].seconds;
  if (breathTimer) clearInterval(breathTimer);
  breathTimer = setInterval(() => {
    breathRemaining--;
    if (breathRemaining <= 0) {
      const phases = currentPattern().phases;
      breathPhaseIndex = (breathPhaseIndex + 1) % phases.length;
      if (breathPhaseIndex === 0) breathCycles++;
      breathRemaining = phases[breathPhaseIndex].seconds;
    }
    if ($('#night-dialog')?.open && activeTab === 'calm') updateBreathWidget();
  }, 1000);
  drawBody();
}

function updateBreathWidget() {
  const box = $('#night-breath-stage');
  if (!box) return;
  const pattern = currentPattern();
  const phase = pattern.phases[breathPhaseIndex];
  box.dataset.running = String(breathRunning);
  box.dataset.phase = breathRunning ? phase.key : 'idle';
  box.style.setProperty('--phase-sec', `${phase.seconds}s`);
  $('#night-breath-cue').textContent = breathRunning ? phase.label : '跟着灯光慢慢呼吸';
  $('#night-breath-count').textContent = breathRunning
    ? `${breathRemaining} 秒${breathCycles ? ` · 已完成 ${breathCycles} 轮` : ''}`
    : `${pattern.desc}${breathCycles ? ` · 刚才完成了 ${breathCycles} 轮` : ''}`;
  $('#night-breath-toggle').textContent = breathRunning ? '先歇一会儿' : '开始慢呼吸';
}

let lastAmbientKey = '';

function updateAmbientWidget(status) {
  const key = `${status.kind ?? ''}|${status.timerMinutes}`;
  if (key !== lastAmbientKey) {
    lastAmbientKey = key;
    if ($('#night-dialog')?.open && activeTab === 'calm') drawBody();
    return;
  }
  const label = $('#night-timer-label');
  if (label) {
    label.textContent = status.kind && status.remainingSeconds
      ? `渐弱倒计时 ${formatCountdown(status.remainingSeconds)}`
      : '定时关闭';
  }
}
function drawTabs() {
  const fresh = unopenedCount(state, NIGHT_NOTES);
  $('#night-tabs').replaceChildren(...TABS.map(tab =>
    el('button', {
      class: 'night-tab',
      role: 'tab',
      'aria-selected': String(tab.id === activeTab),
      onClick: () => { activeTab = tab.id; drawAll(); }
    },
    tab.label,
    tab.id === 'notes' && fresh ? el('span', { class: 'night-dot', 'aria-label': `还有 ${fresh} 封未拆` }) : null)
  ));
}

function drawCalmPanel() {
  const pattern = currentPattern();
  const status = ambientStatus();
  const phase = pattern.phases[breathPhaseIndex];

  const breathStage = el('div', {
    class: 'night-breath-stage',
    id: 'night-breath-stage',
    'data-running': String(breathRunning),
    'data-phase': breathRunning ? phase.key : 'idle',
    style: `--phase-sec:${phase.seconds}s`
  },
  el('div', { class: 'night-orb', 'aria-hidden': 'true' },
    el('span', { class: 'night-orb-ring' }),
    el('span', { class: 'night-avatar', 'aria-hidden': 'true' })),
  el('div', { class: 'night-breath-copy' },
    el('strong', { id: 'night-breath-cue', text: breathRunning ? phase.label : '跟着灯光慢慢呼吸' }),
    el('p', {
      id: 'night-breath-count',
      class: 'night-muted',
      text: breathRunning
        ? `${breathRemaining} 秒${breathCycles ? ` · 已完成 ${breathCycles} 轮` : ''}`
        : `${pattern.desc}${breathCycles ? ` · 刚才完成了 ${breathCycles} 轮` : ''}`
    })),
  el('div', { class: 'night-breath-controls' },
    el('button', {
      id: 'night-breath-toggle',
      class: 'night-primary',
      onClick: () => (breathRunning ? stopBreath() : startBreath()),
      text: breathRunning ? '先歇一会儿' : '开始慢呼吸'
    }),
    el('div', { class: 'night-pills', role: 'group', 'aria-label': '呼吸节奏' },
      ...BREATH_PATTERNS.map(p => el('button', {
        class: 'night-pill',
        'aria-pressed': String(p.id === breathPatternId),
        onClick: () => {
          breathPatternId = p.id;
          if (breathRunning) startBreath(); else drawBody();
        },
        text: p.label
      })))));

  const soundPanel = el('section', { class: 'night-card night-sound-hero' },
    el('div', { class: 'night-card-head' },
      el('div', {},
        el('h3', { text: '放一点很轻的白噪音' }),
        el('p', { class: 'night-muted', text: '不占流量，手机锁屏前放着陪你闭上眼睛就好。' })),
      status.kind
        ? el('button', { class: 'night-ghost', onClick: () => stopAmbient(), text: '关掉声音' })
        : null),
    el('div', { class: 'night-sound-grid' },
      ...NIGHT_SOUNDS.map(item => el('button', {
        class: 'night-sound-btn',
        'aria-pressed': String(status.kind === item.id),
        onClick: () => {
          const res = toggleAmbient(item.id);
          if (!res.ok) toast('当前浏览器暂时无法开启白噪音。');
        }
      },
      el('strong', { text: item.label }),
      el('span', { text: item.desc })))),
    el('div', { class: 'night-audio-bar' },
      el('label', { class: 'night-volume' },
        el('span', { text: '音量' }),
        el('input', {
          type: 'range',
          min: '0.1',
          max: '1',
          step: '0.05',
          value: String(status.volume),
          'aria-label': '白噪音音量',
          onInput: event => setAmbientVolume(event.target.value)
        })),
      el('div', { class: 'night-timer', role: 'group', 'aria-label': '自动渐弱定时' },
        el('span', { id: 'night-timer-label', text: status.kind && status.remainingSeconds ? `渐弱倒计时 ${formatCountdown(status.remainingSeconds)}` : '定时关闭' }),
        el('div', { class: 'night-pills' },
          ...[0, 15, 30].map(mins => el('button', {
            class: 'night-pill',
            'aria-pressed': String(status.timerMinutes === mins),
            onClick: () => setAmbientTimer(mins),
            text: mins ? `${mins} 分钟` : '不定时'
          }))))));

  return el('div', { class: 'night-panel' }, soundPanel, breathStage);
}

function drawNotesPanel() {
  const openedIds = new Set(state.nightBox.opened.map(entry => entry.id));
  const openedList = state.nightBox.opened
    .map(entry => ({ entry, note: NIGHT_NOTES.find(n => n.id === entry.id) }))
    .filter(item => item.note)
    .reverse();
  const fresh = unopenedCount(state, NIGHT_NOTES);

  const moodBar = el('div', { class: 'night-pills', role: 'group', 'aria-label': '纸条心情分类' },
    ...NIGHT_MOODS.map(m => el('button', {
      class: 'night-pill',
      'aria-pressed': String(m.id === selectedMood),
      onClick: () => { selectedMood = m.id; drawBody(); },
      text: m.label
    })));

  const drawButton = el('button', {
    class: 'night-primary',
    onClick: () => {
      const res = drawNightNote(state, {
        mood: selectedMood,
        notes: NIGHT_NOTES,
        currentId: currentNote?.id ?? null
      });
      if (!res.ok) return;
      currentNote = res.note;
      currentNoteMeta = res;
      save();
      render();
      drawAll();
    },
    text: fresh ? `拆一封晚安纸条（还剩 ${fresh} 封未拆）` : '再翻一封纸条看看'
  });

  const reveal = currentNote
    ? el('article', { class: 'night-envelope' },
      el('div', { class: 'night-envelope-top' },
        el('span', { class: 'night-tag', text: NIGHT_MOODS.find(m => m.id === currentNote.mood)?.label ?? '晚安纸条' }),
        el('span', {
          class: 'night-muted',
          text: currentNoteMeta?.revisit
            ? '以前拆过，再读一遍也很好'
            : currentNoteMeta?.fallbackMood
              ? '这一类拆完啦，从罐子里挑了一封新的'
              : '今晚刚拆开'
        })),
      el('h3', { text: currentNote.title }),
      el('p', { class: 'night-envelope-body', text: currentNote.body }),
      currentNote.bobo
        ? el('blockquote', { class: 'night-bobo-note', text: `${state.name}：「${currentNote.bobo}」` })
        : null)
    : el('div', { class: 'night-empty-jar' },
      el('p', { text: `${NIGHT_RECIPIENT}悄悄往罐子里放了几封短短的纸条。不用回复，睡不着的时候挑一封拆开看看就好。` }));

  const jarCard = el('section', { class: 'night-card' },
    el('div', { class: 'night-card-head' },
      el('div', {},
        el('h3', { text: '单向晚安盲盒' }),
        el('p', { class: 'night-muted', text: `已拆开 ${openedIds.size} / ${NIGHT_NOTES.length} 封 · 以后有新纸条时，夜灯上会亮起小点。` }))),
    moodBar,
    el('div', { class: 'night-action-row' }, drawButton),
    reveal);

  const shelfCard = el('section', { class: 'night-card' },
    el('h3', { text: '收好的纸条' }),
    openedList.length
      ? el('div', { class: 'night-shelf' },
        ...openedList.map(({ entry, note }) => el('button', {
          class: 'night-shelf-item',
          'aria-pressed': String(currentNote?.id === note.id),
          onClick: () => {
            currentNote = note;
            currentNoteMeta = { isNew: false, revisit: true, fallbackMood: false };
            drawBody();
          }
        },
        el('strong', { text: note.title }),
        el('span', { text: formatShortDate(entry.at) }))))
      : el('p', { class: 'night-muted', text: '还没有拆开过纸条。点上面的按钮拆第一封吧。' }));

  return el('div', { class: 'night-panel' }, jarCard, shelfCard);
}

async function submitNightMail() {
  if (sendingMail) return;
  const gate = canSendNightMail(state);
  if (!gate.ok) {
    mailFeedback = { kind: 'warn', text: `刚寄过一封啦，等 ${gate.waitSeconds} 秒再投递吧。` };
    drawBody();
    return;
  }
  const signal = NIGHT_SIGNALS.find(item => item.id === selectedSignal) ?? NIGHT_SIGNALS[0];
  const payload = buildMailPayload({
    signal,
    text: mailDraft,
    characterName: state.name,
    recipient: NIGHT_RECIPIENT
  });

  const configured = isMailConfigured(NIGHT_MAIL_CONFIG);
  if (!configured) {
    // Allow testing the full interaction flow cleanly before pasting a Web3Forms/Formspree key.
    recordNightMail(state, {
      signalId: signal.id,
      label: signal.label,
      hasText: payload.hasText,
      mode: 'preview'
    });
    mailDraft = '';
    save();
    mailFeedback = {
      kind: 'preview',
      text: `当前是本地预览模式（还没填邮局转发 key），这封「${signal.label}」只记在了本机。等${NIGHT_RECIPIENT}在 src/content/night.js 填入 Web3Forms Key 后，就会真的寄到邮箱啦。`
    };
    drawBody();
    return;
  }

  sendingMail = true;
  mailFeedback = null;
  drawBody();
  try {
    let response;
    if (NIGHT_MAIL_CONFIG.provider === 'formspree') {
      response = await fetch(NIGHT_MAIL_CONFIG.formspreeEndpoint.trim(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          _subject: payload.subject,
          signal: payload.signalLabel,
          message: payload.message
        })
      });
    } else {
      response = await fetch('https://api.web3forms.com/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          access_key: NIGHT_MAIL_CONFIG.accessKey.trim(),
          subject: payload.subject,
          from_name: `${state.name}的糖霜小镇`,
          message: payload.message
        })
      });
    }
    const result = await response.json().catch(() => null);
    if (!response.ok || result?.success === false) throw new Error('mail-http-error');
    recordNightMail(state, {
      signalId: signal.id,
      label: signal.label,
      hasText: payload.hasText,
      mode: 'live'
    });
    mailDraft = '';
    save();
    mailFeedback = {
      kind: 'ok',
      text: `信封放进门廊信箱了，会寄给${NIGHT_RECIPIENT}。现在不用再操心了，安心闭上眼睛歇一会儿吧。`
    };
  } catch {
    mailFeedback = {
      kind: 'error',
      text: '门廊信箱刚才没连上网络，纸条还替你留在这里，等会儿再试一次就行。'
    };
  } finally {
    sendingMail = false;
    drawBody();
  }
}

function drawMailPanel() {
  const configured = isMailConfigured(NIGHT_MAIL_CONFIG);
  const gate = canSendNightMail(state);
  const recent = [...state.nightBox.mailLog].reverse().slice(0, 5);

  const signalGrid = el('div', { class: 'night-signal-grid', role: 'radiogroup', 'aria-label': '选择一个小信号' },
    ...NIGHT_SIGNALS.map(item => el('button', {
      class: 'night-signal-btn',
      role: 'radio',
      'aria-checked': String(item.id === selectedSignal),
      onClick: () => { selectedSignal = item.id; mailFeedback = null; drawBody(); }
    },
    el('strong', { text: item.label }),
    el('span', { text: item.summary }))));

  const textarea = el('textarea', {
    id: 'night-mail-text',
    class: 'night-textarea',
    rows: '3',
    maxlength: '300',
    placeholder: '想顺便多写一句也可以，什么都不写也能直接寄出……',
    onInput: event => {
      mailDraft = event.target.value;
      const counter = $('#night-mail-count');
      if (counter) counter.textContent = `${Array.from(mailDraft).length} / 300`;
    }
  });
  textarea.value = mailDraft;

  const sendBtn = el('button', {
    class: 'night-primary',
    disabled: sendingMail || !gate.ok,
    onClick: submitNightMail,
    text: sendingMail
      ? '正在放进门廊信箱……'
      : !gate.ok
        ? `刚寄过一封（${gate.waitSeconds} 秒后再寄）`
        : `放进门廊信箱，寄给${NIGHT_RECIPIENT}`
  });

  const card = el('section', { class: 'night-card' },
    el('div', { class: 'night-mail-banner' },
      el('strong', { text: `这盏灯通向现实世界的${NIGHT_RECIPIENT}` }),
      el('p', {
        text: `选一张小信号点一下就能发到${NIGHT_RECIPIENT}的邮箱，不用纠结怎么开头，醒来看到就会回你。`
      })),
    signalGrid,
    el('label', { class: 'night-field', for: 'night-mail-text' },
      el('div', { class: 'night-field-head' },
        el('span', { text: '顺便多写一句（可选）' }),
        el('small', { id: 'night-mail-count', class: 'night-muted', text: `${Array.from(mailDraft).length} / 300` })),
      textarea),
    el('div', { class: 'night-action-row' }, sendBtn),
    mailFeedback
      ? el('p', { class: `night-feedback ${mailFeedback.kind}`, role: 'status', text: mailFeedback.text })
      : null,
    !configured
      ? el('p', { class: 'night-config-tip', text: '提示：目前尚未填入 Web3Forms / Formspree Key，点击发送将先以本地预览模式演示。' })
      : null);

  const historyCard = recent.length
    ? el('section', { class: 'night-card' },
      el('h3', { text: '最近放进信箱的信号' }),
      el('ul', { class: 'night-log' },
        ...recent.map(entry => el('li', {},
          el('strong', { text: entry.label + (entry.hasText ? ' · 带附言' : '') }),
          el('span', { text: `${formatShortDate(entry.at)}${entry.mode === 'preview' ? '（预览）' : ''}` })))))
    : null;

  return el('div', { class: 'night-panel' }, card, historyCard);
}

function drawBody() {
  const container = $('#night-body');
  if (!container) return;
  if (activeTab === 'calm') container.replaceChildren(drawCalmPanel());
  else if (activeTab === 'notes') container.replaceChildren(drawNotesPanel());
  else container.replaceChildren(drawMailPanel());
}

function drawAll() {
  drawTabs();
  drawBody();
}

export function openNight(tab = null) {
  if (tab && TABS.some(t => t.id === tab)) activeTab = tab;
  mailFeedback = null;
  drawAll();
  $('#night-dialog').showModal();
}

export function initNight() {
  const initStatus = ambientStatus();
  lastAmbientKey = `${initStatus.kind ?? ''}|${initStatus.timerMinutes}`;
  setAmbientListener(updateAmbientWidget);
  $('#night-close').addEventListener('click', () => $('#night-dialog').close());
  $('#night-dialog').addEventListener('close', () => {
    stopBreath({ redraw: false });
  });
}
