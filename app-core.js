// Общее ядро платформы: Appwrite Web SDK + локальный Демо-режим (localStorage)
import { Client, Account, Databases, Storage, Teams, Functions, ID, Query, Permission, Role } from 'https://cdn.jsdelivr.net/npm/appwrite@16/+esm';

export const DEFAULT_GROUPS = [
  '1551', '1552', '1553', '1554',
  '1661', '1662', '1663', '1664'
];

export const SUBJECTS = [
  'Аэродинамика',
  'Информатика',
  'Инженерная графика',
  'Математика',
  'Другие предметы (ДП)'
];

export const LECTURE_TOPICS = [
  { id: 1, title: '1. Уравнения аэродинамики больших скоростей', sub: 'Сжимаемость, число Маха, уравнение Бернулли, поправка УС, закон неразрывности' },
  { id: 2, title: '2. Особенности сверхзвукового потока', sub: 'Конус и угол Маха, скачки уплотнения, дробление прямых скачков, волновой кризис' },
  { id: 3, title: '3. Крыло на больших скоростях и стреловидность', sub: 'Критическое число Mкр, эффект скольжения, перетекание погранслоя, гребни' },
  { id: 4, title: '4. Аэродинамические характеристики магистральных ВС', sub: 'Интерференция, правило площадей, формы дозвуковых и сверхзвуковых ВС' },
  { id: 5, title: '5. Лётные характеристики магистральных самолётов', sub: 'Горизонтальный полёт, кривые Жуковского, I и II режимы, влияние H, M и массы' },
  { id: 6, title: '6. Продольное равновесие, устойчивость и управляемость', sub: 'Фокус самолёта, ЦТ, балансировочные кривые, затягивание в пикирование, триммер' },
  { id: 7, title: '7. Боковая устойчивость и управляемость', sub: 'Путевая и поперечная устойчивость, голландский шаг, спиральная неустойчивость' },
  { id: 8, title: '8. Взлётные характеристики и набор высоты', sub: 'Нормальный, продолженный и прерванный взлёт (V1), поляра скоростей, потолок' },
  { id: 9, title: '9. Посадочные характеристики и вираж', sub: '5 стадий посадки, ошибки, скоростное снижение, правильный вираж, перегрузка' },
  { id: 10, title: '10. Полёт с неполной и несимметричной тягой', sub: 'Отказ двигателя, разворачивающий момент, балансировка креном и РН, Vmca' },
  { id: 11, title: '11. Критические режимы и особые условия полёта', sub: 'Сваливание и вывод, обледенение, вихревой след, бафтинг, флаттер, тряска элеронов' }
];

const DEMO_STORE_KEY = 'aero_platform_demo_v2';
const DEMO_SESSION_KEY = 'aero_platform_demo_session_v2';

export function isAppwriteConfigured() {
  const cfg = window.APP_APPWRITE_CONFIG || {};
  return Boolean(cfg.endpoint && cfg.projectId && cfg.databaseId);
}

export function getAppwriteClient() {
  if (!isAppwriteConfigured()) return null;
  const cfg = window.APP_APPWRITE_CONFIG;
  const client = new Client()
    .setEndpoint(cfg.endpoint)
    .setProject(cfg.projectId);
  return {
    client,
    account: new Account(client),
    databases: new Databases(client),
    storage: new Storage(client),
    teams: new Teams(client),
    functions: new Functions(client),
    cfg,
    ID,
    Query,
    Permission,
    Role
  };
}

