#!/usr/bin/env node
/**
 * OpenCET 开源发布自动化门禁审计脚本：
 * 1. 全仓个人隐私敏感词扫描（必须 0 命中）；
 * 2. node --check 全部 JS 文件语法校验；
 * 3. 零外网 CDN 资源、无 type="module"、API Key 隔离审计；
 * 4. 五大阶段 100% 双语非空结构完整性断言；
 * 5. js/data.js 全站非基础英文词汇 100.00% 命中 CET_GLOSSARY 离线词典。
 */

'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { execFileSync } = require('child_process');

const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_PATH = path.join(ROOT_DIR, 'js', 'data.js');
const APP_PATH = path.join(ROOT_DIR, 'js', 'app.js');
const HTML_PATH = path.join(ROOT_DIR, 'index.html');
const CSS_PATH = path.join(ROOT_DIR, 'css', 'styles.css');
const BRIDGE_PATH = path.join(ROOT_DIR, 'scripts', 'dsh_bridge_server.js');
const AUDIT_PATH = __filename;

function collectRepoFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === '.git' || entry.name === 'node_modules') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) collectRepoFiles(full, out);
    else if (/\.(html|css|js|py|md|json|txt|yml|yaml)$/i.test(entry.name)) out.push(full);
  }
  return out;
}

// 1. 绝对零个人隐私红线扫描
console.log('=== 1. 全仓绝对零个人隐私红线扫描 ===');
const PRIVACY_REGEX = /(黎梓雯|梓雯|女朋友|女友|男朋友|男友|宝贝|贴士|申博|博士|考博|导师|组会|实验室|仪器间|离心|核磁|光催化|化材|杭高院|2026-12-12|12月12日|12月10日|周四|周五|周六|360\+|444)/g;
const allFiles = collectRepoFiles(ROOT_DIR);
const privacyHits = [];

for (const fp of allFiles) {
  if (path.resolve(fp) === path.resolve(AUDIT_PATH)) continue;
  const content = fs.readFileSync(fp, 'utf8');
  const matches = content.match(PRIVACY_REGEX);
  if (matches && matches.length > 0) {
    privacyHits.push({ file: path.relative(ROOT_DIR, fp), matches: Array.from(new Set(matches)) });
  }
}
if (privacyHits.length > 0) {
  console.error('FAIL: 检测到个人隐私敏感词命中：', JSON.stringify(privacyHits, null, 2));
  process.exit(1);
}
console.log(`PASS: 扫描 ${allFiles.length} 个仓库文件，个人隐私敏感词 0 命中。\n`);

// 2. JS 语法检查
console.log('=== 2. JS 语法检查 (node --check) ===');
for (const jsFile of [DATA_PATH, APP_PATH, BRIDGE_PATH, AUDIT_PATH]) {
  execFileSync(process.execPath, ['--check', jsFile], { stdio: 'inherit' });
}
console.log('PASS: 全部 JS 文件语法校验通过。\n');

// 3. 零外网依赖、无 type="module"、API Key 隔离审计
console.log('=== 3. 零外网依赖与 API Key 隔离审计 ===');
const htmlSrc = fs.readFileSync(HTML_PATH, 'utf8');
const cssSrc = fs.readFileSync(CSS_PATH, 'utf8');
const dataSrc = fs.readFileSync(DATA_PATH, 'utf8');
const appSrc = fs.readFileSync(APP_PATH, 'utf8');

