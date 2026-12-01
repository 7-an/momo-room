// 深夜小夜灯 · 内容与邮局配置
//
// 以后想偷偷给深夜盲盒加新纸条，只需要往下面的 NIGHT_NOTES 数组里加一条即可：
//   { id: 'note-06', mood: 'restless', title: '标题', body: '正文内容', bobo: '啵啵的小声补充' }
// 注意：id 请保持唯一（小写字母、数字和短横线），不要复用旧 id，这样她打开页面时才会看到“有新纸条”的提示点。

export const NIGHT_RECIPIENT = '呱';

// 功能开关：当前先上线「白噪音」和「寄给呱的信」；等晚安纸条写好后把 notes 改成 true 即可开启。
export const NIGHT_FEATURES = {
  notes: false
};

// 邮局转发配置（A 方案：Web3Forms 或 Formspree，免费、无需后端，真实邮箱不会出现在源码里）
//
// 【Web3Forms 启用步骤（约 1 分钟）】
// 1. 打开 https://web3forms.com/ 输入你用来收信的邮箱，点击 Create Access Key；
// 2. 去邮箱里复制收到的 Access Key；
// 3. 把下面的 accessKey 改成你的 key（例如 'xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx'）保存推送即可。
//
// 【如果改用 Formspree】
// 把 provider 改成 'formspree'，并把 formspreeEndpoint 改成 'https://formspree.io/f/你的表单ID'。
export const NIGHT_MAIL_CONFIG = {
  provider: 'web3forms',
  accessKey: 'c165f0da-b62f-45f1-b86d-4b05a10faf71',
  formspreeEndpoint: '',
  cooldownMs: 3 * 60 * 1000
};

export const NIGHT_MOODS = [
  { id: 'all', label: '随便抽一封' },
  { id: 'racing', label: '脑子停不下来' },
  { id: 'restless', label: '只是睡不着' },
  { id: 'little-thing', label: '想听件小事' }
];

// 先放 5 封打样纸条，保留温和克制、微微嘴硬心软的调性，后续你可以随时替换或继续往里加。
export const NIGHT_NOTES = [
  {
    id: 'note-01',
    mood: 'racing',
    title: '先把明天的事放在门外',
    body: '要是脑子还在把白天的事翻来覆去地重播，就先借小镇门廊的小板凳放一放吧。明天早上它们不会跑掉，今晚先不归你管了。',
    bobo: '……别盯着天花板数秒了，先把屏幕调暗一点。'
  },
  {
    id: 'note-02',
    mood: 'racing',
    title: '睡不着的时候，不用逼自己睡着',
    body: '越是催自己「快点睡」，人反而越清醒。实在睡不着，就当成白赚了一段谁也不会来找你的安静时间，闭着眼睛躺着也算休息。',
    bobo: '勉强同意这个说法。总之，今晚别跟自己较劲。'
  },
  {
    id: 'note-03',
    mood: 'restless',
    title: '深夜里亮着暖灯的窗口',
    body: '总觉得夜里最让人安心的画面，是街角还亮着一盏暖黄灯光的窗口。这个小房间也一样，不管几点点进来，这盏小夜灯都给你留着。',
    bobo: '哼，我可不是专门等你才没关灯的……只是忘了关。'
  },
  {
    id: 'note-04',
    mood: 'restless',
    title: '数羊不如挑块明天想吃的点心',
    body: '听说数羊其实没什么用，因为羊跳栅栏的样子太容易让人走神。不如挑一件明天醒来可以做的小事——比如喝一杯热的，或者吃一口甜的。',
    bobo: '要是实在想不出来，选草莓蛋糕也行。'
  },
  {
    id: 'note-05',
    mood: 'little-thing',
    title: '糖霜小镇今天风很小',
    body: '在安静的夜里，只要把呼气放慢一点点，心跳也会跟着慢慢落下来。今晚外面风很小，什么大事都没发生，你可以放心地把肩膀松下来。',
    bobo: '好了，小事听完了。现在轮到你慢慢闭眼睛了。'
  }
];

// 「寄给现实世界的信」一键小信号：不用打字，点一下就能寄出。
export const NIGHT_SIGNALS = [
  { id: 'cant-sleep', label: '今晚有点睡不着', summary: '来借一点安静，醒来再聊也行' },
  { id: 'overthinking', label: '脑子停不下来', summary: '有点乱想，明天聊点轻松的吧' },
  { id: 'listening-rain', label: '正在听白噪音', summary: '顺路过来按一下小夜灯，准备歇了' },
  { id: 'just-wave', label: '没什么事，打个招呼', summary: '只是醒着，轻轻敲一下门' }
];

// 纯 Web Audio 合成的轻柔助眠声景（零音频下载）。
export const NIGHT_SOUNDS = [
  { id: 'rain', label: '窗外细雨', desc: '轻轻敲在玻璃上的小雨' },
  { id: 'breeze', label: '湖边夜风', desc: '慢悠悠吹过树梢的风声' },
  { id: 'lamp', label: '暖灯微响', desc: '安静房间里很柔和的暖色底噪' }
];

// 慢呼吸引导节奏（秒）。
export const BREATH_PATTERNS = [
  {
    id: 'gentle',
    label: '舒缓 4-2-6',
    desc: '不憋气，最容易跟着放松',
    phases: [
      { key: 'inhale', label: '慢慢吸气', seconds: 4 },
      { key: 'hold', label: '轻停一下', seconds: 2 },
      { key: 'exhale', label: '缓缓呼气', seconds: 6 }
    ]
  },
  {
    id: 'deep',
    label: '4-7-8 放松',
    desc: '更深的睡前呼气节奏',
    phases: [
      { key: 'inhale', label: '鼻尖吸气', seconds: 4 },
      { key: 'hold', label: '安静停住', seconds: 7 },
      { key: 'exhale', label: '长长呼出', seconds: 8 }
    ]
  }
];