export function hashStringToInt(str) {
  let h = 2166136261;
  const s = String(str ?? '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 2147483640 + 1;
}

export function safeJsonParse(val, fallback = []) {
  if (Array.isArray(val)) return val;
  if (typeof val === 'string' && val.trim()) {
    try { return JSON.parse(val); } catch { return fallback; }
  }
  return fallback;
}

export function normalizeDoc(doc) {
  if (!doc) return null;
  return { ...doc, id: doc.$id || doc.id };
}

export function parseAssignmentDoc(doc) {
  if (!doc) return null;
  const base = normalizeDoc(doc);
  return { ...base, questions: safeJsonParse(base.questions, []) };
}

export function parseSubmissionDoc(doc) {
  if (!doc) return null;
  const base = normalizeDoc(doc);
  return { ...base, answers: safeJsonParse(base.answers, []) };
}

export async function dataUrlToFile(dataUrl, filename = 'photo.jpg') {
  const res = await fetch(dataUrl);
  const blob = await res.blob();
  return new File([blob], filename, { type: blob.type || 'image/jpeg' });
}

export async function uploadMediaToAppwrite(aw, fileOrDataUrl, filename = 'media') {
  if (!aw || !aw.storage || !aw.cfg?.bucketId) return typeof fileOrDataUrl === 'string' ? fileOrDataUrl : '';
  const file = typeof fileOrDataUrl === 'string'
    ? await dataUrlToFile(fileOrDataUrl, filename.endsWith('.jpg') ? filename : filename + '.jpg')
    : fileOrDataUrl;
  const uploaded = await aw.storage.createFile(
    aw.cfg.bucketId,
    aw.ID.unique(),
    file,
    [aw.Permission.read(aw.Role.users())]
  );
  return aw.storage.getFileView(aw.cfg.bucketId, uploaded.$id).toString();
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export function compressImageFile(file, maxWidth = 1000, quality = 0.68, targetMaxBytes = 105 * 1024) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Не удалось прочитать файл'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Некорректный формат изображения'));
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        let q = quality;
        let out = canvas.toDataURL('image/jpeg', q);
        while (out.length * 0.75 > targetMaxBytes && q > 0.48) {
          q = Math.max(0.48, q - 0.06);
          out = canvas.toDataURL('image/jpeg', q);
        }
        resolve(out);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

export function readFileAsDataUrl(file, maxBytes = 2.5 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    if (file.size > maxBytes) {
      reject(new Error(`Файл слишком большой (${(file.size / 1024 / 1024).toFixed(1)} МБ). Для локальной загрузки используйте файл до 2.5 МБ или вставьте ссылку (URL).`));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Ошибка чтения файла'));
    reader.onload = () => resolve(String(reader.result));
    reader.readAsDataURL(file);
  });
}

export function debounce(fn, delay = 140) {
  let timer = null;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}

export function isSafeUrl(url, allowDataMedia = false) {
  const s = String(url || '').trim();
  if (!s) return false;
  if (/^(javascript|vbscript|file):/i.test(s)) return false;
  if (/^data:/i.test(s)) {
    return allowDataMedia && /^data:(image\/(?:png|jpe?g|gif|webp)|audio\/(?:mpeg|mp3|ogg|wav|webm)|video\/(?:mp4|webm|ogg));base64,[a-z0-9+/=\s]+$/i.test(s);
  }
  if (/^https?:\/\//i.test(s)) return true;
  if (/^(\.\/|\.\.\/|\/)?[a-zA-Z0-9_\-./%\u0400-\u04FF]+$/.test(s)) return true;
  return false;
}

export function sanitizeHtml(input) {
  const raw = String(input || '');
  if (!raw) return '';
  if (typeof DOMParser === 'undefined') return escapeHtml(raw);
  const doc = new DOMParser().parseFromString(raw, 'text/html');
  const ALLOWED_TAGS = new Set([
    'P', 'BR', 'B', 'STRONG', 'I', 'EM', 'U', 'S', 'STRIKE', 'SUB', 'SUP',
    'H1', 'H2', 'H3', 'H4', 'UL', 'OL', 'LI', 'BLOCKQUOTE', 'HR', 'DIV', 'SPAN',
    'A', 'IMG', 'TABLE', 'THEAD', 'TBODY', 'TR', 'TH', 'TD', 'PRE', 'CODE'
  ]);
  const ALLOWED_ATTRS = new Set(['style', 'href', 'target', 'rel', 'src', 'alt', 'class']);
  const DROP_TAGS = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'SVG', 'MATH', 'FORM', 'INPUT', 'BUTTON', 'LINK', 'META']);

  const walk = (node) => {
    for (const child of [...node.childNodes]) {
      if (child.nodeType === 1) {
        const tag = child.tagName.toUpperCase();
        if (DROP_TAGS.has(tag)) {
          child.remove();
          continue;
        }
        if (!ALLOWED_TAGS.has(tag)) {
          while (child.firstChild) node.insertBefore(child.firstChild, child);
          child.remove();
          continue;
        }
        for (const attr of [...child.attributes]) {
          const name = attr.name.toLowerCase();
          if (name.startsWith('on') || !ALLOWED_ATTRS.has(name)) {
            child.removeAttribute(attr.name);
            continue;
          }
          if (name === 'href' || name === 'src') {
            if (!isSafeUrl(attr.value, name === 'src')) {
              child.removeAttribute(attr.name);
            }
          }
          if (name === 'style' && /(expression|javascript:|vbscript:|behavior\s*:|@import|url\s*\()/i.test(attr.value)) {
            child.removeAttribute('style');
          }
        }
        if (tag === 'A' && child.getAttribute('target') === '_blank') {
          child.setAttribute('rel', 'noopener noreferrer');
        }
        walk(child);
      } else if (child.nodeType === 8) {
        child.remove();
      }
    }
  };
  walk(doc.body);
  return doc.body.innerHTML;
}