if (/type\s*=\s*["']module["']/i.test(htmlSrc)) {
  throw new Error('FAIL: index.html 中不允许使用 type="module"');
}
if (/<(?:script|link|img|iframe|source|video|audio)\s+[^>]*(?:src|href)=["']https?:/i.test(htmlSrc) || /@import\s+url\(["']?https?:/i.test(cssSrc) || /url\(["']?https?:/i.test(cssSrc)) {
  throw new Error('FAIL: 检测到外链 CDN script/link/img/@import 资源，必须保持零外网依赖');
}
if (/https?:\/\//i.test(cssSrc) || /https?:\/\//i.test(dataSrc)) {
  throw new Error('FAIL: css/styles.css 或 js/data.js 中存在外网 URL');
}

const allowedUrls = new Set([
  'https://chat.deepseek.com/',
  'https://api.deepseek.com/chat/completions',
  'http://127.0.0.1:3000/api/workbench-v2',
  'http://127.0.0.1:8097'
]);
const allowedAppPrefixes = [
  'https://dict.youdao.com/dictvoice'
];
for (const [label, src] of [['index.html', htmlSrc], ['js/app.js', appSrc]]) {
  const urlMatches = src.match(/https?:\/\/[^\s'"`<>)]+/gi) || [];
  for (const u of urlMatches) {
    const allowedPrefix = label === 'js/app.js' && allowedAppPrefixes.some((p) => u.startsWith(p));
    if (!allowedUrls.has(u) && !allowedPrefix) {
      throw new Error(`FAIL: ${label} 检测到未授权的 URL: ${u}`);
    }
  }
}

if (!appSrc.includes("'opcet_guide_v1'") || !appSrc.includes("'opcet_ai_key_only'")) {
  throw new Error('FAIL: 必须使用 opcet_guide_v1 与独立的 opcet_ai_key_only 存储键');
}
// 确认 encodeCompactState / writeToCookie / exportProgressHtml 绝不读取或写入 API Key
const encodeBody = appSrc.slice(appSrc.indexOf('function encodeCompactState'), appSrc.indexOf('function decodeCompactState'));
if (/API_KEY_STORAGE_KEY|readStoredApiKey|opcet_ai_key_only|apiKey/i.test(encodeBody)) {
  throw new Error('FAIL: encodeCompactState 绝对不允许包含 API Key');
}
const exportBody = appSrc.slice(appSrc.indexOf('function exportProgressHtml'), appSrc.indexOf('function readStoredApiKey'));
if (!exportBody.includes('delete safeState.apiKey') || !exportBody.includes("keyInputClone.setAttribute('value', '')")) {
  throw new Error('FAIL: exportProgressHtml 必须显式剥离 apiKey 与输入框值');
}
console.log('PASS: 零外网 CDN、无 type="module"、API Key 严格隔离于 opcet_ai_key_only。\n');

// 4. 五大阶段 100% 中英双语完整性断言
console.log('=== 4. 五大阶段 100% 中英双语完整性断言 ===');
const sandbox = { window: {} };
sandbox.global = sandbox.window;
vm.runInNewContext(dataSrc, sandbox);
const DATA = sandbox.window.OPENCET_DATA;
const GLOSSARY = sandbox.window.CET_GLOSSARY;
const LEMMA_MAP = sandbox.window.CET_LEMMA_MAP;

function assertNonEmptyStr(val, ctx) {
  if (typeof val !== 'string' || val.trim().length === 0) {
    throw new Error(`FAIL: 缺失或为空的字符串 -> ${ctx}`);
  }
}
function assertHasChinese(val, ctx) {
  assertNonEmptyStr(val, ctx);
  if (!/[\u4e00-\u9fff]/.test(val)) {
    throw new Error(`FAIL: 缺少中文翻译 -> ${ctx} (值: ${val})`);
  }
}
function assertDrill(dr, ctx) {
  if (dr.passageEn) {
    assertNonEmptyStr(dr.passageEn, `${ctx}.passageEn`);
    assertHasChinese(dr.passageZh, `${ctx}.passageZh`);
  } else {
    assertNonEmptyStr(dr.audioCueEn, `${ctx}.audioCueEn`);
    assertHasChinese(dr.audioCueZh, `${ctx}.audioCueZh`);
  }
  assertNonEmptyStr(dr.questionEn, `${ctx}.questionEn`);
  assertHasChinese(dr.questionZh, `${ctx}.questionZh`);
  if (!Array.isArray(dr.options) || dr.options.length !== 4) throw new Error(`FAIL: ${ctx} 必须有 4 个选项`);
  dr.options.forEach((o, i) => {
    assertNonEmptyStr(o.en, `${ctx}.opt[${i}].en`);
    assertHasChinese(o.zh, `${ctx}.opt[${i}].zh`);
  });
  assertHasChinese(dr.explanation, `${ctx}.explanation`);
}

// Stage 1
const s1 = DATA.stage1;
if (s1.sec1A.polysemyWords.length !== 16) throw new Error('FAIL: 阶段1熟词僻义必须为 16 个');
s1.sec1A.polysemyWords.forEach((w) => {
  ['word', 'phonetic', 'pos', 'commonMeaning', 'examMeaning', 'zh', 'usage', 'exampleEn', 'exampleZh'].forEach((k) => assertNonEmptyStr(w[k], `16词[${w.word}].${k}`));
  assertHasChinese(w.exampleZh, `16词[${w.word}].exampleZh`);
});
if (s1.sec1B.sentences.length !== 3) throw new Error('FAIL: 阶段1长难句必须为 3 句');
s1.sec1B.sentences.forEach((sn) => {
  assertNonEmptyStr(sn.en, `长难句[${sn.id}].en`);
  assertHasChinese(sn.zh, `长难句[${sn.id}].zh`);
});
if (s1.sec1B.drills.length !== 2) throw new Error('FAIL: 阶段1实战题必须为 2 道');
s1.sec1B.drills.forEach((d) => assertDrill(d, `stage1[${d.id}]`));
assertNonEmptyStr(s1.sec1C.sampleScript.en, '影子跟读.en');
assertHasChinese(s1.sec1C.sampleScript.zh, '影子跟读.zh');

// Stage 2
const s2 = DATA.stage2;
if (s2.sec2A.rules.length !== 4 || s2.sec2A.drills.length !== 2) throw new Error('FAIL: 阶段2阅读规则/实战数量不符');
s2.sec2A.rules.forEach((r, i) => r.lines.forEach((ln, j) => {
  assertNonEmptyStr(ln.en, `2-1规则[${i}][${j}].en`);
  assertHasChinese(ln.zh, `2-1规则[${i}][${j}].zh`);
}));
s2.sec2A.drills.forEach((d) => assertDrill(d, `stage2[${d.id}]`));
s2.sec2B.signalGroups.forEach((g) => g.items.forEach((it) => {
  assertNonEmptyStr(it.en, '听力信号.en');
  assertHasChinese(it.zh, '听力信号.zh');
}));
s2.sec2D.patterns.forEach((pt, i) => {
  assertNonEmptyStr(pt.en, `2-4句法[${i}].en`);
  assertHasChinese(pt.zh, `2-4句法[${i}].zh`);
});

// Stage 3
const s3 = DATA.stage3;
if (s3.sec3B.paragraphs.length !== 3 || s3.sec3B.questions.length !== 2) throw new Error('FAIL: 阶段3段落匹配数量不符');
s3.sec3B.paragraphs.forEach((p, i) => { assertNonEmptyStr(p.en, `匹配段[${i}].en`); assertHasChinese(p.zh, `匹配段[${i}].zh`); });
s3.sec3B.questions.forEach((q, i) => { assertNonEmptyStr(q.en, `匹配题[${i}].en`); assertHasChinese(q.zh, `匹配题[${i}].zh`); });
if (s3.sec3C.drills.length !== 2) throw new Error('FAIL: 阶段3设坑诊断必须为 2 题');
s3.sec3C.drills.forEach((d) => assertDrill(d, `stage3[${d.id}]`));
if (s3.sec3D.transDrills.length !== 3) throw new Error('FAIL: 阶段3长句三层拆干必须为 3 题');
s3.sec3D.transDrills.forEach((td) => {
  assertHasChinese(td.sourceZh, `拆干[${td.id}].sourceZh`);
  assertNonEmptyStr(td.layer2PlainEn, `拆干[${td.id}].plainEn`);
  assertHasChinese(td.layer2PlainZh, `拆干[${td.id}].plainZh`);
  assertNonEmptyStr(td.layer3HighEn, `拆干[${td.id}].highEn`);
  assertHasChinese(td.layer3HighZh, `拆干[${td.id}].highZh`);
});

// 10 组替换卡
const allReps = [...s2.sec2C.replacementsPart1, ...s3.sec3D.replacementsPart2];
if (allReps.length !== 10) throw new Error(`FAIL: 整块替换卡应为 10 组，实际 ${allReps.length}`);
allReps.forEach((r) => {
  ['minefield', 'plainEn', 'plainZh', 'wrongEn', 'wrongReason', 'highEn', 'highZh', 'highFormula', 'lowEn', 'lowZh', 'lowFormula'].forEach((k) => {
    assertNonEmptyStr(r[k], `替换卡[${r.id}].${k}`);
  });
  ['minefield', 'plainZh', 'wrongReason', 'highZh', 'lowZh'].forEach((k) => assertHasChinese(r[k], `替换卡[${r.id}].${k}`));
});

// Stage 4
const s4 = DATA.stage4;
const allSk = s4.sec4B.skeletonGroups.flatMap((g) => g.items);
if (allSk.length !== 7) throw new Error(`FAIL: 写作骨架应为 7 句，实际 ${allSk.length}`);
allSk.forEach((sk, i) => {
  assertNonEmptyStr(sk.highEn, `骨架[${i + 1}].highEn`);
  assertNonEmptyStr(sk.lowEn, `骨架[${i + 1}].lowEn`);
  assertHasChinese(sk.zh, `骨架[${i + 1}].zh`);
  assertHasChinese(sk.slotNote, `骨架[${i + 1}].slotNote`);
});
if (s4.sec4B.essays.length !== 3) throw new Error('FAIL: 范文必须为 3 篇');
s4.sec4B.essays.forEach((es) => {
  assertNonEmptyStr(es.promptEn, `范文[${es.id}].promptEn`);
  assertHasChinese(es.promptZh, `范文[${es.id}].promptZh`);
  if (es.sentences.length !== 7) throw new Error(`FAIL: 范文[${es.id}] 必须为 7 句`);
  es.sentences.forEach((s, si) => { assertNonEmptyStr(s.en, `范文[${es.id}]句${si + 1}.en`); assertHasChinese(s.zh, `范文[${es.id}]句${si + 1}.zh`); });
});
const all45 = [...s4.sec4C.attitudeWords, ...s4.sec4C.logicWords, ...s4.sec4C.writingWords];
if (all45.length !== 45) throw new Error(`FAIL: 生死高频词应为 45 个，实际 ${all45.length}`);
all45.forEach((w) => {
  ['word', 'phonetic', 'pos', 'zh', 'usage', 'exampleEn', 'exampleZh'].forEach((k) => assertNonEmptyStr(w[k], `45词[${w.word}].${k}`));
  assertHasChinese(w.exampleZh, `45词[${w.word}].exampleZh`);
});
if (s4.sec4D.hardVsPlain.length !== 10 || s4.sec4D.chinaChunks.length !== 12) {
  throw new Error('FAIL: 阶段4翻译对比必须为 10 组、中国词块必须为 12 个');
}
s4.sec4D.hardVsPlain.forEach((row, i) => {
  assertNonEmptyStr(row.hardEn, `翻译对比[${i}].hardEn`);
  assertHasChinese(row.hardZh, `翻译对比[${i}].hardZh`);
  assertNonEmptyStr(row.plainEn, `翻译对比[${i}].plainEn`);
  assertHasChinese(row.plainZh, `翻译对比[${i}].plainZh`);
});

// Stage 5
const s5 = DATA.stage5;
if (s5.sec5A.drills.length !== 2) throw new Error('FAIL: 阶段5听力预判题必须为 2 题');
s5.sec5A.drills.forEach((d) => assertDrill(d, `stage5[${d.id}]`));
if (s5.sec5C.feynman.length !== 6) throw new Error('FAIL: 费曼自检必须为 6 问');

Object.keys(GLOSSARY).forEach((k) => {
  const g = GLOSSARY[k];
  assertNonEmptyStr(g.phonetic, `CET_GLOSSARY[${k}].phonetic`);
  assertNonEmptyStr(g.pos, `CET_GLOSSARY[${k}].pos`);
  assertHasChinese(g.zh, `CET_GLOSSARY[${k}].zh`);
  assertHasChinese(g.usage, `CET_GLOSSARY[${k}].usage`);
});
console.log(`PASS: 五大阶段双语与结构完整性断言全部通过（16熟词僻义 + 45核心词 + 10组替换 + 7句骨架 + 3篇范文 + 10道实战题 + ${Object.keys(GLOSSARY).length} 词典词条）。\n`);

// 5. 全站非基础英文词汇 100.00% 离线词典覆盖率审计
console.log('=== 5. 全站非基础英文词汇 100.00% 离线词典覆盖率审计 ===');
const BASIC_WORDS = new Set([
  'the', 'a', 'an', 'is', 'are', 'was', 'were', 'be', 'been', 'being', 'am',
  'do', 'does', 'did', 'done', 'doing', 'have', 'has', 'had', 'having',
  'can', 'could', 'will', 'would', 'shall', 'should', 'may', 'might', 'must',
  'i', 'you', 'he', 'she', 'it', 'we', 'they', 'me', 'him', 'her', 'us', 'them',
  'my', 'your', 'his', 'its', 'our', 'their', 'mine', 'yours', 'ours', 'theirs',
  'this', 'that', 'these', 'those', 'who', 'whom', 'whose', 'which', 'what', 'where', 'when', 'why', 'how',
  'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by', 'from', 'as', 'into', 'onto', 'about', 'over', 'under',
  'after', 'before', 'between', 'through', 'during', 'without', 'within', 'up', 'down', 'out', 'off', 'away',
  'and', 'or', 'but', 'if', 'while', 'because', 'so', 'than', 'then', 'yet', 'nor', 'both', 'either', 'neither',
  'not', 'no', 'yes', 'all', 'any', 'some', 'many', 'much', 'more', 'most', 'few', 'little', 'less', 'least',
  'each', 'every', 'other', 'another', 'such', 'own', 'same', 'one', 'two', 'three', 'four', 'five', 'six',
  'seven', 'eight', 'nine', 'ten', 'first', 'second', 'third', 'last', 'next', 'new', 'old', 'good', 'bad',
  'big', 'small', 'high', 'low', 'long', 'short', 'great', 'hard', 'easy', 'right', 'wrong', 'true', 'false',
  'very', 'too', 'also', 'just', 'only', 'even', 'still', 'here', 'there', 'now', 'ever', 'never', 'always',
  'often', 'sometimes', 'usually', 'well', 'best', 'better', 'worse', 'worst', 'people', 'person', 'time', 'times',
  'day', 'days', 'year', 'years', 'way', 'ways', 'work', 'works', 'working', 'make', 'makes', 'making', 'made',
  'take', 'takes', 'taking', 'took', 'taken', 'get', 'gets', 'getting', 'got', 'give', 'gives', 'giving', 'gave', 'given',
  'go', 'goes', 'going', 'went', 'gone', 'come', 'comes', 'coming', 'came', 'see', 'sees', 'seeing', 'saw', 'seen',
  'know', 'knows', 'knowing', 'knew', 'known', 'think', 'thinks', 'thinking', 'thought', 'say', 'says', 'saying', 'said',
  'tell', 'tells', 'telling', 'told', 'ask', 'asks', 'asking', 'asked', 'use', 'uses', 'using', 'used', 'find', 'finds',
  'finding', 'found', 'want', 'wants', 'wanted', 'need', 'needs', 'needed', 'try', 'tries', 'trying', 'tried',
  'help', 'helps', 'helping', 'helped', 'feel', 'feels', 'feeling', 'felt', 'become', 'becomes', 'becoming', 'became',
  'keep', 'keeps', 'keeping', 'kept', 'let', 'lets', 'put', 'puts', 'show', 'shows', 'showing', 'shown', 'seem', 'seems',
  'seemed', 'look', 'looks', 'looking', 'looked', 'able', 'again', 'around', 'back', 'call', 'called', 'early',
  'enough', 'far', 'hand', 'hands', 'home', 'kind', 'late', 'later', 'life', 'like', 'live', 'living', 'lot', 'lots',
  'mean', 'means', 'might', 'name', 'near', 'number', 'once', 'open', 'order', 'part', 'parts', 'place', 'point',
  'points', 'real', 'really', 'room', 'run', 'set', 'sets', 'several', 'side', 'since', 'something', 'someone', 'soon',
  'start', 'state', 'thing', 'things', 'though', 'today', 'together', 'toward', 'towards', 'until', 'upon', 'water',
  'word', 'words', 'world', 'write', 'young', 'ai', 'cet', 'ing', 'ly', 'ed', 'es', 'er', 'est', 'sb', 'sth', 'vs', 'min',
  'per', 'se', 've', 'adj', 'adv', 'conj', 'prep', 'modal', 'pref', 'num', 'pron', 'direction', 'directions', 'section',
  'audio', 'cue', 'en', 'zh', 'op', 'cet4', 'cet6', 'opencet', 'step', 'speaker', 'lecturer', 'text', 'trap', 'option',
  'original', 'correct', 'mm'
]);

function resolveLemma(word) {
  const w = word.toLowerCase();
  if (GLOSSARY[w]) return w;
  if (LEMMA_MAP[w] && GLOSSARY[LEMMA_MAP[w]]) return LEMMA_MAP[w];
  const candidates = [];
  if (w.length > 4 && w.slice(-3) === 'ies') candidates.push(w.slice(0, -3) + 'y');
  if (w.length > 3 && w.slice(-2) === 'es') candidates.push(w.slice(0, -2), w.slice(0, -1));
  if (w.length > 2 && w.slice(-1) === 's') candidates.push(w.slice(0, -1));
  if (w.length > 4 && w.slice(-3) === 'ied') candidates.push(w.slice(0, -3) + 'y');
  if (w.length > 3 && w.slice(-2) === 'ed') {
    candidates.push(w.slice(0, -2), w.slice(0, -1));
    if (w.length > 4 && w.charAt(w.length - 3) === w.charAt(w.length - 4)) candidates.push(w.slice(0, -3));
  }
  if (w.length > 4 && w.slice(-3) === 'ing') {
    candidates.push(w.slice(0, -3), w.slice(0, -3) + 'e');
    if (w.length > 5 && w.charAt(w.length - 4) === w.charAt(w.length - 5)) candidates.push(w.slice(0, -4));
  }
  if (w.length > 3 && w.slice(-2) === 'ly') {
    candidates.push(w.slice(0, -2));
    if (w.slice(-3) === 'ily') candidates.push(w.slice(0, -3) + 'y');
  }
  if (w.length > 3 && w.slice(-2) === 'er') candidates.push(w.slice(0, -2), w.slice(0, -1));
  if (w.length > 4 && w.slice(-3) === 'est') candidates.push(w.slice(0, -3), w.slice(0, -2));
  for (const c of candidates) {
    if (GLOSSARY[c]) return c;
  }
  return null;
}

const collectedWords = new Set();
function walkStrings(node, pathKey = '') {
  if (typeof node === 'string') {
    if (/(^|\.)(id|phonetic|pos|tag|time|category|suffixes)$/.test(pathKey)) return;
    const matches = node.match(/[A-Za-z]+/g) || [];
    for (const m of matches) {
      const lw = m.toLowerCase();
      if (lw.length >= 2) collectedWords.add(lw);
    }
    return;
  }
  if (Array.isArray(node)) node.forEach((item, i) => walkStrings(item, `${pathKey}[${i}]`));
  else if (node && typeof node === 'object') Object.keys(node).forEach((k) => walkStrings(node[k], pathKey ? `${pathKey}.${k}` : k));
}
walkStrings(DATA);

const targetWords = [];
const missingWords = [];
for (const w of collectedWords) {
  if (BASIC_WORDS.has(w)) continue;
  targetWords.push(w);
  if (!resolveLemma(w)) missingWords.push(w);
}

const coveredCount = targetWords.length - missingWords.length;
const coveragePct = targetWords.length === 0 ? 100 : (coveredCount / targetWords.length) * 100;
console.log(`扫描到去重非基础英文词总数: ${targetWords.length}`);
console.log(`命中 CET_GLOSSARY 词数: ${coveredCount}`);
console.log(`覆盖率: ${coveragePct.toFixed(2)}%`);
console.log(`缺失词数: ${missingWords.length}`);

if (missingWords.length > 0) {
  console.error('缺失词汇:', missingWords.sort().join(', '));
  process.exit(1);
}
console.log('PASS: 全站非基础英文词汇 100.00% 覆盖（0 缺失）！\n');

// 6. 练习译文默认隐藏、旧缓存迁移与双引擎真人发音渲染断言
console.log('=== 6. 练习译文默认隐藏与双引擎真人发音断言 ===');
for (const reqId of ['vocabSpeakUsBtn', 'vocabSpeakUkBtn', 'vocabAutoSpeakBtn', 'vocabSpeakContextBtn']) {
  if (!htmlSrc.includes(`id="${reqId}"`)) {
    throw new Error(`FAIL: index.html 缺少发音控件 #${reqId}`);
  }
}
if (!htmlSrc.includes('练习译文：默认隐藏')) {
  throw new Error('FAIL: index.html 顶栏按钮默认文案必须为 "练习译文：默认隐藏"');
}
if (!appSrc.includes('drillTransDefaultV2: true') || !appSrc.includes('revealedDrills: {}')) {
  throw new Error('FAIL: js/app.js 缺少 drillTransDefaultV2 / revealedDrills 默认配置');
}
if (!appSrc.includes('function playWordAudio(') || !appSrc.includes('https://dict.youdao.com/dictvoice?audio=') || !appSrc.includes('speechSynthesis')) {
  throw new Error('FAIL: js/app.js 缺少双引擎 playWordAudio 实现');
}

// 在模拟 DOM 沙盒中验证：1）旧缓存迁移；2）默认隐藏练习译文；3）发音按钮渲染
const els = {};
const htmlIds = [...htmlSrc.matchAll(/id="([^"]+)"/g)].map((m) => m[1]);
function makeMockEl(id) {
  return {
    id,
    innerHTML: '',
    textContent: '',
    value: '',
    hidden: false,
    style: {},
    attributes: {},
    classList: {
      set: new Set(),
      add(c) { this.set.add(c); },
      remove(c) { this.set.delete(c); },
      toggle(c, f) {
        if (f === undefined) {
          if (this.set.has(c)) { this.set.delete(c); return false; }
          this.set.add(c); return true;
        }
        if (f) this.set.add(c); else this.set.delete(c);
        return !!f;
      },
      contains(c) { return this.set.has(c); }
    },
    setAttribute(k, v) { this.attributes[k] = String(v); },
    getAttribute(k) { return this.attributes[k] || null; },
    addEventListener() {},
    querySelectorAll() { return []; },
    querySelector() { return null; },
    closest() { return null; },
    getBoundingClientRect() { return { top: 0, height: 48 }; },
    scrollTop: 0,
    scrollHeight: 0,
    offsetWidth: 100
  };
}
htmlIds.forEach((id) => { els[id] = makeMockEl(id); });

// 模拟缺少 drillTransDefaultV2 的旧缓存（原本 showDrillTrans: true）
const legacyState = {
  activeStage: 1,
  showDrillTrans: true,
  masteredWords: { p1: true },
  completedSections: { 'sec-1a': true }
};
const lsMockStore = {
  opcet_guide_v1: JSON.stringify(legacyState),
  opcet_ai_key_only: 'sk-audit-isolated-key'
};
const docMock = {
  readyState: 'complete',
  cookie: '',
  hidden: false,
  documentElement: makeMockEl('html'),
  body: makeMockEl('body'),
  getElementById(id) { return els[id] || null; },
  querySelector(sel) { return sel.startsWith('#') ? (els[sel.slice(1)] || null) : null; },
  querySelectorAll() { return []; },
  addEventListener() {},
  createElement(tag) { return makeMockEl(tag); }
};
const winMock = {
  document: docMock,
  location: { protocol: 'http:', origin: 'http://127.0.0.1:8097', pathname: '/', hash: '' },
  history: { replaceState(_a, _b, url) { winMock.location.hash = url; } },
  navigator: { userAgent: 'Mozilla/5.0' },
  localStorage: {
    getItem(k) { return Object.prototype.hasOwnProperty.call(lsMockStore, k) ? lsMockStore[k] : null; },
    setItem(k, v) { lsMockStore[k] = String(v); },
    removeItem(k) { delete lsMockStore[k]; }
  },
  innerWidth: 1200,
  scrollY: 0, pageYOffset: 0, scrollX: 0, pageXOffset: 0,
  scrollTo() {},
  addEventListener() {},
  setTimeout: () => 1,
  clearTimeout() {},
  setInterval: () => 1,
  clearInterval() {},
  TextEncoder, TextDecoder,
  btoa: (s) => Buffer.from(s, 'binary').toString('base64'),
  atob: (s) => Buffer.from(s, 'base64').toString('binary'),
  name: ''
};
winMock.window = winMock;
winMock.global = winMock;
vm.runInNewContext(dataSrc, winMock);
vm.runInNewContext(appSrc, winMock);

const migrated = JSON.parse(lsMockStore.opcet_guide_v1);
if (migrated.drillTransDefaultV2 !== true || migrated.showDrillTrans !== false) {
  throw new Error('FAIL: 旧缓存未能迁移重置 showDrillTrans=false 并写入 drillTransDefaultV2=true');
}
if (!migrated.masteredWords || !migrated.masteredWords.p1 || !migrated.completedSections['sec-1a']) {
  throw new Error('FAIL: 旧缓存迁移时丢失了原有词汇/打卡进度');
}
if (els.btnDrillTransToggle.textContent !== '练习译文：默认隐藏') {
  throw new Error(`FAIL: 迁移后顶栏按钮文案异常: ${els.btnDrillTransToggle.textContent}`);
}
if (winMock.location.hash.includes('sk-audit-isolated-key') || lsMockStore.opcet_guide_v1.includes('sk-audit-isolated-key')) {
  throw new Error('FAIL: API Key 泄漏进状态或 URL Hash');
}
for (const stNum of [1, 2, 3, 5]) {
  const htmlOut = els[`stage-${stNum}`].innerHTML;
  if (!htmlOut.includes('is-hidden-trans') || !htmlOut.includes('data-toggle-drill-trans')) {
    throw new Error(`FAIL: stage-${stNum} 练习演练未默认隐藏译文或缺少单题展开按钮`);
  }
}
for (const stNum of [1, 4, 5]) {
  const htmlOut = els[`stage-${stNum}`].innerHTML;
  if (!htmlOut.includes('data-speak-word=')) {
    throw new Error(`FAIL: stage-${stNum} 词表缺少快捷发音按钮 [data-speak-word]`);
  }
}
console.log('PASS: 旧缓存一次性迁移、五大阶段练习译文默认隐藏、单题展开按钮与词表发音按钮渲染断言全部通过！');