export function renderMediaBlock(mediaType, mediaUrl) {
  if (!mediaUrl || mediaType === 'none') return '';
  const url = String(mediaUrl).trim();
  if (!isSafeUrl(url, true)) return '';
  const safe = escapeHtml(url);
  if (mediaType === 'photo') {
    return `<div class="media-box"><img src="${safe}" loading="lazy" alt="Материал к заданию"></div>`;
  }
  if (mediaType === 'audio') {
    return `<div class="media-box"><audio controls preload="metadata" src="${safe}"></audio></div>`;
  }
  if (mediaType === 'video') {
    const ytMatch = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([A-Za-z0-9_-]{6,})/);
    if (ytMatch) {
      return `<div class="media-box"><iframe src="https://www.youtube.com/embed/${escapeHtml(ytMatch[1])}" title="Видеоматериал" style="width:100%; aspect-ratio:16/9; border:0; border-radius:6px;" allowfullscreen loading="lazy"></iframe></div>`;
    }
    return `<div class="media-box"><video controls preload="metadata" src="${safe}"></video></div>`;
  }
  return '';
}

const THEME_KEY = 'aero_platform_theme_v1';

export function getTheme() {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {}
  return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function applyTheme(theme, btnEl = null) {
  const t = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', t);
  try { localStorage.setItem(THEME_KEY, t); } catch {}
  if (btnEl) {
    btnEl.textContent = t === 'dark' ? '☀ Светлая' : '☾ Тёмная';
    btnEl.setAttribute('aria-label', t === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему');
  }
  return t;
}

export function initTheme(btnEl = null) {
  const current = applyTheme(getTheme(), btnEl);
  if (btnEl) {
    btnEl.addEventListener('click', () => {
      const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      applyTheme(next, btnEl);
    });
  }
  return current;
}

export function showToast(message, type = 'ok') {
  let stack = document.getElementById('app-toast-stack');
  if (!stack) {
    stack = document.createElement('div');
    stack.id = 'app-toast-stack';
    stack.setAttribute('aria-live', 'polite');
    stack.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2000;display:flex;flex-direction:column;gap:8px;max-width:min(360px,calc(100vw - 32px));pointer-events:none;';
    document.body.appendChild(stack);
  }
  const el = document.createElement('div');
  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  const bg = isDark
    ? (type === 'error' ? '#450a0a' : type === 'warn' ? '#451a03' : '#064e3b')
    : (type === 'error' ? '#fef2f2' : type === 'warn' ? '#fffbeb' : '#ecfdf5');
  const fg = isDark
    ? (type === 'error' ? '#fca5a5' : type === 'warn' ? '#fcd34d' : '#6ee7b7')
    : (type === 'error' ? '#b91c1c' : type === 'warn' ? '#b45309' : '#047857');
  const bd = isDark
    ? (type === 'error' ? '#7f1d1d' : type === 'warn' ? '#78350f' : '#065f46')
    : (type === 'error' ? '#fecaca' : type === 'warn' ? '#fde68a' : '#a7f3d0');
  el.textContent = message;
  el.style.cssText = `background:${bg};color:${fg};border:1.5px solid ${bd};padding:11px 15px;border-radius:11px;font-size:13px;font-weight:600;box-shadow:0 10px 28px rgba(0,0,0,0.22);pointer-events:auto;opacity:0;transform:translateY(12px) scale(0.98);transition:opacity 0.25s cubic-bezier(0.22,1,0.36,1),transform 0.25s cubic-bezier(0.22,1,0.36,1);`;
  stack.appendChild(el);
  requestAnimationFrame(() => {
    el.style.opacity = '1';
    el.style.transform = 'translateY(0) scale(1)';
  });
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(8px) scale(0.98)';
    setTimeout(() => el.remove(), 260);
  }, 3200);
}

function createInitialDemoStore() {
  const now = new Date().toISOString();
  return {
    profiles: [
      {
        id: 'teacher-1',
        full_name: 'Соколов Алексей Петрович',
        course: 'Преподаватель',
        class_unit: 'Кафедра аэродинамики',
        email: 'teacher@aero.edu',
        password: 'demo',
        role: 'teacher',
        status: 'approved',
        created_at: now
      },
      {
        id: 'cadet-1',
        full_name: 'Иванов Иван Сергеевич',
        course: '2 курс',
        class_unit: '211',
        email: 'ivanov@aero.edu',
        password: 'demo',
        role: 'cadet',
        status: 'approved',
        created_at: now
      },
      {
        id: 'cadet-2',
        full_name: 'Петров Дмитрий Андреевич',
        course: '2 курс',
        class_unit: '211',
        email: 'petrov@aero.edu',
        password: 'demo',
        role: 'cadet',
        status: 'approved',
        created_at: now
      },
      {
        id: 'cadet-3',
        full_name: 'Сидорова Анна Викторовна',
        course: '2 курс',
        class_unit: '212',
        email: 'sidorova@aero.edu',
        password: 'demo',
        role: 'cadet',
        status: 'pending',
        created_at: now
      }
    ],
    topic_progress: [
      { user_id: 'cadet-1', topic_id: 1, completed: true, updated_at: now },
      { user_id: 'cadet-1', topic_id: 2, completed: true, updated_at: now }
    ],
    assignments: [
      {
        id: 'test-aero-1',
        kind: 'test',
        subject: 'Аэродинамика',
        title: 'Сверхзвуковой поток и конус Маха',
        variant: 'Вариант 1',
        description: 'Базовый тест по сжимаемости воздуха, конусу Маха и волновому кризису.',
        target_type: 'all',
        target_value: '',
        due_date: '',
        media_type: 'none',
        media_url: '',
        created_by: 'teacher-1',
        created_at: now,
        questions: [
          {
            id: 'q1',
            type: 'single',
            text: 'Чему равен синус угла Маха μ в сверхзвуковом потоке?',
            options: ['sin μ = 1 / M', 'sin μ = M', 'sin μ = √(1 − M²)'],
            correct: [0],
            media_type: 'none',
            media_url: ''
          },
          {
            id: 'q2',
            type: 'single',
            text: 'Каким становится поток непосредственно за прямым скачком уплотнения?',
            options: ['Всегда дозвуковым (M₂ < 1)', 'Сверхзвуковым', 'Не изменяется'],
            correct: [0],
            media_type: 'none',
            media_url: ''
          },
          {
            id: 'q3',
            type: 'text',
            text: 'Объясните своими словами, для чего на сверхзвуковых воздухозаборниках дробят прямой скачок уплотнения на систему косых скачков.',
            options: [],
            correct: [],
            media_type: 'none',
            media_url: ''
          }
        ]
      },
      {
        id: 'test-inf-1',
        kind: 'test',
        subject: 'Информатика',
        title: 'Системы счисления и алгоритмы',
        variant: 'Вариант 1',
        description: 'Проверка знаний по двоичной системе и логическим операциям.',
        target_type: 'all',
        target_value: '',
        due_date: '',
        media_type: 'none',
        media_url: '',
        created_by: 'teacher-1',
        created_at: now,
        questions: [
          {
            id: 'q1',
            type: 'single',
            text: 'Чему равно число 13 в двоичной системе счисления?',
            options: ['1101', '1011', '1110'],
            correct: [0],
            media_type: 'none',
            media_url: ''
          },
          {
            id: 'q2',
            type: 'multi',
            text: 'Выберите базовые логические операции:',
            options: ['И (AND)', 'ИЛИ (OR)', 'НЕ (NOT)', 'Деление с остатком'],
            correct: [0, 1, 2],
            media_type: 'none',
            media_url: ''
          }
        ]
      },
      {
        id: 'test-graf-1',
        kind: 'test',
        subject: 'Инженерная графика',
        title: 'Ортогональные проекции и разрезы',
        variant: 'Вариант 1',
        description: 'Тест с ручным графическим заданием (прикрепить фото чертежа).',
        target_type: 'all',
        target_value: '',
        due_date: '',
        media_type: 'none',
        media_url: '',
        created_by: 'teacher-1',
        created_at: now,
        questions: [
          {
            id: 'q1',
            type: 'single',
            text: 'Как обозначается на чертеже вид сверху согласно ГОСТ?',
            options: ['Располагается под главным видом', 'Располагается справа от главного вида', 'Располагается над главным видом'],
            correct: [0],
            media_type: 'none',
            media_url: ''
          },
          {
            id: 'q2',
            type: 'photo',
            text: 'Выполните от руки эскиз профильного разреза втулки на листе А4 и прикрепите фотографию работы.',
            options: [],
            correct: [],
            media_type: 'none',
            media_url: ''
          }
        ]
      },
      {
        id: 'test-math-1',
        kind: 'test',
        subject: 'Математика',
        title: 'Производная и интеграл в динамике',
        variant: 'Вариант 1',
        description: 'Дифференциальное и интегральное исчисление.',
        target_type: 'all',
        target_value: '',
        due_date: '',
        media_type: 'none',
        media_url: '',
        created_by: 'teacher-1',
        created_at: now,
        questions: [
          {
            id: 'q1',
            type: 'single',
            text: 'Чему равна производная функции f(x) = sin(2x)?',
            options: ['2·cos(2x)', 'cos(2x)', '−2·cos(2x)'],
            correct: [0],
            media_type: 'none',
            media_url: ''
          }
        ]
      },
      {
        id: 'hw-211-1',
        kind: 'homework',
        subject: 'Аэродинамика',
        title: 'Построение кривых Жуковского Pп(V) и Pрасп(V)',
        variant: 'Группа 211',
        description: 'На миллиметровой бумаге или в тетради построить кривые потребной и располагаемой тяги для B737-800 на эшелоне FL360, отметить Vнв, Vэк, Vmax, I и II режимы. Прикрепить фото работы.',
        target_type: 'class_unit',
        target_value: '211',
        due_date: '2026-12-25',
        media_type: 'none',
        media_url: '',
        created_by: 'teacher-1',
        created_at: now,
        questions: []
      }
    ],
    submissions: [
      {
        id: 'sub-demo-1',
        assignment_id: 'test-math-1',
        user_id: 'cadet-2',
        answers: [{ question: 'Чему равна производная функции f(x) = sin(2x)?', type: 'single', chosen: [0] }],
        attachment_url: '',
        auto_score: 1,
        auto_total: 1,
        status: 'graded',
        grade: 5,
        teacher_comment: 'Отлично!',
        submitted_at: now,
        graded_at: now
      }
    ]
  };
}

export function getDemoStore() {
  try {
    const raw = localStorage.getItem(DEMO_STORE_KEY);
    if (!raw) {
      const init = createInitialDemoStore();
      localStorage.setItem(DEMO_STORE_KEY, JSON.stringify(init));
      return init;
    }
    return JSON.parse(raw);
  } catch {
    const init = createInitialDemoStore();
    return init;
  }
}

export function saveDemoStore(store) {
  try {
    localStorage.setItem(DEMO_STORE_KEY, JSON.stringify(store));
    return true;
  } catch (err) {
    showToast('Превышен лимит локального хранилища браузера. Удалите старые медиафайлы или подключите Supabase.', 'error');
    return false;
  }
}

export function getDemoSessionUser() {
  try {
    const raw = localStorage.getItem(DEMO_SESSION_KEY);
    if (!raw) return null;
    const { id } = JSON.parse(raw);
    const store = getDemoStore();
    return store.profiles.find(p => p.id === id) || null;
  } catch {
    return null;
  }
}

export function setDemoSessionUser(userId) {
  if (!userId) {
    localStorage.removeItem(DEMO_SESSION_KEY);
  } else {
    localStorage.setItem(DEMO_SESSION_KEY, JSON.stringify({ id: userId }));
  }
}

export function assignmentMatchesCadet(assignment, profile) {
  if (!assignment || assignment.kind === 'group_registry' || assignment.kind === 'system_config') return false;
  if (assignment.target_type === 'all') return true;
  if (assignment.target_type === 'class_unit') {
    const unit = String(profile.class_unit || '').trim().toLowerCase();
    const targets = String(assignment.target_value || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
    return targets.includes(unit);
  }
  if (assignment.target_type === 'cadet') {
    return assignment.target_value === profile.id;
  }
  return false;
}

export function getTestQuestions(assignment) {
  const raw = Array.isArray(assignment?.questions) ? assignment.questions : [];
  return raw.filter(q => !q._meta);
}

export function getTestSettings(assignment) {
  const raw = Array.isArray(assignment?.questions) ? assignment.questions : [];
  const meta = raw.find(q => q._meta);
  const rawMax = meta?.max_attempts;
  return {
    time_limit: Number(meta?.time_limit || 0),
    shuffle: Boolean(meta?.shuffle),
    max_attempts: rawMax === undefined || rawMax === null ? 1 : Number(rawMax)
  };
}

export function packTestQuestions(questions, settings = {}) {
  const clean = (questions || []).filter(q => !q._meta);
  const timeLimit = Number(settings.time_limit || 0);
  const shuffle = Boolean(settings.shuffle);
  const maxAttempts = settings.max_attempts === undefined ? 1 : Number(settings.max_attempts);
  if (timeLimit > 0 || shuffle || maxAttempts !== 1) {
    return [{ _meta: true, time_limit: timeLimit, shuffle, max_attempts: maxAttempts }, ...clean];
  }
  return clean;
}

export function getHomeworkSettings(hw) {
  const raw = Array.isArray(hw?.questions) ? hw.questions : [];
  const meta = raw.find(q => q._hw_meta);
  if (!meta) return { allow_photo: true };
  return { allow_photo: Boolean(meta.allow_photo) };
}

export function packHomeworkSettings(settings = {}) {
  return [{ _hw_meta: true, allow_photo: Boolean(settings.allow_photo) }];
}

export function downloadCsv(filename, rows) {
  const escapeCell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = '\uFEFF' + rows.map(r => r.map(escapeCell).join(';')).join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
