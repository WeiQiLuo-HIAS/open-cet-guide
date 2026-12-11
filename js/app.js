/* OpenCET · 四六级全周期双语通关讲义 · 交互引擎（零外网依赖 · 五通道持久化 · 原地多轮AI气泡） */
(function (global, doc) {
  'use strict';

  var STORAGE_KEY = 'opcet_guide_v1';
  var API_KEY_STORAGE_KEY = 'opcet_ai_key_only';
  var IDB_NAME = 'opcet_guide_idb';
  var IDB_STORE = 'kv';
  var IDB_KEY = 'state';
  var WIN_NAME_PREFIX = 'OPENCET_STATE:';
  var COOKIE_NAME = 'opcet_p';
  var DEFAULT_AI_ENDPOINT = 'https://api.deepseek.com/chat/completions';
  var DEFAULT_DSH_API_BASE = 'http://127.0.0.1:3000/api/workbench-v2';
  var DEEPSEEK_WEB_URL = 'https://chat.deepseek.com/';

  var SECTION_IDS = [
    'sec-1a', 'sec-1b', 'sec-1c',
    'sec-2a', 'sec-2b', 'sec-2c', 'sec-2d',
    'sec-3a', 'sec-3b', 'sec-3c', 'sec-3d',
    'sec-4a', 'sec-4b', 'sec-4c', 'sec-4d',
    'sec-5a', 'sec-5b', 'sec-5c'
  ];

  var STAGE_SECTIONS = {
    '1': ['sec-1a', 'sec-1b', 'sec-1c'],
    '2': ['sec-2a', 'sec-2b', 'sec-2c', 'sec-2d'],
    '3': ['sec-3a', 'sec-3b', 'sec-3c', 'sec-3d'],
    '4': ['sec-4a', 'sec-4b', 'sec-4c', 'sec-4d'],
    '5': ['sec-5a', 'sec-5b', 'sec-5c']
  };

  var DATA = global.OPENCET_DATA;
  var GLOSSARY = global.CET_GLOSSARY || {};
  var LEMMA_MAP = global.CET_LEMMA_MAP || {};
  var BEDTIME_TRACKS = global.BEDTIME_TRACKS || (DATA && DATA.bedtimeTracks) || [];

  var defaultState = {
    activeStage: 1,
    cetLevel: 'cet6',
    targetExamDate: '',
    completedStages: {},
    completedSections: {},
    scrollYByStage: { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 },
    lastSectionId: '',
    lastSectionLabel: '',
    openLayers: {},
    openFeynman: {},
    checkItems: {},
    theme: 'light',
    showDrillTrans: false,
    revealedDrills: {},
    revealedTranscripts: {},
    bedtimeFinished: {},
    drillTransDefaultV2: true,
    autoSpeakWord: false,
    masteredWords: {},
    hideVocabCn: false,
    hideChunkEn: false,
    skeletonSimpleOnly: false,
    vocabFilterCat: 'all',
    vocabFilterUnmastered: false,
    savedVocab: [],
    drillAnswers: {},
    activeEssayIdx: 0,
    essayDraft: '',
    wechatBannerDismissed: false,
    aiEndpoint: DEFAULT_AI_ENDPOINT,
    aiModel: 'deepseek-chat',
    dshApiBase: '',
    dshTarget: '@coordinator'
  };

  var storageWritable = checkLocalStorageWritable();
  var initSyncSource = 'default';
  var hadSyncLocalStorage = false;
  var userInteracted = false;
  var scrollTrackingReady = false;
  var scrollSaveTimer = null;
  var idbWriteTimer = null;
  var statusFlashTimer = null;

  var state = loadState();
  var currentModalLemma = null;
  var currentModalClicked = '';
  var currentModalContext = '';
  var vocabChatSessions = {};
  var drawerChatHistory = [];
  var activePollTimer = null;
  var dshBridgeDetected = false;
  var aiDrawerActiveTab = 'chat';
  var activeAudio = null;
  var activeAudioTimer = null;
  var activeSpeakBtn = null;
  var audioToastTimer = null;

  var listenAudioEl = null;
  var listenRuntime = {
    activeId: null,
    isPlaying: false,
    currentTime: 0,
    duration: 0,
    rate: 1,
    isSeeking: false
  };

  var bedtimeAudioEl = null;
  var bedtimeRuntime = {
    trackIdx: 0,
    isPlaying: false,
    currentTime: 0,
    duration: 0,
    rate: 1,
    loopMode: 'sequential',
    lyricsOpen: false,
    sleepTimerMode: '0',
    sleepRemainingSec: 0,
    sleepInterval: null,
    isSeeking: false,
    renderedLyricsTrackId: ''
  };

  function checkLocalStorageWritable() {
    try {
      var k = '__opcet_ls_test__';
      global.localStorage.setItem(k, '1');
      global.localStorage.removeItem(k);
      return true;
    } catch (_e) {
      return false;
    }
  }

  function isPlainObject(val) {
    return !!val && typeof val === 'object' && !Array.isArray(val);
  }

  function getAllCoreWordIds() {
    var ids = [];
    if (!DATA) return ids;
    if (DATA.stage1 && DATA.stage1.sec1A && Array.isArray(DATA.stage1.sec1A.polysemyWords)) {
      DATA.stage1.sec1A.polysemyWords.forEach(function (w) { ids.push(w.id); });
    }
    if (DATA.stage4 && DATA.stage4.sec4C) {
      var s4c = DATA.stage4.sec4C;
      [].concat(s4c.attitudeWords || [], s4c.logicWords || [], s4c.writingWords || []).forEach(function (w) {
        ids.push(w.id);
      });
    }
    return ids;
  }

  function getAll45WordsList() {
    if (!DATA || !DATA.stage4 || !DATA.stage4.sec4C) return [];
    var s4c = DATA.stage4.sec4C;
    return [].concat(s4c.attitudeWords || [], s4c.logicWords || [], s4c.writingWords || []);
  }

  function getSectionLabelById(secId) {
    if (!secId || !DATA) return '';
    for (var s = 1; s <= 5; s += 1) {
      var st = DATA['stage' + s];
      var toc = st && st.toc ? st.toc : [];
      for (var j = 0; j < toc.length; j += 1) {
        if (toc[j].id === secId) return toc[j].label;
      }
    }
    return '';
  }

  function normalizeState(raw) {
    var merged = JSON.parse(JSON.stringify(defaultState));
    if (!isPlainObject(raw)) return merged;

    Object.keys(defaultState).forEach(function (k) {
      if (raw[k] !== undefined) merged[k] = raw[k];
    });

    var stNum = Number(merged.activeStage);
    merged.activeStage = (stNum >= 1 && stNum <= 5) ? stNum : 1;
    merged.cetLevel = merged.cetLevel === 'cet4' ? 'cet4' : 'cet6';
    merged.targetExamDate = typeof merged.targetExamDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(merged.targetExamDate)
      ? merged.targetExamDate
      : '';

    var sy = isPlainObject(merged.scrollYByStage) ? merged.scrollYByStage : {};
    merged.scrollYByStage = {
      '1': Math.max(0, Math.round(Number(sy['1'] !== undefined ? sy['1'] : sy[1]) || 0)),
      '2': Math.max(0, Math.round(Number(sy['2'] !== undefined ? sy['2'] : sy[2]) || 0)),
      '3': Math.max(0, Math.round(Number(sy['3'] !== undefined ? sy['3'] : sy[3]) || 0)),
      '4': Math.max(0, Math.round(Number(sy['4'] !== undefined ? sy['4'] : sy[4]) || 0)),
      '5': Math.max(0, Math.round(Number(sy['5'] !== undefined ? sy['5'] : sy[5]) || 0))
    };

    merged.completedStages = isPlainObject(merged.completedStages) ? merged.completedStages : {};
    merged.completedSections = isPlainObject(merged.completedSections) ? merged.completedSections : {};
    merged.openLayers = isPlainObject(merged.openLayers) ? merged.openLayers : {};
    merged.openFeynman = isPlainObject(merged.openFeynman) ? merged.openFeynman : {};
    merged.checkItems = isPlainObject(merged.checkItems) ? merged.checkItems : {};
    merged.masteredWords = isPlainObject(merged.masteredWords) ? merged.masteredWords : {};
    merged.drillAnswers = isPlainObject(merged.drillAnswers) ? merged.drillAnswers : {};
    merged.savedVocab = Array.isArray(merged.savedVocab)
      ? merged.savedVocab.filter(function (v) { return typeof v === 'string' && v.length > 0; })
      : [];
    merged.theme = merged.theme === 'dark' ? 'dark' : 'light';
    var cleanRevealed = {};
    if (isPlainObject(merged.revealedDrills)) {
      Object.keys(merged.revealedDrills).forEach(function (rk) {
        if (merged.revealedDrills[rk] !== undefined) cleanRevealed[rk] = !!merged.revealedDrills[rk];
      });
    }
    merged.revealedDrills = cleanRevealed;
    var cleanTranscripts = {};
    if (isPlainObject(merged.revealedTranscripts)) {
      Object.keys(merged.revealedTranscripts).forEach(function (tk) {
        if (merged.revealedTranscripts[tk] !== undefined) cleanTranscripts[tk] = !!merged.revealedTranscripts[tk];
      });
    }
    merged.revealedTranscripts = cleanTranscripts;
    var cleanBedtimeDone = {};
    if (isPlainObject(merged.bedtimeFinished)) {
      Object.keys(merged.bedtimeFinished).forEach(function (bk) {
        if (merged.bedtimeFinished[bk]) cleanBedtimeDone[bk] = true;
      });
    }
    merged.bedtimeFinished = cleanBedtimeDone;
    merged.autoSpeakWord = !!merged.autoSpeakWord;
    if (isPlainObject(raw) && raw.drillTransDefaultV2 !== true) {
      merged.showDrillTrans = false;
      merged.drillTransDefaultV2 = true;
    } else {
      merged.showDrillTrans = !!merged.showDrillTrans;
      merged.drillTransDefaultV2 = true;
    }
    merged.hideVocabCn = !!merged.hideVocabCn;
    merged.hideChunkEn = !!merged.hideChunkEn;
    merged.skeletonSimpleOnly = !!merged.skeletonSimpleOnly;
    merged.vocabFilterCat = ['all', 'attitude', 'logic', 'writing'].indexOf(merged.vocabFilterCat) !== -1
      ? merged.vocabFilterCat : 'all';
    merged.vocabFilterUnmastered = !!merged.vocabFilterUnmastered;
    merged.wechatBannerDismissed = !!merged.wechatBannerDismissed;
    merged.activeEssayIdx = Number(merged.activeEssayIdx) || 0;
    merged.essayDraft = typeof merged.essayDraft === 'string' ? merged.essayDraft : '';
    merged.lastSectionId = typeof merged.lastSectionId === 'string' ? merged.lastSectionId : '';
    merged.lastSectionLabel = typeof merged.lastSectionLabel === 'string' && merged.lastSectionLabel
      ? merged.lastSectionLabel
      : getSectionLabelById(merged.lastSectionId);
    merged.aiEndpoint = typeof merged.aiEndpoint === 'string' && merged.aiEndpoint.trim()
      ? merged.aiEndpoint.trim()
      : DEFAULT_AI_ENDPOINT;
    merged.aiModel = merged.aiModel === 'deepseek-reasoner' ? 'deepseek-reasoner' : 'deepseek-chat';
    merged.dshApiBase = typeof merged.dshApiBase === 'string' ? merged.dshApiBase.trim() : '';
    merged.dshTarget = typeof merged.dshTarget === 'string' && merged.dshTarget.trim()
      ? merged.dshTarget.trim()
      : '@coordinator';

    return merged;
  }

  function countTrueKeys(obj) {
    if (!isPlainObject(obj)) return 0;
    var count = 0;
    Object.keys(obj).forEach(function (k) {
      if (obj[k]) count += 1;
    });
    return count;
  }

  function getProgressScore(st) {
    if (!isPlainObject(st)) return 0;
    var score = 0;
    score += countTrueKeys(st.completedSections) * 10;
    score += countTrueKeys(st.completedStages) * 15;
    score += countTrueKeys(st.masteredWords) * 3;
    score += countTrueKeys(st.checkItems) * 2;
    score += (Array.isArray(st.savedVocab) ? st.savedVocab.length : 0) * 3;
    score += (isPlainObject(st.drillAnswers) ? Object.keys(st.drillAnswers).length : 0) * 5;
    score += countTrueKeys(st.openLayers) * 2;
    score += countTrueKeys(st.openFeynman) * 2;
    if (st.essayDraft && st.essayDraft.trim().length > 0) score += 5;
    if (st.targetExamDate) score += 2;
    if (Number(st.activeStage) > 1) score += 2;
    if (isPlainObject(st.scrollYByStage)) {
      var curY = Number(st.scrollYByStage[String(st.activeStage || 1)]) || 0;
      if (curY > 30) score += 1;
    }
    if (st.theme === 'dark' || st.cetLevel === 'cet4' || st.showDrillTrans === false) score += 1;
    return score;
  }

  function utf8ToBase64Url(str) {
    var bytes;
    if (typeof TextEncoder !== 'undefined') {
      bytes = new TextEncoder().encode(str);
    } else {
      var bin = unescape(encodeURIComponent(str));
      bytes = [];
      for (var i = 0; i < bin.length; i += 1) bytes.push(bin.charCodeAt(i));
    }
    var binary = '';
    for (var j = 0; j < bytes.length; j += 1) binary += String.fromCharCode(bytes[j]);
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function base64UrlToUtf8(b64) {
    var padded = b64.replace(/-/g, '+').replace(/_/g, '/');
    while (padded.length % 4 !== 0) padded += '=';
    var binary = atob(padded);
    if (typeof TextDecoder !== 'undefined') {
      var bytes = new Uint8Array(binary.length);
      for (var i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
      return new TextDecoder().decode(bytes);
    }
    return decodeURIComponent(escape(binary));
  }

  function encodeCompactState(st) {
    var wordIds = getAllCoreWordIds();
    var mwIdx = [];
    for (var i = 0; i < wordIds.length; i += 1) {
      if (st.masteredWords && st.masteredWords[wordIds[i]]) mwIdx.push(i);
    }

    var csMask = 0;
    for (var s = 1; s <= 5; s += 1) {
      if (st.completedStages && st.completedStages[String(s)]) csMask |= (1 << (s - 1));
    }

    var secDoneArr = SECTION_IDS.filter(function (id) {
      return !!(st.completedSections && st.completedSections[id]);
    });

    var ckArr = Object.keys(st.checkItems || {}).filter(function (k) { return !!st.checkItems[k]; });
    var olArr = Object.keys(st.openLayers || {}).filter(function (k) { return !!st.openLayers[k]; });
    var ofArr = Object.keys(st.openFeynman || {}).filter(function (k) { return !!st.openFeynman[k]; });
    var bfArr = Object.keys(st.bedtimeFinished || {}).filter(function (k) { return !!st.bedtimeFinished[k]; });

    var sy = st.scrollYByStage || {};
    var compact = {
      st: Number(st.activeStage) || 1,
      cl: st.cetLevel === 'cet4' ? 4 : 6,
      sy: [
        Math.max(0, Math.round(Number(sy['1']) || 0)),
        Math.max(0, Math.round(Number(sy['2']) || 0)),
        Math.max(0, Math.round(Number(sy['3']) || 0)),
        Math.max(0, Math.round(Number(sy['4']) || 0)),
        Math.max(0, Math.round(Number(sy['5']) || 0))
      ],
      cs: csMask,
      th: st.theme === 'dark' ? 'd' : 'l',
      dt: st.showDrillTrans ? 1 : 0,
      dv: 1
    };

    if (st.targetExamDate) compact.ed = st.targetExamDate;
    if (st.lastSectionId) compact.ls = st.lastSectionId;
    if (secDoneArr.length > 0) compact.sd = secDoneArr;
    if (mwIdx.length > 0) compact.mw = mwIdx;
    if (ckArr.length > 0) compact.ck = ckArr;
    if (st.savedVocab && st.savedVocab.length > 0) compact.sv = st.savedVocab;
    if (st.drillAnswers && Object.keys(st.drillAnswers).length > 0) compact.da = st.drillAnswers;
    if (st.revealedDrills && Object.keys(st.revealedDrills).length > 0) {
      var rdCompact = {};
      Object.keys(st.revealedDrills).forEach(function (rk) {
        rdCompact[rk] = st.revealedDrills[rk] ? 1 : 0;
      });
      compact.rd = rdCompact;
    }
    if (st.revealedTranscripts && Object.keys(st.revealedTranscripts).length > 0) {
      var rtCompact = {};
      Object.keys(st.revealedTranscripts).forEach(function (tk) {
        rtCompact[tk] = st.revealedTranscripts[tk] ? 1 : 0;
      });
      compact.rt = rtCompact;
    }
    if (bfArr.length > 0) compact.bf = bfArr;
    if (olArr.length > 0) compact.ol = olArr;
    if (ofArr.length > 0) compact.of = ofArr;
    if (st.autoSpeakWord) compact.as = 1;
    if (st.hideVocabCn) compact.hc = 1;
    if (st.hideChunkEn) compact.he = 1;
    if (st.skeletonSimpleOnly) compact.ss = 1;
    if (st.activeEssayIdx) compact.ei = Number(st.activeEssayIdx) || 0;
    if (st.essayDraft) compact.dr = String(st.essayDraft).slice(0, 1500);
    if (st.wechatBannerDismissed) compact.wb = 1;

    return 'v1:' + utf8ToBase64Url(JSON.stringify(compact));
  }

  function decodeCompactState(rawInput) {
    if (!rawInput || typeof rawInput !== 'string') return null;
    try {
      var s = rawInput.trim();
      var hashMatch = s.match(/#s=([^&\s]+)/);
      if (hashMatch && hashMatch[1]) s = decodeURIComponent(hashMatch[1]);
      if (s.indexOf('OPENCET-') === 0) s = s.slice(8);
      if (s.indexOf('v1:') !== 0) return null;

      var c = JSON.parse(base64UrlToUtf8(s.slice(3)));
      if (!isPlainObject(c)) return null;

      var out = JSON.parse(JSON.stringify(defaultState));
      var stNum = Number(c.st);
      out.activeStage = (stNum >= 1 && stNum <= 5) ? stNum : 1;
      out.cetLevel = c.cl === 4 ? 'cet4' : 'cet6';
      if (typeof c.ed === 'string') out.targetExamDate = c.ed;

      if (Array.isArray(c.sy)) {
        out.scrollYByStage = {
          '1': Math.max(0, Math.round(Number(c.sy[0]) || 0)),
          '2': Math.max(0, Math.round(Number(c.sy[1]) || 0)),
          '3': Math.max(0, Math.round(Number(c.sy[2]) || 0)),
          '4': Math.max(0, Math.round(Number(c.sy[3]) || 0)),
          '5': Math.max(0, Math.round(Number(c.sy[4]) || 0))
        };
      }

      if (typeof c.ls === 'string') {
        out.lastSectionId = c.ls;
        out.lastSectionLabel = getSectionLabelById(c.ls);
      }

      if (typeof c.cs === 'number') {
        for (var i = 1; i <= 5; i += 1) {
          if (c.cs & (1 << (i - 1))) out.completedStages[String(i)] = true;
        }
      }

      if (Array.isArray(c.sd)) {
        c.sd.forEach(function (secId) {
          if (typeof secId === 'string') out.completedSections[secId] = true;
        });
      }

      var wordIds = getAllCoreWordIds();
      if (Array.isArray(c.mw)) {
        c.mw.forEach(function (item) {
          if (typeof item === 'number' && wordIds[item]) out.masteredWords[wordIds[item]] = true;
          else if (typeof item === 'string') out.masteredWords[item] = true;
        });
      }

      if (Array.isArray(c.ck)) c.ck.forEach(function (k) { if (typeof k === 'string') out.checkItems[k] = true; });
      if (Array.isArray(c.sv)) out.savedVocab = c.sv.filter(function (w) { return typeof w === 'string'; });
      if (isPlainObject(c.da)) out.drillAnswers = c.da;
      if (Array.isArray(c.rd)) c.rd.forEach(function (k) { if (typeof k === 'string') out.revealedDrills[k] = true; });
      else if (isPlainObject(c.rd)) {
        Object.keys(c.rd).forEach(function (rk) { out.revealedDrills[rk] = !!c.rd[rk]; });
      }
      if (isPlainObject(c.rt)) {
        Object.keys(c.rt).forEach(function (tk) { out.revealedTranscripts[tk] = !!c.rt[tk]; });
      }
      if (Array.isArray(c.bf)) {
        c.bf.forEach(function (bk) { if (typeof bk === 'string' && bk) out.bedtimeFinished[bk] = true; });
      }
      if (Array.isArray(c.ol)) c.ol.forEach(function (k) { if (typeof k === 'string') out.openLayers[k] = true; });
      if (Array.isArray(c.of)) c.of.forEach(function (k) { if (typeof k === 'string') out.openFeynman[k] = true; });

      out.theme = (c.th === 'd' || c.th === 'dark') ? 'dark' : 'light';
      if (c.dv === 1) {
        out.showDrillTrans = !!c.dt;
        out.drillTransDefaultV2 = true;
      } else {
        out.showDrillTrans = false;
        out.drillTransDefaultV2 = true;
      }
      out.autoSpeakWord = !!c.as;
      out.hideVocabCn = !!c.hc;
      out.hideChunkEn = !!c.he;
      out.skeletonSimpleOnly = !!c.ss;
      out.activeEssayIdx = Number(c.ei) || 0;
      out.essayDraft = typeof c.dr === 'string' ? c.dr : '';
      out.wechatBannerDismissed = !!c.wb;

      return normalizeState(out);
    } catch (_e) {
      return null;
    }
  }

  function readFromLocalStorage() {
    try {
      var raw = global.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (isPlainObject(parsed)) return { hasData: true, state: normalizeState(parsed) };
      }
    } catch (_e) {}
    return { hasData: false, state: null };
  }

  function readFromUrlHash() {
    try {
      var hash = global.location && global.location.hash ? global.location.hash : '';
      if (hash.indexOf('#s=') !== -1) return decodeCompactState(hash);
    } catch (_e) {}
    return null;
  }

  function readFromWindowName() {
    try {
      if (typeof global.name === 'string' && global.name.indexOf(WIN_NAME_PREFIX) === 0) {
        var parsed = JSON.parse(global.name.slice(WIN_NAME_PREFIX.length));
        if (isPlainObject(parsed)) return normalizeState(parsed);
      }
    } catch (_e) {}
    return null;
  }

  function readFromPreloaded() {
    try {
      if (isPlainObject(global.__PRELOADED_STATE__)) return normalizeState(global.__PRELOADED_STATE__);
    } catch (_e) {}
    return null;
  }

  function readFromCookie() {
    try {
      var rawCookie = doc.cookie || '';
      if (!rawCookie) return null;
      var parts = rawCookie.split(';');
      for (var i = 0; i < parts.length; i += 1) {
        var pair = parts[i].trim();
        if (pair.indexOf(COOKIE_NAME + '=') === 0) {
          return decodeCompactState(decodeURIComponent(pair.slice(COOKIE_NAME.length + 1)));
        }
      }
    } catch (_e) {}
    return null;
  }

  function writeToCookie(st) {
    try {
      var val = encodeURIComponent(encodeCompactState(st));
      if (val.length > 3500) {
        var slim = JSON.parse(JSON.stringify(st));
        slim.essayDraft = '';
        val = encodeURIComponent(encodeCompactState(slim));
      }
      if (val.length <= 3800) {
        doc.cookie = COOKIE_NAME + '=' + val + '; path=/; max-age=2592000; SameSite=Lax';
      }
    } catch (_e) {}
  }

  function loadState() {
    var ls = readFromLocalStorage();
    var hs = readFromUrlHash();
    var pl = readFromPreloaded();
    var wn = readFromWindowName();
    var ck = readFromCookie();

    hadSyncLocalStorage = ls.hasData;

    var chosen = null;
    if (!ls.hasData) {
      if (hs) { initSyncSource = 'hash'; chosen = hs; }
      else if (pl) { initSyncSource = 'preloaded'; chosen = pl; }
      else if (wn) { initSyncSource = 'winname'; chosen = wn; }
      else if (ck) { initSyncSource = 'cookie'; chosen = ck; }
      else { initSyncSource = 'default'; chosen = normalizeState({}); }
    } else if (getProgressScore(ls.state) === 0) {
      if (hs && getProgressScore(hs) > 0) { initSyncSource = 'hash'; chosen = hs; }
      else if (pl && getProgressScore(pl) > 0) { initSyncSource = 'preloaded'; chosen = pl; }
      else if (wn && getProgressScore(wn) > 0) { initSyncSource = 'winname'; chosen = wn; }
      else if (ck && getProgressScore(ck) > 0) { initSyncSource = 'cookie'; chosen = ck; }
      else { initSyncSource = 'localStorage'; chosen = ls.state; }
    } else {
      initSyncSource = 'localStorage';
      chosen = ls.state;
    }

    // 一次性迁移：缺少 drillTransDefaultV2 标记时自动重置 showDrillTrans=false 并保留其它全部进度
    if (chosen && chosen.drillTransDefaultV2 !== true) {
      chosen.showDrillTrans = false;
      chosen.drillTransDefaultV2 = true;
    }
    return chosen;
  }

  function openIdb(onSuccess) {
    try {
      var idb = global.indexedDB;
      if (!idb) return;
      var req = idb.open(IDB_NAME, 1);
      req.onupgradeneeded = function (ev) {
        var db = ev.target.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE);
      };
      req.onsuccess = function (ev) { onSuccess(ev.target.result); };
      req.onerror = function () {};
    } catch (_e) {}
  }

  function readFromIdb(callback) {
    openIdb(function (db) {
      try {
        var tx = db.transaction(IDB_STORE, 'readonly');
        var getReq = tx.objectStore(IDB_STORE).get(IDB_KEY);
        getReq.onsuccess = function () {
          if (isPlainObject(getReq.result)) callback(normalizeState(getReq.result));
          try { db.close(); } catch (_e) {}
        };
        getReq.onerror = function () { try { db.close(); } catch (_e) {} };
      } catch (_e) { try { db.close(); } catch (_e2) {} }
    });
  }

  function flushIdbWrite(snapshot) {
    openIdb(function (db) {
      try {
        var tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(snapshot, IDB_KEY);
        tx.oncomplete = function () { try { db.close(); } catch (_e) {} };
        tx.onerror = function () { try { db.close(); } catch (_e) {} };
      } catch (_e) { try { db.close(); } catch (_e2) {} }
    });
  }

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function formatHHMM(dt) {
    return pad2(dt.getHours()) + ':' + pad2(dt.getMinutes());
  }

  function updateSaveStatusUI(customText, flash) {
    var el = doc.getElementById('saveStatus');
    if (!el) return;
    el.textContent = customText || ('✓ 已保存 ' + formatHHMM(new Date()));
    if (flash) {
      el.classList.remove('is-flash');
      if (statusFlashTimer) global.clearTimeout(statusFlashTimer);
      void el.offsetWidth;
      el.classList.add('is-flash');
      statusFlashTimer = global.setTimeout(function () {
        el.classList.remove('is-flash');
      }, 650);
    }
  }

  function saveState(opts) {
    opts = opts || {};
    var immediate = !!opts.immediate;
    var jsonStr = JSON.stringify(state);

    // 1. localStorage
    try {
      global.localStorage.setItem(STORAGE_KEY, jsonStr);
      storageWritable = true;
    } catch (_e) {
      storageWritable = false;
    }

    // 2. window.name
    try {
      global.name = WIN_NAME_PREFIX + jsonStr;
    } catch (_e2) {}

    // 3. URL Hash (#s=v1:...)
    if (!opts.skipHash) {
      try {
        var encoded = encodeCompactState(state);
        if (global.history && typeof global.history.replaceState === 'function') {
          global.history.replaceState(null, '', '#s=' + encoded);
        }
      } catch (_e3) {}
    }

    // 4. IndexedDB
    var snapshot = JSON.parse(jsonStr);
    if (immediate) {
      if (idbWriteTimer) {
        global.clearTimeout(idbWriteTimer);
        idbWriteTimer = null;
      }
      flushIdbWrite(snapshot);
    } else {
      if (idbWriteTimer) global.clearTimeout(idbWriteTimer);
      idbWriteTimer = global.setTimeout(function () {
        idbWriteTimer = null;
        flushIdbWrite(snapshot);
      }, 260);
    }

    // 5. document.cookie
    writeToCookie(state);

    if (!opts.skipUi) {
      updateSaveStatusUI(opts.statusText || null, opts.flash !== false);
    }
  }

  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function resolveLemma(word) {
    if (!word) return null;
    var w = word.toLowerCase();
    if (GLOSSARY[w]) return w;
    if (LEMMA_MAP[w] && GLOSSARY[LEMMA_MAP[w]]) return LEMMA_MAP[w];

    var candidates = [];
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

    for (var i = 0; i < candidates.length; i += 1) {
      if (GLOSSARY[candidates[i]]) return candidates[i];
    }
    return null;
  }

  function annotateEnglish(str) {
    if (!str) return '';
    var parts = String(str).split(/([A-Za-z]+)/);
    var out = '';
    for (var i = 0; i < parts.length; i += 1) {
      var token = parts[i];
      if (!token) continue;
      if (/^[A-Za-z]+$/.test(token)) {
        var lemma = resolveLemma(token);
        if (lemma) {
          var isSaved = state.savedVocab.indexOf(lemma) !== -1;
          out += '<span class="cet-word' + (isSaved ? ' is-saved' : '') + '" data-lemma="' + escapeHtml(lemma) + '" tabindex="0" role="button">' + escapeHtml(token) + '</span>';
        } else {
          out += escapeHtml(token);
        }
      } else {
        out += escapeHtml(token);
      }
    }
    return out;
  }

  function annotateMixedText(str) {
    return annotateEnglish(str);
  }

  function getMasteredCount(list) {
    var count = 0;
    for (var i = 0; i < list.length; i += 1) {
      if (state.masteredWords[list[i].id]) count += 1;
    }
    return count;
  }

  function renderToc(tocList, stageNum) {
    var doneCount = 0;
    for (var i = 0; i < tocList.length; i += 1) {
      if (state.completedSections && state.completedSections[tocList[i].id]) doneCount += 1;
    }
    var html = '<div class="section-toc no-print" data-stage-toc="' + stageNum + '">' +
      '<div class="section-toc-meta">' +
        '<span>本阶段小节进度：<strong data-stage-toc-count="' + stageNum + '">' + doneCount + ' / ' + tocList.length + ' 已学完</strong></span>' +
        '<span>点击小节快跳</span>' +
      '</div>' +
      '<div class="section-toc-pills">';
    for (var j = 0; j < tocList.length; j += 1) {
      var isDone = !!(state.completedSections && state.completedSections[tocList[j].id]);
      html += '<button type="button" class="toc-pill' + (isDone ? ' is-done' : '') + '" data-jump-sec="' + escapeHtml(tocList[j].id) + '" data-toc-label="' + escapeHtml(tocList[j].label) + '">' +
        (isDone ? '✓ ' : '') + escapeHtml(tocList[j].label) +
      '</button>';
    }
    html += '</div></div>';
    return html;
  }

  function renderSectionDoneBtn(secId) {
    var isDone = !!(state.completedSections && state.completedSections[secId]);
    return '<div class="sec-done-wrap no-print">' +
      '<button type="button" class="sec-done-btn' + (isDone ? ' is-done' : '') + '" data-toggle-section="' + escapeHtml(secId) + '" aria-pressed="' + (isDone ? 'true' : 'false') + '">' +
        (isDone ? '✅ 本节已学完（再次点击取消）' : '✓ 标记本节已学完（自动存进度）') +
      '</button>' +
    '</div>';
  }

  function renderStageFooter(stageNum) {
    var prevBtn = stageNum > 1
      ? '<button type="button" class="mini-btn" data-goto-stage="' + (stageNum - 1) + '">← 上一阶段</button>'
      : '<span></span>';
    var nextBtn = stageNum < 5
      ? '<button type="button" class="next-day-btn" data-complete-stage="' + stageNum + '" data-goto-stage="' + (stageNum + 1) + '">✓ 完成本阶段并进入阶段 ' + (stageNum + 1) + ' →</button>'
      : '<button type="button" class="next-day-btn" id="stage5PrintBtn" data-complete-stage="5">🖨️ 标记冲刺就绪并打印 A4 速记单</button>';
    return '<div class="day-footer no-print">' + prevBtn + nextBtn + '</div>';
  }

  function renderCheckListGrid(items) {
    return '<div class="check-list-grid">' + items.map(function (it) {
      var checked = !!(state.checkItems && state.checkItems[it.id]);
      return '<div class="check-item-card' + (checked ? ' is-checked' : '') + '" data-toggle-check="' + escapeHtml(it.id) + '" role="checkbox" aria-checked="' + (checked ? 'true' : 'false') + '" tabindex="0">' +
        '<span class="check-box-pill">' + (checked ? '✓' : '') + '</span>' +
        '<div>' +
          '<div class="check-item-title">' + escapeHtml(it.title) + '</div>' +
          '<div class="check-item-desc">' + annotateMixedText(it.desc) + '</div>' +
        '</div>' +
      '</div>';
    }).join('') + '</div>';
  }

  function showAudioToast(msg) {
    var el = doc.getElementById('audioToast');
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    if (audioToastTimer) global.clearTimeout(audioToastTimer);
    audioToastTimer = global.setTimeout(function () {
      el.hidden = true;
    }, 2600);
  }

  function resolveAudioSrc(path) {
    if (!path) return '';
    var embedded = global.CET_EMBEDDED_AUDIO;
    if (embedded && typeof embedded === 'object' && embedded[path]) {
      return embedded[path];
    }
    return path;
  }
  global.resolveAudioSrc = resolveAudioSrc;

  function formatAudioTime(sec) {
    var s = Number(sec);
    if (!isFinite(s) || s < 0) s = 0;
    var total = Math.floor(s);
    var mins = Math.floor(total / 60);
    var rem = total % 60;
    return pad2(mins) + ':' + pad2(rem);
  }

  function parseDurationLabel(label) {
    if (!label || typeof label !== 'string') return 0;
    var m = label.trim().match(/^(\d+):(\d{1,2})$/);
    if (!m) return 0;
    return Number(m[1]) * 60 + Number(m[2]);
  }

  function clearSpeakState() {
    if (activeAudioTimer) {
      global.clearTimeout(activeAudioTimer);
      activeAudioTimer = null;
    }
    if (activeAudio) {
      try {
        activeAudio.onplaying = null;
        activeAudio.onended = null;
        activeAudio.onerror = null;
        activeAudio.pause();
      } catch (_e) {}
    }
    if (global.speechSynthesis && typeof global.speechSynthesis.cancel === 'function') {
      try { global.speechSynthesis.cancel(); } catch (_e2) {}
    }
    if (activeSpeakBtn) {
      activeSpeakBtn.classList.remove('is-speaking');
      activeSpeakBtn = null;
    }
  }

  function speakWithSpeechSynthesis(cleanText, accent, triggerBtn) {
    if (!global.speechSynthesis || typeof global.SpeechSynthesisUtterance !== 'function') {
      if (triggerBtn) triggerBtn.classList.remove('is-speaking');
      showAudioToast('当前设备暂不支持语音朗读');
      return;
    }
    try {
      var utter = new global.SpeechSynthesisUtterance(cleanText);
      utter.lang = accent === 'uk' ? 'en-GB' : 'en-US';
      utter.rate = 0.92;
      utter.onend = function () {
        if (triggerBtn) triggerBtn.classList.remove('is-speaking');
        if (activeSpeakBtn === triggerBtn) activeSpeakBtn = null;
      };
      utter.onerror = function () {
        if (triggerBtn) triggerBtn.classList.remove('is-speaking');
        if (activeSpeakBtn === triggerBtn) activeSpeakBtn = null;
      };
      global.speechSynthesis.speak(utter);
    } catch (_e) {
      if (triggerBtn) triggerBtn.classList.remove('is-speaking');
    }
  }

  function playWordAudio(text, accent, triggerBtn) {
    var cleanText = String(text || '').replace(/\s+/g, ' ').trim();
    if (!cleanText) return;
    accent = accent === 'uk' ? 'uk' : 'us';

    clearSpeakState();
    pauseListeningAudio();
    pauseBedtimeAudio();
    if (triggerBtn) {
      triggerBtn.classList.add('is-speaking');
      activeSpeakBtn = triggerBtn;
    }

    var isWordOrShortPhrase = cleanText.split(/\s+/).length <= 3 && cleanText.length <= 42;
    var isOnline = !global.navigator || global.navigator.onLine !== false;

    if (isWordOrShortPhrase && isOnline && typeof global.Audio === 'function') {
      var settled = false;
      var fallbackToTts = function () {
        if (settled) return;
        settled = true;
        if (activeAudioTimer) {
          global.clearTimeout(activeAudioTimer);
          activeAudioTimer = null;
        }
        speakWithSpeechSynthesis(cleanText, accent, triggerBtn);
      };

      try {
        if (!activeAudio) activeAudio = new global.Audio();
        activeAudio.src = 'https://dict.youdao.com/dictvoice?audio=' + encodeURIComponent(cleanText) + '&type=' + (accent === 'uk' ? 1 : 2);
        activeAudio.onplaying = function () {
          settled = true;
          if (activeAudioTimer) {
            global.clearTimeout(activeAudioTimer);
            activeAudioTimer = null;
          }
        };
        activeAudio.onended = function () {
          settled = true;
          if (triggerBtn) triggerBtn.classList.remove('is-speaking');
          if (activeSpeakBtn === triggerBtn) activeSpeakBtn = null;
        };
        activeAudio.onerror = fallbackToTts;

        activeAudioTimer = global.setTimeout(fallbackToTts, 2000);
        var playPromise = activeAudio.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(fallbackToTts);
        }
        return;
      } catch (_e) {
        fallbackToTts();
        return;
      }
    }

    speakWithSpeechSynthesis(cleanText, accent, triggerBtn);
  }

  /* ================================================================
     🎧 听力真题盲听播放器控制器（阶段二 & 阶段五 · 与睡前音频全页互斥）
     ================================================================ */
  function findAllListeningDrills() {
    var s2List = (DATA && DATA.stage2 && DATA.stage2.sec2B && DATA.stage2.sec2B.drills) || [];
    var s5List = (DATA && DATA.stage5 && DATA.stage5.sec5A && DATA.stage5.sec5A.drills) || [];
    return [].concat(s2List, s5List);
  }

  function findListeningDrill(drillId) {
    var list = findAllListeningDrills();
    for (var i = 0; i < list.length; i += 1) {
      if (list[i].id === drillId) return list[i];
    }
    return null;
  }

  function syncListeningPlayerUI() {
    var drills = findAllListeningDrills();
    for (var i = 0; i < drills.length; i += 1) {
      var dr = drills[i];
      if (!dr.audioSrc) continue;
      var playerBox = doc.querySelector('[data-listen-player="' + dr.id + '"]');
      if (!playerBox) continue;

      var isCurrent = listenRuntime.activeId === dr.id;
      var isPlaying = isCurrent && listenRuntime.isPlaying;
      var curSec = isCurrent ? listenRuntime.currentTime : 0;
      var fallbackDur = parseDurationLabel(dr.durationLabel);
      var durSec = (isCurrent && listenRuntime.duration > 0) ? listenRuntime.duration : fallbackDur;

      playerBox.classList.toggle('is-playing', isPlaying);

      var toggleBtn = playerBox.querySelector('[data-listen-toggle="' + dr.id + '"]');
      if (toggleBtn) toggleBtn.textContent = isPlaying ? '⏸ 暂停' : '▶ 播放录音';

      var timeEl = playerBox.querySelector('[data-listen-time="' + dr.id + '"]');
      if (timeEl) timeEl.textContent = formatAudioTime(curSec) + ' / ' + formatAudioTime(durSec);

      var seekEl = playerBox.querySelector('[data-listen-seek="' + dr.id + '"]');
      if (seekEl && !listenRuntime.isSeeking) {
        seekEl.value = String(durSec > 0 ? Math.min(1000, Math.max(0, Math.round((curSec / durSec) * 1000))) : 0);
      }

      var rateBtns = playerBox.querySelectorAll('[data-listen-rate]');
      for (var r = 0; r < rateBtns.length; r += 1) {
        var rVal = Number(rateBtns[r].getAttribute('data-listen-rate'));
        rateBtns[r].classList.toggle('active', rVal === (listenRuntime.rate || 1));
      }
    }
  }

  function ensureListenAudio() {
    if (listenAudioEl) return listenAudioEl;
    if (typeof global.Audio !== 'function') return null;
    listenAudioEl = new global.Audio();

    listenAudioEl.onloadedmetadata = function () {
      var d = Number(listenAudioEl.duration);
      if (isFinite(d) && d > 0) {
        listenRuntime.duration = d;
        syncListeningPlayerUI();
      }
    };
    listenAudioEl.ontimeupdate = function () {
      var c = Number(listenAudioEl.currentTime);
      var d = Number(listenAudioEl.duration);
      if (isFinite(c) && c >= 0) listenRuntime.currentTime = c;
      if (isFinite(d) && d > 0) listenRuntime.duration = d;
      syncListeningPlayerUI();
    };
    listenAudioEl.onplaying = function () {
      listenRuntime.isPlaying = true;
      syncListeningPlayerUI();
    };
    listenAudioEl.onpause = function () {
      listenRuntime.isPlaying = false;
      syncListeningPlayerUI();
    };
    listenAudioEl.onended = function () {
      listenRuntime.isPlaying = false;
      listenRuntime.currentTime = 0;
      syncListeningPlayerUI();
    };
    listenAudioEl.onerror = function () {
      listenRuntime.isPlaying = false;
      syncListeningPlayerUI();
      showAudioToast('听力音频加载受限，请确认 audio/ 文件夹完整或使用离线单文件版');
    };
    return listenAudioEl;
  }

  function pauseListeningAudio() {
    if (listenAudioEl) {
      try { listenAudioEl.pause(); } catch (_e) {}
    }
    if (listenRuntime.isPlaying) {
      listenRuntime.isPlaying = false;
      syncListeningPlayerUI();
    }
  }

  function startListeningDrill(drillId, fromStart) {
    var drill = findListeningDrill(drillId);
    if (!drill || !drill.audioSrc) return;

    clearSpeakState();
    pauseBedtimeAudio();

    var audio = ensureListenAudio();
    if (!audio) {
      showAudioToast('当前浏览器暂不支持内置音频播放');
      return;
    }

    var switched = listenRuntime.activeId !== drillId;
    if (switched) {
      listenRuntime.activeId = drillId;
      listenRuntime.currentTime = 0;
      listenRuntime.duration = parseDurationLabel(drill.durationLabel);
      audio.src = resolveAudioSrc(drill.audioSrc);
    }
    if (switched || fromStart) {
      listenRuntime.currentTime = 0;
      try { audio.currentTime = 0; } catch (_e) {}
    }
    try { audio.playbackRate = listenRuntime.rate || 1; } catch (_e2) {}

    listenRuntime.isPlaying = true;
    syncListeningPlayerUI();

    try {
      var p = audio.play();
      if (p && typeof p.catch === 'function') {
        p.catch(function () {
          listenRuntime.isPlaying = false;
          syncListeningPlayerUI();
          showAudioToast('请再次点击播放录音按钮');
        });
      }
    } catch (_e3) {
      listenRuntime.isPlaying = false;
      syncListeningPlayerUI();
    }
  }

  function toggleListenDrill(drillId) {
    if (listenRuntime.activeId === drillId && listenRuntime.isPlaying) {
      pauseListeningAudio();
      return;
    }
    startListeningDrill(drillId, false);
  }

  function nudgeListenDrill(drillId, deltaSec) {
    var drill = findListeningDrill(drillId);
    if (!drill || !drill.audioSrc) return;
    if (listenRuntime.activeId !== drillId) {
      startListeningDrill(drillId, true);
      return;
    }
    var audio = ensureListenAudio();
    var fallbackDur = parseDurationLabel(drill.durationLabel);
    var dur = listenRuntime.duration > 0 ? listenRuntime.duration : fallbackDur;
    var cur = audio && isFinite(Number(audio.currentTime)) ? Number(audio.currentTime) : listenRuntime.currentTime;
    var next = Math.max(0, dur > 0 ? Math.min(dur, cur + deltaSec) : cur + deltaSec);
    listenRuntime.currentTime = next;
    if (audio) {
      try { audio.currentTime = next; } catch (_e) {}
    }
    syncListeningPlayerUI();
  }

  function replayListenDrill(drillId) {
    startListeningDrill(drillId, true);
  }

  function seekListenDrill(drillId, sliderVal) {
    var drill = findListeningDrill(drillId);
    if (!drill || !drill.audioSrc) return;
    var audio = ensureListenAudio();
    if (!audio) return;

    if (listenRuntime.activeId !== drillId) {
      listenRuntime.activeId = drillId;
      listenRuntime.duration = parseDurationLabel(drill.durationLabel);
      audio.src = resolveAudioSrc(drill.audioSrc);
    }
    var dur = (isFinite(Number(audio.duration)) && Number(audio.duration) > 0)
      ? Number(audio.duration)
      : (listenRuntime.duration || parseDurationLabel(drill.durationLabel));
    if (dur > 0) {
      var pct = Math.max(0, Math.min(1000, Number(sliderVal) || 0)) / 1000;
      var targetSec = pct * dur;
      listenRuntime.currentTime = targetSec;
      try { audio.currentTime = targetSec; } catch (_e) {}
      syncListeningPlayerUI();
    }
  }

  function setListenRate(rateVal) {
    var r = Number(rateVal) || 1;
    listenRuntime.rate = r;
    if (listenAudioEl) {
      try { listenAudioEl.playbackRate = r; } catch (_e) {}
    }
    syncListeningPlayerUI();
  }

  /* ================================================================
     🌙 睡前磨耳朵 5 轨连播播放器 + 睡眠定时 + MediaSession
     ================================================================ */
  function getBedtimeTrack(idx) {
    if (!BEDTIME_TRACKS || BEDTIME_TRACKS.length === 0) return null;
    var n = BEDTIME_TRACKS.length;
    var safeIdx = ((Number(idx) || 0) % n + n) % n;
    return BEDTIME_TRACKS[safeIdx];
  }

  function updateBedtimeMediaSession(track) {
    try {
      if (!global.navigator || !('mediaSession' in global.navigator) || !global.navigator.mediaSession) return;
      var ms = global.navigator.mediaSession;
      if (track && typeof global.MediaMetadata === 'function') {
        ms.metadata = new global.MediaMetadata({
          title: track.title,
          artist: 'OpenCET · 睡前磨耳朵',
          album: 'OpenCET 四六级双语真人语音专辑'
        });
      }
      ms.playbackState = bedtimeRuntime.isPlaying ? 'playing' : 'paused';
      var handlers = {
        play: function () {
          if (!bedtimeRuntime.isPlaying) toggleBedtimePlayPause();
        },
        pause: function () {
          if (bedtimeRuntime.isPlaying) pauseBedtimeAudio();
        },
        previoustrack: function () {
          stepBedtimeTrack(-1);
        },
        nexttrack: function () {
          stepBedtimeTrack(1);
        }
      };
      Object.keys(handlers).forEach(function (actionName) {
        try {
          if (typeof ms.setActionHandler === 'function') {
            ms.setActionHandler(actionName, handlers[actionName]);
          }
        } catch (_e2) {}
      });
    } catch (_e) {}
  }

  function updateBedtimeTimeAndSeekUI() {
    var track = getBedtimeTrack(bedtimeRuntime.trackIdx);
    var curEl = doc.getElementById('bedtimeCurrentTime');
    var totEl = doc.getElementById('bedtimeTotalTime');
    var seekEl = doc.getElementById('bedtimeSeekbar');
    var durSec = bedtimeRuntime.duration > 0
      ? bedtimeRuntime.duration
      : parseDurationLabel(track ? track.durationLabel : '');

    if (curEl) curEl.textContent = formatAudioTime(bedtimeRuntime.currentTime);
    if (totEl) totEl.textContent = formatAudioTime(durSec);
    if (seekEl && !bedtimeRuntime.isSeeking) {
      var val = durSec > 0 ? Math.min(1000, Math.max(0, Math.round((bedtimeRuntime.currentTime / durSec) * 1000))) : 0;
      seekEl.value = String(val);
    }
  }

  function updateBedtimeTimerUI() {
    var pill = doc.getElementById('bedtimeSleepCountdown');
    var mode = bedtimeRuntime.sleepTimerMode || '0';
    if (pill) {
      if (mode === 'track') {
        pill.textContent = '⏳ 播完本首自动停';
        pill.hidden = false;
      } else if (mode === '10' || mode === '20' || mode === '30') {
        pill.textContent = '⏳ 剩余 ' + formatAudioTime(bedtimeRuntime.sleepRemainingSec) + ' 自动停';
        pill.hidden = false;
      } else {
        pill.textContent = '';
        pill.hidden = true;
      }
    }

    var timerGroup = doc.getElementById('bedtimeTimerGroup');
    if (timerGroup) {
      var btns = timerGroup.querySelectorAll('[data-sleep-timer]');
      for (var i = 0; i < btns.length; i += 1) {
        btns[i].classList.toggle('active', btns[i].getAttribute('data-sleep-timer') === mode);
      }
    }
  }

  function renderBedtimeUI() {
    var tracks = BEDTIME_TRACKS || [];
    var track = getBedtimeTrack(bedtimeRuntime.trackIdx);
    var headerBtn = doc.getElementById('btnBedtimePlayer');
    if (headerBtn) {
      headerBtn.classList.toggle('is-playing', bedtimeRuntime.isPlaying);
      headerBtn.textContent = bedtimeRuntime.isPlaying ? '🌙 磨耳朵播放中' : '🌙 睡前磨耳朵';
    }

    if (!track) return;

    var statusBadge = doc.getElementById('bedtimeStatusBadge');
    if (statusBadge) {
      statusBadge.textContent = bedtimeRuntime.isPlaying
        ? ('正在播放 · ' + (bedtimeRuntime.rate || 1) + 'x')
        : '5 轨真人语音 · 离线可播';
    }

    var kickerEl = doc.getElementById('bedtimeNowKicker');
    if (kickerEl) {
      kickerEl.textContent = (bedtimeRuntime.isPlaying ? '正在播放音轨 ' : '准备就绪 · 音轨 ') + (bedtimeRuntime.trackIdx + 1) + ' / ' + tracks.length;
    }

    var titleEl = doc.getElementById('bedtimeTrackTitle');
    if (titleEl) titleEl.textContent = track.title;

    var subEl = doc.getElementById('bedtimeTrackSubtitle');
    if (subEl) subEl.textContent = track.subtitle;

    var playBtn = doc.getElementById('btnBedtimePlayPause');
    if (playBtn) playBtn.textContent = bedtimeRuntime.isPlaying ? '⏸ 暂停磨耳朵' : '▶ 开始磨耳朵';

    var rateGroup = doc.getElementById('bedtimeRateGroup');
    if (rateGroup) {
      var rBtns = rateGroup.querySelectorAll('[data-bedtime-rate]');
      for (var r = 0; r < rBtns.length; r += 1) {
        rBtns[r].classList.toggle('active', Number(rBtns[r].getAttribute('data-bedtime-rate')) === (bedtimeRuntime.rate || 1));
      }
    }

    var loopBtn = doc.getElementById('btnBedtimeLoopMode');
    if (loopBtn) {
      var isSingle = bedtimeRuntime.loopMode === 'single';
      loopBtn.textContent = isSingle ? '🔂 单曲循环' : '🔁 顺序连播';
      loopBtn.classList.toggle('active', isSingle);
    }

    var darkBtn = doc.getElementById('btnBedtimeDarkToggle');
    if (darkBtn) {
      var isDark = state.theme === 'dark';
      darkBtn.textContent = isDark ? '☀️ 切回亮色' : '🌙 切暗色护眼';
      darkBtn.classList.toggle('active', isDark);
    }

    var lyricsBtn = doc.getElementById('btnBedtimeToggleLyrics');
    var lyricsBox = doc.getElementById('bedtimeLyricsBox');
    if (lyricsBtn) {
      lyricsBtn.textContent = bedtimeRuntime.lyricsOpen ? '🙈 收起同步文字' : '📜 展开同步文字';
      lyricsBtn.setAttribute('aria-expanded', bedtimeRuntime.lyricsOpen ? 'true' : 'false');
      lyricsBtn.classList.toggle('active', bedtimeRuntime.lyricsOpen);
    }
    if (lyricsBox) lyricsBox.hidden = !bedtimeRuntime.lyricsOpen;

    var lyricsList = doc.getElementById('bedtimeLyricsList');
    if (lyricsList && bedtimeRuntime.renderedLyricsTrackId !== track.id) {
      bedtimeRuntime.renderedLyricsTrackId = track.id;
      var lRows = Array.isArray(track.lyrics) ? track.lyrics : [];
      lyricsList.innerHTML = lRows.map(function (row) {
        return '<div class="bedtime-lyric-row">' +
          '<div class="bi-en">' + annotateEnglish(row.en) + '</div>' +
          '<div class="bi-zh">' + escapeHtml(row.zh) + '</div>' +
        '</div>';
      }).join('');
    }

    var playlistEl = doc.getElementById('bedtimePlaylist');
    if (playlistEl) {
      playlistEl.innerHTML = tracks.map(function (tr, i) {
        var activeCls = i === bedtimeRuntime.trackIdx ? ' is-active' : '';
        var isPlayingThis = i === bedtimeRuntime.trackIdx && bedtimeRuntime.isPlaying;
        var isDone = !!(state.bedtimeFinished && state.bedtimeFinished[tr.id]);
        var tagHtml = '';
        if (isPlayingThis) {
          tagHtml = '<span class="bedtime-track-tag is-playing">▶ 播放中</span>';
        } else if (isDone) {
          tagHtml = '<span class="bedtime-track-tag is-done">✓ 已听完</span>';
        }
        return '<button type="button" class="bedtime-track-item' + activeCls + '" data-bedtime-idx="' + i + '">' +
          '<div class="bedtime-track-left">' +
            '<div class="bedtime-track-name">' + escapeHtml(tr.title) + '</div>' +
            '<div class="bedtime-track-sub">' + escapeHtml(tr.subtitle) + '</div>' +
          '</div>' +
          '<div class="bedtime-track-right">' +
            '<span class="bedtime-track-dur">' + escapeHtml(tr.durationLabel || '00:00') + '</span>' +
            tagHtml +
          '</div>' +
        '</button>';
      }).join('');
    }

    updateBedtimeTimeAndSeekUI();
    updateBedtimeTimerUI();
  }

  function clearBedtimeSleepTimer() {
    if (bedtimeRuntime.sleepInterval) {
      global.clearInterval(bedtimeRuntime.sleepInterval);
      bedtimeRuntime.sleepInterval = null;
    }
    bedtimeRuntime.sleepTimerMode = '0';
    bedtimeRuntime.sleepRemainingSec = 0;
  }

  function setBedtimeSleepTimer(mode) {
    clearBedtimeSleepTimer();
    var m = String(mode || '0');
    bedtimeRuntime.sleepTimerMode = m;
    if (m === '10' || m === '20' || m === '30') {
      bedtimeRuntime.sleepRemainingSec = Number(m) * 60;
      bedtimeRuntime.sleepInterval = global.setInterval(function () {
        bedtimeRuntime.sleepRemainingSec -= 1;
        if (bedtimeRuntime.sleepRemainingSec <= 0) {
          clearBedtimeSleepTimer();
          if (bedtimeAudioEl) {
            try {
              bedtimeAudioEl.muted = true;
              bedtimeAudioEl.pause();
            } catch (_e) {}
          }
          bedtimeRuntime.isPlaying = false;
          renderBedtimeUI();
          updateBedtimeMediaSession(getBedtimeTrack(bedtimeRuntime.trackIdx));
          setProgressFeedback('bedtimeFeedback', '🌙 睡前定时已到点，已自动暂停并静音。', false);
          showAudioToast('🌙 睡前定时时间到，已自动暂停播放，晚安');
          return;
        }
        updateBedtimeTimerUI();
      }, 1000);
    }
    updateBedtimeTimerUI();
  }

  function ensureBedtimeAudio() {
    if (bedtimeAudioEl) return bedtimeAudioEl;
    if (typeof global.Audio !== 'function') return null;
    bedtimeAudioEl = new global.Audio();

    bedtimeAudioEl.onloadedmetadata = function () {
      var d = Number(bedtimeAudioEl.duration);
      if (isFinite(d) && d > 0) {
        bedtimeRuntime.duration = d;
        updateBedtimeTimeAndSeekUI();
      }
    };
    bedtimeAudioEl.ontimeupdate = function () {
      var c = Number(bedtimeAudioEl.currentTime);
      var d = Number(bedtimeAudioEl.duration);
      if (isFinite(c) && c >= 0) bedtimeRuntime.currentTime = c;
      if (isFinite(d) && d > 0) bedtimeRuntime.duration = d;
      updateBedtimeTimeAndSeekUI();
    };
    bedtimeAudioEl.onplaying = function () {
      bedtimeRuntime.isPlaying = true;
      renderBedtimeUI();
      updateBedtimeMediaSession(getBedtimeTrack(bedtimeRuntime.trackIdx));
    };
    bedtimeAudioEl.onpause = function () {
      bedtimeRuntime.isPlaying = false;
      renderBedtimeUI();
      updateBedtimeMediaSession(getBedtimeTrack(bedtimeRuntime.trackIdx));
    };
    bedtimeAudioEl.onended = function () {
      var tracks = BEDTIME_TRACKS || [];
      var curTrack = getBedtimeTrack(bedtimeRuntime.trackIdx);
      if (curTrack) {
        if (!isPlainObject(state.bedtimeFinished)) state.bedtimeFinished = {};
        state.bedtimeFinished[curTrack.id] = true;
        saveState({ flash: false });
        if (state.activeStage === 4) renderStage4();
        else if (state.activeStage === 5) renderStage5();
      }

      if (bedtimeRuntime.sleepTimerMode === 'track') {
        clearBedtimeSleepTimer();
        if (bedtimeAudioEl) {
          try {
            bedtimeAudioEl.muted = true;
            bedtimeAudioEl.pause();
          } catch (_e) {}
        }
        bedtimeRuntime.isPlaying = false;
        bedtimeRuntime.currentTime = 0;
        renderBedtimeUI();
        updateBedtimeMediaSession(curTrack);
        setProgressFeedback('bedtimeFeedback', '🌙 本首已播完，睡前定时已自动暂停。', false);
        showAudioToast('🌙 本首播完，睡前定时已自动暂停，晚安');
        return;
      }

      if (bedtimeRuntime.loopMode === 'single') {
        playBedtimeTrack(bedtimeRuntime.trackIdx, true);
        return;
      }

      if (bedtimeRuntime.trackIdx < tracks.length - 1) {
        playBedtimeTrack(bedtimeRuntime.trackIdx + 1, true);
      } else {
        bedtimeRuntime.isPlaying = false;
        bedtimeRuntime.currentTime = 0;
        renderBedtimeUI();
        updateBedtimeMediaSession(curTrack);
        setProgressFeedback('bedtimeFeedback', '🌙 5 轨睡前磨耳朵已全部播完，好好休息，晚安！', false);
        showAudioToast('🌙 睡前磨耳朵 5 轨已全部播完，晚安！');
      }
    };
    bedtimeAudioEl.onerror = function () {
      bedtimeRuntime.isPlaying = false;
      renderBedtimeUI();
      setProgressFeedback('bedtimeFeedback', '睡前音频加载受限，请确认 audio/ 完整或使用离线单文件版。', true);
    };
    return bedtimeAudioEl;
  }

  function pauseBedtimeAudio() {
    if (bedtimeAudioEl) {
      try { bedtimeAudioEl.pause(); } catch (_e) {}
    }
    if (bedtimeRuntime.isPlaying) {
      bedtimeRuntime.isPlaying = false;
      renderBedtimeUI();
      updateBedtimeMediaSession(getBedtimeTrack(bedtimeRuntime.trackIdx));
    }
  }

  function playBedtimeTrack(idx, autoPlay) {
    var tracks = BEDTIME_TRACKS || [];
    if (tracks.length === 0) return;
    var n = tracks.length;
    var safeIdx = ((Number(idx) || 0) % n + n) % n;
    var track = tracks[safeIdx];

    bedtimeRuntime.trackIdx = safeIdx;
    bedtimeRuntime.currentTime = 0;
    bedtimeRuntime.duration = parseDurationLabel(track.durationLabel);
    setProgressFeedback('bedtimeFeedback', '', false);

    if (!autoPlay) {
      if (bedtimeAudioEl) {
        try { bedtimeAudioEl.pause(); } catch (_e) {}
      }
      bedtimeRuntime.isPlaying = false;
      renderBedtimeUI();
      updateBedtimeMediaSession(track);
      return;
    }

    clearSpeakState();
    pauseListeningAudio();

    var audio = ensureBedtimeAudio();
    if (!audio) {
      showAudioToast('当前浏览器暂不支持内置音频播放');
      return;
    }

    audio.muted = false;
    audio.src = resolveAudioSrc(track.audioSrc);
    try { audio.currentTime = 0; } catch (_e2) {}
    try { audio.playbackRate = bedtimeRuntime.rate || 1; } catch (_e3) {}
    bedtimeRuntime.isPlaying = true;
    renderBedtimeUI();
    updateBedtimeMediaSession(track);

    try {
      var p = audio.play();
      if (p && typeof p.catch === 'function') {
        p.catch(function () {
          bedtimeRuntime.isPlaying = false;
          renderBedtimeUI();
          setProgressFeedback('bedtimeFeedback', '请再次点击「开始磨耳朵」开始播放。', false);
        });
      }
    } catch (_e4) {
      bedtimeRuntime.isPlaying = false;
      renderBedtimeUI();
    }
  }

  function toggleBedtimePlayPause() {
    if (bedtimeRuntime.isPlaying) {
      pauseBedtimeAudio();
      return;
    }
    var track = getBedtimeTrack(bedtimeRuntime.trackIdx);
    if (!track) return;
    clearSpeakState();
    pauseListeningAudio();

    var audio = ensureBedtimeAudio();
    if (!audio) {
      showAudioToast('当前浏览器暂不支持内置音频播放');
      return;
    }

    audio.muted = false;
    if (!audio.src) {
      playBedtimeTrack(bedtimeRuntime.trackIdx, true);
      return;
    }
    try { audio.playbackRate = bedtimeRuntime.rate || 1; } catch (_e) {}
    bedtimeRuntime.isPlaying = true;
    renderBedtimeUI();
    updateBedtimeMediaSession(track);
    try {
      var p = audio.play();
      if (p && typeof p.catch === 'function') {
        p.catch(function () {
          bedtimeRuntime.isPlaying = false;
          renderBedtimeUI();
        });
      }
    } catch (_e2) {
      bedtimeRuntime.isPlaying = false;
      renderBedtimeUI();
    }
  }

  function stepBedtimeTrack(delta) {
    var tracks = BEDTIME_TRACKS || [];
    if (tracks.length === 0) return;
    playBedtimeTrack(bedtimeRuntime.trackIdx + delta, true);
  }

  function seekBedtimeTrack(sliderVal) {
    var track = getBedtimeTrack(bedtimeRuntime.trackIdx);
    if (!track) return;
    var audio = ensureBedtimeAudio();
    var dur = (audio && isFinite(Number(audio.duration)) && Number(audio.duration) > 0)
      ? Number(audio.duration)
      : (bedtimeRuntime.duration || parseDurationLabel(track.durationLabel));
    if (dur > 0) {
      var pct = Math.max(0, Math.min(1000, Number(sliderVal) || 0)) / 1000;
      var targetSec = pct * dur;
      bedtimeRuntime.currentTime = targetSec;
      if (audio) {
        if (!audio.src) audio.src = resolveAudioSrc(track.audioSrc);
        try { audio.currentTime = targetSec; } catch (_e) {}
      }
      updateBedtimeTimeAndSeekUI();
    }
  }

  function setBedtimeRate(rateVal) {
    var r = Number(rateVal) || 1;
    bedtimeRuntime.rate = r;
    if (bedtimeAudioEl) {
      try { bedtimeAudioEl.playbackRate = r; } catch (_e) {}
    }
    renderBedtimeUI();
  }

  function toggleBedtimeLoopMode() {
    bedtimeRuntime.loopMode = bedtimeRuntime.loopMode === 'single' ? 'sequential' : 'single';
    renderBedtimeUI();
  }

  function toggleBedtimeLyrics() {
    bedtimeRuntime.lyricsOpen = !bedtimeRuntime.lyricsOpen;
    renderBedtimeUI();
  }

  function openBedtimeModal(trackIdx) {
    if (typeof trackIdx === 'number') {
      playBedtimeTrack(trackIdx, false);
    } else {
      renderBedtimeUI();
    }
    var overlay = doc.getElementById('bedtimeOverlay');
    if (!overlay) return;
    overlay.hidden = false;
    overlay.setAttribute('aria-hidden', 'false');
  }

  function closeBedtimeModal() {
    var overlay = doc.getElementById('bedtimeOverlay');
    if (!overlay) return;
    overlay.hidden = true;
    overlay.setAttribute('aria-hidden', 'true');
  }

  function isDrillTransShown(id, subIds) {
    if (state.showDrillTrans) return true;
    if (state.revealedDrills && state.revealedDrills[id] !== undefined) {
      return !!state.revealedDrills[id];
    }
    if (Array.isArray(subIds) && subIds.length > 0) {
      for (var i = 0; i < subIds.length; i += 1) {
        if (!state.drillAnswers || state.drillAnswers[subIds[i]] === undefined) return false;
      }
      return true;
    }
    return !!(state.drillAnswers && state.drillAnswers[id] !== undefined);
  }

  function isTranscriptShown(drill) {
    if (!drill || !drill.audioSrc) return true;
    if (state.revealedTranscripts && state.revealedTranscripts[drill.id] !== undefined) {
      return !!state.revealedTranscripts[drill.id];
    }
    return !!(state.drillAnswers && state.drillAnswers[drill.id] !== undefined);
  }

  function renderListeningPlayerHtml(drill) {
    var isCurrent = listenRuntime.activeId === drill.id;
    var isPlaying = isCurrent && listenRuntime.isPlaying;
    var curSec = isCurrent ? listenRuntime.currentTime : 0;
    var fallbackDur = parseDurationLabel(drill.durationLabel);
    var durSec = (isCurrent && listenRuntime.duration > 0) ? listenRuntime.duration : fallbackDur;
    var seekVal = durSec > 0 ? Math.min(1000, Math.max(0, Math.round((curSec / durSec) * 1000))) : 0;
    var rate = listenRuntime.rate || 1;
    var idEsc = escapeHtml(drill.id);

    return '' +
      '<div class="listen-player' + (isPlaying ? ' is-playing' : '') + ' no-print" data-listen-player="' + idEsc + '">' +
        '<div class="listen-player-top">' +
          '<button type="button" class="listen-play-btn" data-listen-toggle="' + idEsc + '" aria-label="播放或暂停听力录音">' + (isPlaying ? '⏸ 暂停' : '▶ 播放录音') + '</button>' +
          '<button type="button" class="mini-btn listen-ctrl-btn" data-listen-back="' + idEsc + '" title="倒退 5 秒">↺ -5s</button>' +
          '<button type="button" class="mini-btn listen-ctrl-btn" data-listen-replay="' + idEsc + '" title="从头重听本题">🔁 重听本题</button>' +
          '<span class="listen-time" data-listen-time="' + idEsc + '">' + formatAudioTime(curSec) + ' / ' + formatAudioTime(durSec) + '</span>' +
        '</div>' +
        '<div class="listen-seek-row">' +
          '<input type="range" class="listen-seekbar" data-listen-seek="' + idEsc + '" min="0" max="1000" value="' + seekVal + '" aria-label="听力进度条">' +
        '</div>' +
        '<div class="listen-speed-row">' +
          '<div class="listen-speed-group">' +
            '<span class="listen-speed-label">语速</span>' +
            '<button type="button" class="mini-btn listen-rate-btn' + (rate === 0.85 ? ' active' : '') + '" data-listen-rate="0.85">0.85x</button>' +
            '<button type="button" class="mini-btn listen-rate-btn' + (rate === 1 ? ' active' : '') + '" data-listen-rate="1">1.0x</button>' +
            '<button type="button" class="mini-btn listen-rate-btn' + (rate === 1.15 ? ' active' : '') + '" data-listen-rate="1.15">1.15x</button>' +
          '</div>' +
          '<span class="listen-speed-label">🎧 真题语速盲听 · 真人语音</span>' +
        '</div>' +
      '</div>';
  }

  function renderDrillCard(drill) {
    var chosen = state.drillAnswers[drill.id];
    var answered = chosen !== undefined;
    var showTrans = isDrillTransShown(drill.id);
    var transCls = showTrans ? '' : ' is-hidden-trans';
    var isListening = !!drill.audioSrc;
    var showTranscript = isTranscriptShown(drill);
    var transcriptCls = showTranscript ? '' : ' is-hidden-transcript';

    var passageHtml = '';
    if (drill.passageEn) {
      passageHtml = '<div class="drill-passage-box">' +
        '<div class="bi-en">' + annotateEnglish(drill.passageEn) + '</div>' +
        '<div class="bi-zh drill-trans-target' + transCls + '">' + escapeHtml(drill.passageZh) + '</div>' +
      '</div>';
    } else if (isListening) {
      var transcriptLinesHtml = '';
      if (Array.isArray(drill.transcript) && drill.transcript.length > 0) {
        transcriptLinesHtml = drill.transcript.map(function (line) {
          return '<div class="transcript-line' + (line.isKey ? ' is-key' : '') + '">' +
            '<div class="bi-en">' +
              '<span class="transcript-speaker">' + escapeHtml(line.speaker) + ':</span>' +
              annotateEnglish(line.en) +
              (line.isKey ? '<span class="transcript-key-badge">考点关键句</span>' : '') +
            '</div>' +
            '<div class="bi-zh drill-trans-target' + transCls + '">' + escapeHtml(line.zh) + '</div>' +
          '</div>';
        }).join('');
      } else if (drill.audioCueEn) {
        transcriptLinesHtml = '<div class="transcript-line is-key">' +
          '<div class="bi-en">' + annotateEnglish(drill.audioCueEn) + '</div>' +
          '<div class="bi-zh drill-trans-target' + transCls + '">' + escapeHtml(drill.audioCueZh) + '</div>' +
        '</div>';
      }

      var transToggleBtnHtml = (!answered && !state.showDrillTrans)
        ? '<button type="button" class="mini-btn' + (showTrans ? ' is-shown' : '') + '" data-toggle-drill-trans="' + escapeHtml(drill.id) + '">' + (showTrans ? '🙈 隐藏本题译文' : '👁️ 查看本题中文译文') + '</button>'
        : '';

      passageHtml = renderListeningPlayerHtml(drill) +
        '<div class="listen-blind-hint no-print">' +
          (answered
            ? '✅ 已作答：下方已自动展开完整英文听力原文（绿框为出题关键句）、中文译文与逐项解析，可边重播音频边对照精听。'
            : '🎧 真盲听实战：默认已隐藏听力英文原文、英文提问与选项中文译文。请先播录音并纵扫下方 A/B/C/D 选项差异（点虚线单词可查生词），选定答案后自动展开原文精讲。') +
        '</div>' +
        '<div class="listen-toggle-row no-print">' +
          '<button type="button" class="mini-btn' + (showTranscript ? ' is-shown' : '') + '" data-toggle-transcript="' + escapeHtml(drill.id) + '">' + (showTranscript ? '🙈 收起听力原文与提问' : '📜 查看听力英文原文与提问') + '</button>' +
          transToggleBtnHtml +
        '</div>' +
        '<div class="listen-transcript-box' + transcriptCls + '">' +
          '<div class="listen-transcript-head">📜 完整听力原文（绿框高亮为转折/出题关键句）</div>' +
          transcriptLinesHtml +
        '</div>';
    } else if (drill.audioCueEn) {
      passageHtml = '<div class="drill-passage-box">' +
        '<div class="bi-en">' + annotateEnglish(drill.audioCueEn) + '</div>' +
        '<div class="bi-zh drill-trans-target' + transCls + '">' + escapeHtml(drill.audioCueZh) + '</div>' +
      '</div>';
    }

    var optionsHtml = '';
    for (var i = 0; i < drill.options.length; i += 1) {
      var opt = drill.options[i];
      var cls = 'option-btn';
      if (answered) {
        if (i === chosen && i === drill.correct) cls += ' selected-correct';
        else if (i === chosen && i !== drill.correct) cls += ' selected-wrong';
        else if (i === drill.correct) cls += ' show-answer-correct';
      }
      optionsHtml += '<button type="button" class="' + cls + '" data-drill-id="' + escapeHtml(drill.id) + '" data-opt-idx="' + i + '">' +
        '<div class="option-en">' + annotateEnglish(opt.en) + '</div>' +
        '<div class="option-zh drill-trans-target' + transCls + '">' + escapeHtml(opt.zh) + '</div>' +
      '</button>';
    }

    var drillTransBtnHtml = (!isListening && !answered && !state.showDrillTrans)
      ? '<button type="button" class="mini-btn drill-trans-btn' + (showTrans ? ' active' : '') + '" data-toggle-drill-trans="' + escapeHtml(drill.id) + '">' + (showTrans ? '🙈 隐藏本题译文' : '👁️ 点击查看本题译文') + '</button>'
      : '';

    var questionBoxCls = 'drill-question-box' + (isListening ? transcriptCls : '');

    return '<div class="drill-card" id="drill-' + escapeHtml(drill.id) + '">' +
      '<div class="drill-head-row">' +
        '<span class="drill-tag">' + escapeHtml(drill.tag) + '</span>' +
        '<div class="drill-head-actions no-print">' +
          drillTransBtnHtml +
          '<button type="button" class="ai-trigger-btn" data-ai-drill="' + escapeHtml(drill.id) + '">🤖 让 AI 讲透这题</button>' +
        '</div>' +
      '</div>' +
      passageHtml +
      '<div class="' + questionBoxCls + '">' +
        '<div class="drill-question-en">' + (isListening ? 'Question: ' : '') + annotateEnglish(drill.questionEn) + '</div>' +
        '<div class="bi-zh drill-trans-target' + transCls + '">' + escapeHtml(drill.questionZh) + '</div>' +
      '</div>' +
      '<div class="option-list">' + optionsHtml + '</div>' +
      '<div class="drill-explain' + (answered ? ' open' : '') + '">' +
        '<strong>逐项解析：</strong>' + annotateMixedText(drill.explanation) +
      '</div>' +
    '</div>';
  }

  function renderReplacementCard(rep) {
    return '<div class="replace-card">' +
      '<div class="replace-head"><h4 class="replace-title">' + escapeHtml(rep.title) + '</h4></div>' +
      '<div class="replace-block rb-minefield">' +
        '<div class="rb-label">1. 换词语法雷区</div>' +
        '<div class="card-body">' + annotateMixedText(rep.minefield) + '</div>' +
      '</div>' +
      '<div class="replace-block rb-plain">' +
        '<div class="rb-label">2. 原土句（中英对照）</div>' +
        '<div class="bi-en">' + annotateEnglish(rep.plainEn) + '</div>' +
        '<div class="bi-zh">' + escapeHtml(rep.plainZh) + '</div>' +
      '</div>' +
      '<div class="replace-block rb-wrong">' +
        '<div class="rb-label">3. ❌ 非母语典型错换（硬塞单词必扣分）</div>' +
        '<div class="bi-en">' + escapeHtml(rep.wrongEn) + '</div>' +
        '<div class="bi-zh">' + annotateMixedText(rep.wrongReason) + '</div>' +
      '</div>' +
      '<div class="replace-block rb-safe">' +
        '<div class="rb-label">4. ✅ 连皮带肉安全整句替换</div>' +
        '<div class="rb-sub-tier">' +
          '<div class="track-tag">✨ 高分版</div>' +
          '<div class="bi-en">' + annotateEnglish(rep.highEn) + '</div>' +
          '<div class="bi-zh">' + escapeHtml(rep.highZh) + '</div>' +
          '<div class="rb-formula">' + escapeHtml(rep.highFormula) + '</div>' +
        '</div>' +
        '<div class="rb-sub-tier">' +
          '<div class="track-tag">🛡️ 忘词保底版</div>' +
          '<div class="bi-en">' + annotateEnglish(rep.lowEn) + '</div>' +
          '<div class="bi-zh">' + escapeHtml(rep.lowZh) + '</div>' +
          '<div class="rb-formula">' + escapeHtml(rep.lowFormula) + '</div>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  function renderVocabCard(item) {
    var mastered = !!state.masteredWords[item.id];
    var hideCls = state.hideVocabCn ? ' hide-cn' : '';
    var backupHtml = item.backupEn
      ? '<span class="vocab-backup-tag">🛡️ 保底：' + escapeHtml(item.backupEn) + '（' + escapeHtml(item.backupZh) + '）</span>'
      : '';
    var polyHtml = (item.commonMeaning && item.examMeaning)
      ? '<div class="polysemy-row">' +
          '<span class="poly-common">常见义：' + escapeHtml(item.commonMeaning) + '</span>' +
          '<span class="poly-exam" title="遮罩模式下点击偷看">考场僻义：' + escapeHtml(item.examMeaning) + '</span>' +
        '</div>'
      : '';
    return '<div class="vocab-card' + (mastered ? ' is-mastered' : '') + hideCls + '" data-word-id="' + escapeHtml(item.id) + '">' +
      '<div class="vocab-card-top">' +
        '<div class="vocab-term-line">' +
          '<span class="vocab-word">' + annotateEnglish(item.word) + '</span>' +
          '<button type="button" class="vocab-speak-btn no-print" data-speak-word="' + escapeHtml(item.word) + '" title="朗读单词发音" aria-label="朗读 ' + escapeHtml(item.word) + ' 发音">🔊</button>' +
          '<span class="vocab-phonetic-inline">' + escapeHtml(item.phonetic) + '</span>' +
          '<span class="vocab-pos-inline">' + escapeHtml(item.pos) + '</span>' +
          backupHtml +
        '</div>' +
        '<button type="button" class="master-btn" data-toggle-master="' + escapeHtml(item.id) + '">' + (mastered ? '✓ 已熟' : '标为已熟') + '</button>' +
      '</div>' +
      polyHtml +
      '<div class="vocab-meaning-wrap">' +
        '<div class="vocab-zh-main" title="遮罩模式下点击偷看">' + escapeHtml(item.zh) + '</div>' +
        '<div class="vocab-usage-inline">用法：' + annotateMixedText(item.usage) + '</div>' +
      '</div>' +
      '<div class="vocab-example-box">' +
        '<div class="bi-en">' + annotateEnglish(item.exampleEn) + '</div>' +
        '<div class="bi-zh vocab-example-zh" title="遮罩模式下点击偷看">' + escapeHtml(item.exampleZh) + '</div>' +
      '</div>' +
    '</div>';
  }

  function renderSkeletonItem(item, simpleOnly) {
    var highHtml = simpleOnly
      ? ''
      : '<div class="track-row track-high">' +
          '<div class="track-tag">✨ 高分版</div>' +
          '<div class="bi-en">' + annotateEnglish(item.highEn) + '</div>' +
        '</div>';
    return '<div class="skeleton-item">' +
      '<div class="skeleton-role">' + escapeHtml(item.role) + '</div>' +
      highHtml +
      '<div class="track-row track-low">' +
        '<div class="track-tag">🛡️ 忘词保底版</div>' +
        '<div class="bi-en">' + annotateEnglish(item.lowEn) + '</div>' +
      '</div>' +
      '<div class="bi-zh">中文对应：' + escapeHtml(item.zh) + '</div>' +
      '<div class="slot-warning"><strong>槽位词性警示：</strong>' + annotateMixedText(item.slotNote) + '</div>' +
    '</div>';
  }

  /* ================================================================
     渲染阶段一：长线筑基期
     ================================================================ */
  function renderStage1() {
    var st = DATA.stage1;
    var s1a = st.sec1A;
    var pCount = getMasteredCount(s1a.polysemyWords);
    var html = '<div class="stage-header">' +
      '<div class="stage-kicker">' + escapeHtml(st.kicker) + '</div>' +
      '<h2 class="stage-title">' + escapeHtml(st.title) + '</h2>' +
      '<p class="stage-subtitle">' + escapeHtml(st.subtitle) + '</p>' +
    '</div>' + renderToc(st.toc, 1);

    // 1-1 16 熟词僻义
    html += '<section class="section-block" id="sec-1a">' +
      '<div class="block-head"><h3 class="block-title">' + escapeHtml(s1a.title) + '</h3><span class="block-badge">' + escapeHtml(s1a.badge) + '</span></div>' +
      '<p class="block-desc">' + escapeHtml(s1a.desc) + '</p>' +
      '<div class="vocab-toolbar">' +
        '<div class="vocab-stats">熟词僻义已熟：<strong>' + pCount + ' / ' + s1a.polysemyWords.length + ' 词</strong></div>' +
        '<div class="vocab-toolbar-actions">' +
          '<button type="button" class="mini-btn' + (state.hideVocabCn ? ' active' : '') + '" data-action="toggle-vocab-cn">' + (state.hideVocabCn ? '👁️ 恢复显示中文' : '🙈 隐藏中文自测') + '</button>' +
        '</div>' +
      '</div>' +
      '<div class="vocab-grid">' + s1a.polysemyWords.map(renderVocabCard).join('') + '</div>' +
      renderSectionDoneBtn('sec-1a') +
    '</section>';

    // 1-2 长难句卸妆抓主干
    var s1b = st.sec1B;
    html += '<section class="section-block" id="sec-1b">' +
      '<div class="block-head"><h3 class="block-title">' + escapeHtml(s1b.title) + '</h3><span class="block-badge">' + escapeHtml(s1b.badge) + '</span></div>' +
      '<p class="block-desc">' + escapeHtml(s1b.desc) + '</p>' +
      '<div class="card-accent">' +
        s1b.steps.map(function (sp) {
          return '<div style="margin-bottom:8px;"><strong>' + escapeHtml(sp.step) + '：</strong>' + annotateMixedText(sp.rule) + '</div>';
        }).join('') +
      '</div>';

    s1b.sentences.forEach(function (sent) {
      var isOpen = !!(state.openLayers && state.openLayers[sent.id]);
      html += '<div class="card">' +
        '<h4 class="card-title">' + escapeHtml(sent.title) + '</h4>' +
        '<div class="bi-en">' + annotateEnglish(sent.en) + '</div>' +
        '<div class="bi-zh">' + escapeHtml(sent.zh) + '</div>' +
        '<button type="button" class="mini-btn layer-toggle-btn" data-toggle-layer="' + escapeHtml(sent.id) + '">' + (isOpen ? '收起四步拆干 ▲' : '展开四步拆干 ▼') + '</button>' +
        '<div class="layer-box' + (isOpen ? ' open' : '') + '" id="layer-' + escapeHtml(sent.id) + '">' +
          sent.layers.map(function (ly) {
            return '<div class="layer-step"><div class="layer-step-title">' + escapeHtml(ly.title) + '</div><div class="card-body">' + annotateMixedText(ly.text) + '</div></div>';
          }).join('') +
        '</div>' +
      '</div>';
    });

    html += '<h4 class="sub-heading">长难句主干实战（选项内点词绝对防误触）</h4>' +
      s1b.drills.map(renderDrillCard).join('') +
      renderSectionDoneBtn('sec-1b') +
    '</section>';

    // 1-3 影子跟读法与 12 周打卡
    var s1c = st.sec1C;
    html += '<section class="section-block" id="sec-1c">' +
      '<div class="block-head"><h3 class="block-title">' + escapeHtml(s1c.title) + '</h3><span class="block-badge">' + escapeHtml(s1c.badge) + '</span></div>' +
      '<p class="block-desc">' + escapeHtml(s1c.desc) + '</p>' +
      '<div class="card">' +
        s1c.methodSteps.map(function (ms) {
          return '<div style="margin-bottom:7px;"><strong>' + escapeHtml(ms.title) + '：</strong>' + escapeHtml(ms.desc) + '</div>';
        }).join('') +
        '<div class="demo-box">' +
          '<div class="demo-label">' + escapeHtml(s1c.sampleScript.title) + '</div>' +
          '<div class="bi-en">' + annotateEnglish(s1c.sampleScript.en) + '</div>' +
          '<div class="bi-zh">' + escapeHtml(s1c.sampleScript.zh) + '</div>' +
        '</div>' +
      '</div>' +
      '<h4 class="sub-heading">12 周循序磨耳打卡清单（点击卡片勾选存进度）</h4>' +
      renderCheckListGrid(s1c.weeks) +
      renderSectionDoneBtn('sec-1c') +
    '</section>';

    html += renderStageFooter(1);
    doc.getElementById('stage-1').innerHTML = html;
  }

  /* ================================================================
     渲染阶段二：半程强化期
     ================================================================ */
  function renderStage2() {
    var st = DATA.stage2;
    var syl = DATA.syllabus[state.cetLevel || 'cet6'];
    var html = '<div class="stage-header">' +
      '<div class="stage-kicker">' + escapeHtml(st.kicker) + '</div>' +
      '<h2 class="stage-title">' + escapeHtml(st.title) + '</h2>' +
      '<p class="stage-subtitle">' + escapeHtml(st.subtitle) + '</p>' +
    '</div>' + renderToc(st.toc, 2);

    // 2-1 阅读四大母题
    var s2a = st.sec2A;
    html += '<section class="section-block" id="sec-2a">' +
      '<div class="block-head"><h3 class="block-title">' + escapeHtml(s2a.title) + '</h3><span class="block-badge">' + escapeHtml(s2a.badge) + '</span></div>' +
      '<p class="block-desc">' + escapeHtml(s2a.desc) + '</p>';
    s2a.rules.forEach(function (r) {
      html += '<div class="card">' +
        '<h4 class="card-title">' + escapeHtml(r.title) + '</h4>' +
        '<div class="signal-chip" style="margin-bottom:8px;">' + annotateMixedText(r.signals) + '</div>' +
        '<div class="demo-box">' +
          r.lines.map(function (ln) {
            return '<div class="demo-line"><div class="bi-en">' + annotateEnglish(ln.en) + '</div><div class="bi-zh">' + escapeHtml(ln.zh) + '</div></div>';
          }).join('') +
        '</div>' +
      '</div>';
    });
    html += '<h4 class="sub-heading">阅读母题实战（2 题双语）</h4>' +
      s2a.drills.map(renderDrillCard).join('') +
      renderSectionDoneBtn('sec-2a') +
    '</section>';

    // 2-2 听力四步精听与分考纲重点
    var s2b = st.sec2B;
    var primaryFocus = state.cetLevel === 'cet4' ? s2b.cet4Focus : s2b.cet6Focus;
    var secondaryFocus = state.cetLevel === 'cet4' ? s2b.cet6Focus : s2b.cet4Focus;
    html += '<section class="section-block" id="sec-2b">' +
      '<div class="block-head"><h3 class="block-title">' + escapeHtml(s2b.title) + '</h3><span class="block-badge">' + escapeHtml(s2b.badge) + '</span></div>' +
      '<p class="block-desc">' + escapeHtml(syl.listeningHint) + '</p>' +
      '<div class="card">' +
        '<h4 class="card-title">听力四步精听法</h4>' +
        s2b.steps.map(function (sp) {
          return '<div style="margin-bottom:6px;"><strong>' + escapeHtml(sp.title) + '：</strong>' + escapeHtml(sp.desc) + '</div>';
        }).join('') +
      '</div>' +
      '<div class="card-accent">' +
        '<h4 class="card-title">🎯 当前考纲主攻：' + escapeHtml(primaryFocus.title) + '</h4>' +
        '<p class="card-body" style="margin-bottom:8px;">' + escapeHtml(primaryFocus.desc) + '</p>' +
        primaryFocus.tips.map(function (t) { return '<div class="card-body">• ' + annotateMixedText(t) + '</div>'; }).join('') +
      '</div>' +
      '<div class="card">' +
        '<h4 class="card-title">参考对比：' + escapeHtml(secondaryFocus.title) + '</h4>' +
        '<p class="card-body">' + escapeHtml(secondaryFocus.desc) + '</p>' +
      '</div>';

    s2b.signalGroups.forEach(function (g) {
      html += '<div class="card">' +
        '<h4 class="card-title">' + escapeHtml(g.label) + '</h4>' +
        '<div class="signal-list">' +
          g.items.map(function (it) {
            return '<span class="signal-chip">' + annotateEnglish(it.en) + ' <span style="color:var(--text-muted);">— ' + escapeHtml(it.zh) + '</span></span>';
          }).join('') +
        '</div>' +
      '</div>';
    });
    if (Array.isArray(s2b.drills) && s2b.drills.length > 0) {
      html += '<h4 class="sub-heading">🎧 听力真题盲听实战（长对话 + 学术讲座｜默认隐藏原文与提问）</h4>' +
        s2b.drills.map(renderDrillCard).join('');
    }
    html += renderSectionDoneBtn('sec-2b') + '</section>';

    // 2-3 写作防错底线 & 前 5 组整块替换
    var s2c = st.sec2C;
    html += '<section class="section-block" id="sec-2c">' +
      '<div class="block-head"><h3 class="block-title">' + escapeHtml(s2c.title) + '</h3><span class="block-badge">' + escapeHtml(s2c.badge) + '</span></div>' +
      '<p class="block-desc">' + escapeHtml(s2c.desc) + '</p>' +
      '<div class="card-danger">' +
        '<h4 class="card-title">写作造句三条零容错底线</h4>' +
        s2c.redlines.map(function (rl) { return '<div class="card-body" style="margin-bottom:5px;">' + annotateMixedText(rl) + '</div>'; }).join('') +
      '</div>' +
      s2c.replacementsPart1.map(renderReplacementCard).join('') +
      renderSectionDoneBtn('sec-2c') +
    '</section>';

    // 2-4 翻译中英句法转换
    var s2d = st.sec2D;
    html += '<section class="section-block" id="sec-2d">' +
      '<div class="block-head"><h3 class="block-title">' + escapeHtml(s2d.title) + '</h3><span class="block-badge">' + escapeHtml(s2d.badge) + '</span></div>' +
      '<p class="block-desc">' + escapeHtml(s2d.desc) + '</p>' +
      '<div class="card-accent">' +
        s2d.principles.map(function (p) { return '<div class="card-body" style="margin-bottom:5px;">' + annotateMixedText(p) + '</div>'; }).join('') +
      '</div>' +
      s2d.patterns.map(function (pt) {
        return '<div class="card">' +
          '<h4 class="card-title">' + escapeHtml(pt.label) + '</h4>' +
          '<div class="bi-zh" style="font-weight:600;color:var(--text);">中文：' + escapeHtml(pt.zh) + '</div>' +
          '<div class="bi-en" style="margin-top:4px;">英文：' + annotateEnglish(pt.en) + '</div>' +
          '<div class="slot-warning">' + annotateMixedText(pt.note) + '</div>' +
        '</div>';
      }).join('') +
      renderSectionDoneBtn('sec-2d') +
    '</section>';

    html += renderStageFooter(2);
    doc.getElementById('stage-2').innerHTML = html;
    syncListeningPlayerUI();
  }

  /* ================================================================
     渲染阶段三：考前一个月突破期
     ================================================================ */
  function renderStage3() {
    var st = DATA.stage3;
    var s3a = st.sec3A;
    var html = '<div class="stage-header">' +
      '<div class="stage-kicker">' + escapeHtml(st.kicker) + '</div>' +
      '<h2 class="stage-title">' + escapeHtml(st.title) + '</h2>' +
      '<p class="stage-subtitle">' + escapeHtml(st.subtitle) + '</p>' +
    '</div>' + renderToc(st.toc, 3);

    // 3-1 黄金倒序与 4 周复盘
    html += '<section class="section-block" id="sec-3a">' +
      '<div class="block-head"><h3 class="block-title">' + escapeHtml(s3a.title) + '</h3><span class="block-badge">' + escapeHtml(s3a.badge) + '</span></div>' +
      '<p class="block-desc">' + escapeHtml(s3a.desc) + '</p>' +
      '<table class="trans-compare-table"><thead><tr><th>顺位</th><th>题型</th><th>单题分值/权重</th><th>建议耗时</th><th>实战策略</th></tr></thead><tbody>' +
      s3a.orderTable.map(function (row) {
        return '<tr><td><strong>' + escapeHtml(row.step) + '</strong></td><td>' + escapeHtml(row.item) + '</td><td>' + escapeHtml(row.score) + '</td><td>' + escapeHtml(row.time) + '</td><td>' + escapeHtml(row.strategy) + '</td></tr>';
      }).join('') +
      '</tbody></table>' +
      '<h4 class="sub-heading">考前 1 个月四周刷题与复盘打卡</h4>' +
      renderCheckListGrid(s3a.weeks) +
      renderSectionDoneBtn('sec-3a') +
    '</section>';

    // 3-2 段落匹配 & 选词填空后缀表
    var s3b = st.sec3B;
    var matchQIds = (s3b.questions || []).map(function (q) { return q.id; });
    var allMatchAnswered = matchQIds.every(function (id) { return state.drillAnswers[id] !== undefined; });
    var showMatchParasTrans = isDrillTransShown('s3_match_paras', matchQIds);
    var matchParasBtnHtml = (!allMatchAnswered && !state.showDrillTrans)
      ? '<button type="button" class="mini-btn drill-trans-btn' + (showMatchParasTrans ? ' active' : '') + ' no-print" data-toggle-drill-trans="s3_match_paras">' + (showMatchParasTrans ? '🙈 隐藏段落译文' : '👁️ 点击查看段落译文') + '</button>'
      : '';

    html += '<section class="section-block" id="sec-3b">' +
      '<div class="block-head"><h3 class="block-title">' + escapeHtml(s3b.title) + '</h3><span class="block-badge">' + escapeHtml(s3b.badge) + '</span></div>' +
      '<p class="block-desc">' + escapeHtml(s3b.desc) + '</p>' +
      '<div class="card-accent">' +
        s3b.tips.map(function (t) { return '<div class="card-body">• ' + annotateMixedText(t) + '</div>'; }).join('') +
      '</div>' +
      '<div class="card">' +
        '<div class="drill-head-row"><h4 class="card-title" style="margin:0;">双锚点扫读浓缩演练（3 段双语原文）</h4>' + matchParasBtnHtml + '</div>' +
        s3b.paragraphs.map(function (p) {
          return '<div class="matching-para">' +
            '<div class="bi-en"><span class="matching-para-label">' + escapeHtml(p.label) + '</span>' + annotateEnglish(p.en) + '</div>' +
            '<div class="bi-zh drill-trans-target' + (showMatchParasTrans ? '' : ' is-hidden-trans') + '">' + escapeHtml(p.zh) + '</div>' +
          '</div>';
        }).join('') +
      '</div>';

    s3b.questions.forEach(function (q) {
      var chosen = state.drillAnswers[q.id];
      var answered = chosen !== undefined;
      var showTrans = isDrillTransShown(q.id);
      var qTransBtnHtml = (!answered && !state.showDrillTrans)
        ? '<button type="button" class="mini-btn drill-trans-btn' + (showTrans ? ' active' : '') + '" data-toggle-drill-trans="' + escapeHtml(q.id) + '">' + (showTrans ? '🙈 隐藏本题译文' : '👁️ 点击查看本题译文') + '</button>'
        : '';
      var btnsHtml = q.options.map(function (lbl, idx) {
        var cls = 'match-pick-btn';
        if (answered) {
          if (idx === chosen && idx === q.correct) cls += ' selected-correct';
          else if (idx === chosen && idx !== q.correct) cls += ' selected-wrong';
          else if (idx === q.correct) cls += ' show-answer-correct';
        }
        return '<button type="button" class="' + cls + '" data-drill-id="' + escapeHtml(q.id) + '" data-opt-idx="' + idx + '">' + escapeHtml(lbl) + '</button>';
      }).join('');
      html += '<div class="drill-card">' +
        '<div class="drill-head-row">' +
          '<span class="drill-tag">段落匹配实战</span>' +
          '<div class="drill-head-actions no-print">' +
            qTransBtnHtml +
            '<button type="button" class="ai-trigger-btn" data-ai-match="' + escapeHtml(q.id) + '">🤖 让 AI 讲透双锚点</button>' +
          '</div>' +
        '</div>' +
        '<div class="drill-question-en">' + annotateEnglish(q.en) + '</div>' +
        '<div class="bi-zh drill-trans-target' + (showTrans ? '' : ' is-hidden-trans') + '">' + escapeHtml(q.zh) + '</div>' +
        '<div class="matching-btn-row">' + btnsHtml + '</div>' +
        '<div class="drill-explain' + (answered ? ' open' : '') + '"><strong>匹配解析：</strong>' + annotateMixedText(q.explanation) + '</div>' +
      '</div>';
    });

    html += '<h4 class="sub-heading">选词填空四大词性后缀速判表</h4>' +
      '<table class="trans-compare-table"><thead><tr><th>词性</th><th>高频后缀特征</th><th>考场空位判别线索</th><th>高频例词（中英）</th></tr></thead><tbody>' +
      s3b.suffixTable.map(function (row) {
        return '<tr><td><strong>' + escapeHtml(row.pos) + '</strong></td><td><code>' + escapeHtml(row.suffixes) + '</code></td><td>' + annotateMixedText(row.clue) + '</td><td>' + annotateEnglish(row.sampleEn) + '<div class="bi-zh">' + escapeHtml(row.sampleZh) + '</div></td></tr>';
      }).join('') +
      '</tbody></table>' +
      renderSectionDoneBtn('sec-3b') +
    '</section>';

    // 3-3 四大设坑套路错题诊断
    var s3c = st.sec3C;
    html += '<section class="section-block" id="sec-3c">' +
      '<div class="block-head"><h3 class="block-title">' + escapeHtml(s3c.title) + '</h3><span class="block-badge">' + escapeHtml(s3c.badge) + '</span></div>' +
      '<p class="block-desc">' + escapeHtml(s3c.desc) + '</p>';
    s3c.traps.forEach(function (tr) {
      html += '<div class="card">' +
        '<h4 class="card-title">' + escapeHtml(tr.name) + '</h4>' +
        '<div class="bi-en">' + annotateEnglish(tr.en) + '</div>' +
        '<div class="bi-zh">' + escapeHtml(tr.zh) + '</div>' +
      '</div>';
    });
    html += '<h4 class="sub-heading">设坑错题诊断实战（2 题双语）</h4>' +
      s3c.drills.map(renderDrillCard).join('') +
      renderSectionDoneBtn('sec-3c') +
    '</section>';

    // 3-4 后5组替换与翻译三层拆干
    var s3d = st.sec3D;
    html += '<section class="section-block" id="sec-3d">' +
      '<div class="block-head"><h3 class="block-title">' + escapeHtml(s3d.title) + '</h3><span class="block-badge">' + escapeHtml(s3d.badge) + '</span></div>' +
      '<p class="block-desc">' + escapeHtml(s3d.desc) + '</p>' +
      s3d.replacementsPart2.map(renderReplacementCard).join('') +
      '<h4 class="sub-heading">真题长句三层双语拆干训练（点开对比保底 vs 高分）</h4>';

    s3d.transDrills.forEach(function (td) {
      var isOpen = !!(state.openLayers && state.openLayers[td.id]);
      html += '<div class="card">' +
        '<div class="drill-head-row"><h4 class="card-title" style="margin:0;">' + escapeHtml(td.title) + '</h4><button type="button" class="ai-trigger-btn no-print" data-ai-trans="' + escapeHtml(td.id) + '">🤖 让 AI 拆解主干</button></div>' +
        '<div class="bi-zh" style="font-size:15px;color:var(--text);font-weight:600;">中文原题：' + escapeHtml(td.sourceZh) + '</div>' +
        '<button type="button" class="mini-btn layer-toggle-btn" data-toggle-layer="' + escapeHtml(td.id) + '">' + (isOpen ? '收起三层拆干 ▲' : '展开三层拆干与双语译文 ▼') + '</button>' +
        '<div class="layer-box' + (isOpen ? ' open' : '') + '" id="layer-' + escapeHtml(td.id) + '">' +
          '<div class="layer-step"><div class="layer-step-title">第一层：剥出汉语主干</div><div class="card-body">' + annotateMixedText(td.layer1Core) + '</div></div>' +
          '<div class="layer-step"><div class="layer-step-title">第二层：🛡️ 忘词零错保底译文</div><div class="bi-en">' + annotateEnglish(td.layer2PlainEn) + '</div><div class="bi-zh">' + escapeHtml(td.layer2PlainZh) + '</div></div>' +
          '<div class="layer-step"><div class="layer-step-title">第三层：✨ 高分升级译文</div><div class="bi-en">' + annotateEnglish(td.layer3HighEn) + '</div><div class="bi-zh">' + escapeHtml(td.layer3HighZh) + '</div></div>' +
          '<div class="slot-warning"><strong>语法要点：</strong>' + annotateMixedText(td.analysis) + '</div>' +
        '</div>' +
      '</div>';
    });

    html += renderSectionDoneBtn('sec-3d') + '</section>';
    html += renderStageFooter(3);
    doc.getElementById('stage-3').innerHTML = html;
  }

  /* ================================================================
     渲染阶段四：考前一周决战期
     ================================================================ */
  function renderBedtimeEntryCard(stageNum) {
    if (!BEDTIME_TRACKS || BEDTIME_TRACKS.length === 0) return '';
    var doneCount = 0;
    for (var i = 0; i < BEDTIME_TRACKS.length; i += 1) {
      if (state.bedtimeFinished && state.bedtimeFinished[BEDTIME_TRACKS[i].id]) doneCount += 1;
    }
    var desc = stageNum === 5
      ? '考前最后阶段闭眼放音复习：5 轨连播囊括 30 核心词、真题盲听串烧、7 句作文骨架与 12 翻译词块，支持倍速与睡眠定时自动关闭。'
      : '睡前躺床不用盯屏幕！内置 5 轨真人双语/纯英磨耳朵（支持顺序连播、0.85x 舒缓语速与睡眠定时关闭）。';
    return '' +
      '<div class="bedtime-entry-card no-print">' +
        '<div class="bedtime-entry-info">' +
          '<div class="bedtime-entry-title">🌙 睡前磨耳朵 · 5 轨真人语音专辑（已听完 ' + doneCount + ' / ' + BEDTIME_TRACKS.length + ' 轨）</div>' +
          '<div class="bedtime-entry-desc">' + desc + '</div>' +
        '</div>' +
        '<button type="button" class="next-day-btn bedtime-entry-btn" data-open-bedtime="1">🎧 打开磨耳朵播放器</button>' +
      '</div>';
  }

  function renderStage4() {
    var st = DATA.stage4;
    var syl = DATA.syllabus[state.cetLevel || 'cet6'];
    var html = '<div class="stage-header">' +
      '<div class="stage-kicker">' + escapeHtml(st.kicker) + '</div>' +
      '<h2 class="stage-title">' + escapeHtml(st.title) + '</h2>' +
      '<p class="stage-subtitle">' + escapeHtml(st.subtitle) + '</p>' +
    '</div>' + renderToc(st.toc, 4) + renderBedtimeEntryCard(4);

    // 4-1 考前 7 天清单
    var s4a = st.sec4A;
    html += '<section class="section-block" id="sec-4a">' +
      '<div class="block-head"><h3 class="block-title">' + escapeHtml(s4a.title) + '</h3><span class="block-badge">' + escapeHtml(s4a.badge) + '</span></div>' +
      '<p class="block-desc">' + escapeHtml(s4a.desc) + '</p>' +
      renderCheckListGrid(s4a.days) +
      renderSectionDoneBtn('sec-4a') +
    '</section>';

    // 4-2 7句骨架 + 3篇范文 + 实时计词默写框
    var s4b = st.sec4B;
    html += '<section class="section-block" id="sec-4b">' +
      '<div class="block-head"><h3 class="block-title">' + escapeHtml(s4b.title) + '</h3><span class="block-badge">' + escapeHtml(s4b.badge) + '</span></div>' +
      '<p class="block-desc">' + escapeHtml(s4b.desc) + '</p>' +
      '<div class="vocab-toolbar">' +
        '<div class="vocab-stats">目标字数（' + escapeHtml(syl.short) + '）：<strong>' + escapeHtml(syl.essayTarget) + '</strong></div>' +
        '<button type="button" class="mini-btn' + (state.skeletonSimpleOnly ? ' active' : '') + '" data-action="toggle-skeleton-simple">' + (state.skeletonSimpleOnly ? '✨ 显示完整双轨骨架' : '🛡️ 考场只看忘词保底版') + '</button>' +
      '</div>';

    s4b.skeletonGroups.forEach(function (grp) {
      html += '<div class="skeleton-para-group"><h4 class="skeleton-para-title">' + escapeHtml(grp.paraTitle) + '</h4>' +
        grp.items.map(function (it) { return renderSkeletonItem(it, state.skeletonSimpleOnly); }).join('') +
      '</div>';
    });

    html += '<h4 class="sub-heading">3 篇逐句中英双语完整范文</h4>' +
      '<div class="essay-tabs">' +
      s4b.essays.map(function (es, idx) {
        return '<button type="button" class="mini-btn' + (state.activeEssayIdx === idx ? ' active' : '') + '" data-essay-tab="' + idx + '">' + escapeHtml(es.tabLabel) + '</button>';
      }).join('') +
      '</div>';

    s4b.essays.forEach(function (es, idx) {
      html += '<div class="essay-panel' + (state.activeEssayIdx === idx ? ' active' : '') + '">' +
        '<div class="essay-prompt-box">' +
          '<div class="bi-en">' + annotateEnglish(es.promptEn) + '</div>' +
          '<div class="bi-zh">' + escapeHtml(es.promptZh) + '</div>' +
        '</div>' +
        es.sentences.map(function (s) {
          return '<div class="essay-sentence-row">' +
            '<div class="bi-en"><span class="essay-sent-tag">' + escapeHtml(s.tag) + '</span>' + annotateEnglish(s.en) + '</div>' +
            '<div class="bi-zh">' + escapeHtml(s.zh) + '</div>' +
          '</div>';
        }).join('') +
      '</div>';
    });

    html += '<div class="practice-box">' +
      '<h4 class="card-title">作文实时计词默写框（自动随键盘实时保存）</h4>' +
      '<textarea class="practice-textarea" id="essayDraftInput" placeholder="直接在这里套用上方 7 句骨架默写一遍，目标 ' + escapeHtml(syl.essayTarget) + '...">' + escapeHtml(state.essayDraft || '') + '</textarea>' +
      '<div class="practice-meta">' +
        '<span id="essayWordCount">当前字数：0 词</span>' +
        '<div class="practice-meta-actions">' +
          '<button type="button" class="ai-trigger-btn no-print" data-ai-essay="1">🤖 让 AI 逐句批改并估分</button>' +
          '<button type="button" class="mini-btn" id="clearDraftBtn">清空重练</button>' +
        '</div>' +
      '</div>' +
    '</div>' + renderSectionDoneBtn('sec-4b') + '</section>';

    // 4-3 45 生死高频词总表
    var s4c = st.sec4C;
    var all45 = getAll45WordsList();
    var m45 = getMasteredCount(all45);
    var filtered = all45.filter(function (w) {
      if (state.vocabFilterCat !== 'all' && w.category !== state.vocabFilterCat) return false;
      if (state.vocabFilterUnmastered && state.masteredWords[w.id]) return false;
      return true;
    });

    html += '<section class="section-block" id="sec-4c">' +
      '<div class="block-head"><h3 class="block-title">' + escapeHtml(s4c.title) + '</h3><span class="block-badge">' + escapeHtml(s4c.badge) + '</span></div>' +
      '<p class="block-desc">' + escapeHtml(s4c.desc) + '</p>' +
      '<div class="vocab-toolbar">' +
        '<div class="vocab-stats">45 核心词已熟：<strong>' + m45 + ' / 45 词</strong>（当前显示 ' + filtered.length + ' 词）</div>' +
        '<div class="vocab-toolbar-actions">' +
          '<button type="button" class="mini-btn' + (state.vocabFilterUnmastered ? ' active' : '') + '" data-action="toggle-unmastered-only">' + (state.vocabFilterUnmastered ? '查看全部 45 词' : '只看未熟词') + '</button>' +
          '<button type="button" class="mini-btn' + (state.hideVocabCn ? ' active' : '') + '" data-action="toggle-vocab-cn">' + (state.hideVocabCn ? '👁️ 显示中文' : '🙈 隐藏中文自测') + '</button>' +
          '<button type="button" class="ai-trigger-btn no-print" data-ai-vocab-story="stage4">🤖 未熟词编双语短文</button>' +
        '</div>' +
      '</div>' +
      '<div class="vocab-filter-bar">' +
        '<button type="button" class="mini-btn' + (state.vocabFilterCat === 'all' ? ' active' : '') + '" data-vocab-cat="all">全部 (45)</button>' +
        '<button type="button" class="mini-btn' + (state.vocabFilterCat === 'attitude' ? ' active' : '') + '" data-vocab-cat="attitude">阅读态度 (15)</button>' +
        '<button type="button" class="mini-btn' + (state.vocabFilterCat === 'logic' ? ' active' : '') + '" data-vocab-cat="logic">因果转折 (15)</button>' +
        '<button type="button" class="mini-btn' + (state.vocabFilterCat === 'writing' ? ' active' : '') + '" data-vocab-cat="writing">写作双轨 (15)</button>' +
      '</div>' +
      '<div class="vocab-grid">' +
      (filtered.length > 0
        ? filtered.map(renderVocabCard).join('')
        : '<div class="card-accent">🎉 当前筛选条件下已全部掌握，棒！可切回「查看全部 45 词」复查。</div>') +
      '</div>' +
      renderSectionDoneBtn('sec-4c') +
    '</section>';

    // 4-4 汉译英 10 组整句 & 12 中国主题词块
    var s4d = st.sec4D;
    html += '<section class="section-block" id="sec-4d">' +
      '<div class="block-head"><h3 class="block-title">' + escapeHtml(s4d.title) + '</h3><span class="block-badge">' + escapeHtml(s4d.badge) + '</span></div>' +
      '<p class="block-desc">' + escapeHtml(s4d.desc) + '</p>' +
      '<table class="trans-compare-table"><thead><tr><th>常见场景</th><th>✨ 高分参考句</th><th>🛡️ 忘词“说人话”保底整句</th></tr></thead><tbody>' +
      s4d.hardVsPlain.map(function (row) {
        return '<tr><td><strong>' + escapeHtml(row.scene) + '</strong></td>' +
          '<td><div class="bi-en">' + annotateEnglish(row.hardEn) + '</div><div class="bi-zh">' + escapeHtml(row.hardZh) + '</div></td>' +
          '<td><div class="bi-en">' + annotateEnglish(row.plainEn) + '</div><div class="bi-zh">' + escapeHtml(row.plainZh) + '</div></td></tr>';
      }).join('') +
      '</tbody></table>' +
      '<div class="vocab-toolbar">' +
        '<div class="vocab-stats">12 个中国主题万能词块（遮蔽模式下点击英文可逐个偷看）</div>' +
        '<button type="button" class="mini-btn' + (state.hideChunkEn ? ' active' : '') + '" data-action="toggle-chunk-en">' + (state.hideChunkEn ? '👁️ 显示英文词块' : '🙈 遮住英文自测') + '</button>' +
      '</div>' +
      '<div class="cn-chunks-grid' + (state.hideChunkEn ? ' hide-en' : '') + '">' +
      s4d.chinaChunks.map(function (ck) {
        return '<div class="cn-chunk-card"><div class="cn-chunk-zh">' + escapeHtml(ck.zh) + '</div><div class="cn-chunk-en" title="点击偷看英文">' + annotateEnglish(ck.en) + '</div></div>';
      }).join('') +
      '</div>' +
      renderSectionDoneBtn('sec-4d') +
    '</section>';

    html += renderStageFooter(4);
    doc.getElementById('stage-4').innerHTML = html;
    updateEssayWordCount();
  }

  /* ================================================================
     智能个人生词扫盲 HTML（阶段五动态汇总）
     ================================================================ */
  function renderSmartVocabReviewHtml() {
    var polyUnmastered = DATA.stage1.sec1A.polysemyWords.filter(function (w) {
      return !state.masteredWords[w.id];
    });
    var core45Unmastered = getAll45WordsList().filter(function (w) {
      return !state.masteredWords[w.id];
    });
    var savedLemmas = (state.savedVocab || []).filter(function (lm) { return !!GLOSSARY[lm]; });

    var html = '<div class="card">' +
      '<div class="vocab-toolbar" style="margin-bottom:10px;">' +
        '<div class="vocab-stats">未熟熟词僻义：<strong>' + polyUnmastered.length + '</strong> ｜ 未熟45核心词：<strong>' + core45Unmastered.length + '</strong> ｜ 点词收藏生词本：<strong>' + savedLemmas.length + '</strong></div>' +
        '<button type="button" class="ai-trigger-btn no-print" data-ai-vocab-story="smart">🤖 用全部未熟/收藏词编短文</button>' +
      '</div>';

    if (polyUnmastered.length === 0 && core45Unmastered.length === 0 && savedLemmas.length === 0) {
      html += '<div class="card-accent" style="margin-bottom:0;">🎉 太稳了！16 个熟词僻义与 45 个核心词已全部标记“已熟”，生词本也已清空！</div>';
    } else {
      if (savedLemmas.length > 0) {
        html += '<h4 class="sub-heading" style="margin-top:4px;">⭐ 点词即查收藏生词本（' + savedLemmas.length + ' 词）</h4>' +
          '<div class="saved-chip-list">' +
          savedLemmas.map(function (lm) {
            var g = GLOSSARY[lm];
            return '<div class="saved-vocab-row">' +
              '<div><strong>' + annotateEnglish(lm) + '</strong> <button type="button" class="vocab-speak-btn no-print" data-speak-word="' + escapeHtml(lm) + '" title="朗读单词发音" aria-label="朗读 ' + escapeHtml(lm) + ' 发音">🔊</button> <span class="vocab-phonetic-inline">' + escapeHtml(g.phonetic) + '</span> <span class="vocab-pos-inline">' + escapeHtml(g.pos) + '</span><div class="bi-zh">' + escapeHtml(g.zh) + ' · ' + escapeHtml(g.usage) + '</div></div>' +
              '<button type="button" class="mini-btn no-print" data-remove-saved="' + escapeHtml(lm) + '">移除</button>' +
            '</div>';
          }).join('') +
          '</div>';
      }

      var combinedUnmastered = polyUnmastered.concat(core45Unmastered);
      if (combinedUnmastered.length > 0) {
        html += '<h4 class="sub-heading">📌 尚未标为已熟的核心词速览（共 ' + combinedUnmastered.length + ' 词，点右侧即可标熟消掉）</h4>' +
          '<div class="saved-chip-list">' +
          combinedUnmastered.map(function (w) {
            return '<div class="saved-vocab-row">' +
              '<div><strong>' + annotateEnglish(w.word) + '</strong> <button type="button" class="vocab-speak-btn no-print" data-speak-word="' + escapeHtml(w.word) + '" title="朗读单词发音" aria-label="朗读 ' + escapeHtml(w.word) + ' 发音">🔊</button> <span class="vocab-phonetic-inline">' + escapeHtml(w.phonetic) + '</span> <span class="vocab-pos-inline">' + escapeHtml(w.pos) + '</span><div class="bi-zh">' + escapeHtml(w.zh) + (w.examMeaning ? (' ｜ 考场僻义：' + escapeHtml(w.examMeaning)) : '') + '</div></div>' +
              '<button type="button" class="master-btn no-print" data-toggle-master="' + escapeHtml(w.id) + '">标为已熟</button>' +
            '</div>';
          }).join('') +
          '</div>';
      }
    }

    html += '</div>';
    return html;
  }

  /* ================================================================
     渲染阶段五：考前两天极限冲刺期
     ================================================================ */
  function renderStage5() {
    var st = DATA.stage5;
    var syl = DATA.syllabus[state.cetLevel || 'cet6'];
    var skGroups = DATA.stage4.sec4B.skeletonGroups;
    var allSkeleton = [];
    skGroups.forEach(function (g) { allSkeleton = allSkeleton.concat(g.items); });

    var html = '<div class="stage-header">' +
      '<div class="stage-kicker">' + escapeHtml(st.kicker) + '</div>' +
      '<h2 class="stage-title">' + escapeHtml(st.title) + '</h2>' +
      '<p class="stage-subtitle">' + escapeHtml(st.subtitle) + '</p>' +
    '</div>' + renderToc(st.toc, 5) + renderBedtimeEntryCard(5);

    // 5-1 倒数第 2 天
    var s5a = st.sec5A;
    html += '<section class="section-block" id="sec-5a">' +
      '<div class="block-head"><h3 class="block-title">' + escapeHtml(s5a.title) + '</h3><span class="block-badge">' + escapeHtml(s5a.badge) + '</span></div>' +
      '<div class="card">' +
        '<h4 class="card-title">阅读倒序与同义替换速览</h4>' +
        s5a.readingChecklist.map(function (c) { return '<div class="card-body" style="margin-bottom:5px;">• ' + annotateMixedText(c) + '</div>'; }).join('') +
      '</div>' +
      '<div class="card-accent">' +
        '<h4 class="card-title">听力预读竖扫横划 / 反义二选一 / 绝境包容取大口诀</h4>' +
        s5a.listeningTips.map(function (c) { return '<div class="card-body" style="margin-bottom:5px;">• ' + annotateMixedText(c) + '</div>'; }).join('') +
      '</div>' +
      s5a.drills.map(renderDrillCard).join('') +
      '<h4 class="sub-heading">写作前 4 句速背复查（引入 + 立场 + 归因 + 展开）</h4>' +
      allSkeleton.slice(0, 4).map(function (it) { return renderSkeletonItem(it, state.skeletonSimpleOnly); }).join('') +
      renderSectionDoneBtn('sec-5a') +
    '</section>';

    // 5-2 倒数第 1 天
    var s5b = st.sec5B;
    html += '<section class="section-block" id="sec-5b">' +
      '<div class="block-head"><h3 class="block-title">' + escapeHtml(s5b.title) + '</h3><span class="block-badge">' + escapeHtml(s5b.badge) + '</span></div>' +
      '<div class="card-danger">' +
        '<h4 class="card-title">考前最后 24 小时三条救命红线</h4>' +
        s5b.redlines.map(function (r) { return '<div class="card-body" style="margin-bottom:6px;">' + annotateMixedText(r) + '</div>'; }).join('') +
      '</div>' +
      '<h4 class="sub-heading">写作后 3 句合龙（辩证 + 协同举措 + Only in this way 倒装收尾）</h4>' +
      allSkeleton.slice(4, 7).map(function (it) { return renderSkeletonItem(it, state.skeletonSimpleOnly); }).join('') +
      renderSectionDoneBtn('sec-5b') +
    '</section>';

    // 5-3 考前最后 3 小时浓缩突击单 & 考场沙盘
    var s5c = st.sec5C;
    var timetable = state.cetLevel === 'cet4' ? s5c.timetables.cet4 : s5c.timetables.cet6;
    html += '<section class="section-block" id="sec-5c">' +
      '<div class="block-head"><h3 class="block-title">' + escapeHtml(s5c.title) + '</h3><span class="block-badge">' + escapeHtml(s5c.badge) + '</span></div>' +
      '<div class="vocab-toolbar no-print">' +
        '<div class="vocab-stats">7 句一张表（当前：' + (state.skeletonSimpleOnly ? '只看🛡️保底版' : '✨高分+🛡️保底双轨') + '）</div>' +
        '<button type="button" class="mini-btn' + (state.skeletonSimpleOnly ? ' active' : '') + '" data-action="toggle-skeleton-simple">' + (state.skeletonSimpleOnly ? '✨ 显示完整双轨' : '🛡️ 切换只看保底版') + '</button>' +
      '</div>' +
      '<table class="trans-compare-table"><thead><tr><th>句位功能</th><th>英文骨架（可点词即查）</th><th>中文对应</th></tr></thead><tbody>' +
      allSkeleton.map(function (it) {
        var enHtml = state.skeletonSimpleOnly
          ? '<div class="bi-en">🛡️ ' + annotateEnglish(it.lowEn) + '</div>'
          : '<div class="bi-en">✨ ' + annotateEnglish(it.highEn) + '</div><div class="bi-en" style="margin-top:4px;color:var(--text-muted);">🛡️ ' + annotateEnglish(it.lowEn) + '</div>';
        return '<tr><td><strong>' + escapeHtml(it.role) + '</strong></td><td>' + enHtml + '</td><td>' + escapeHtml(it.zh) + '</td></tr>';
      }).join('') +
      '</tbody></table>' +
      '<div class="card-warn">' +
        '<h4 class="card-title">交卷前 30 秒语法三查（防扣分硬伤）</h4>' +
        s5c.grammarThreeChecks.map(function (g) { return '<div class="card-body" style="margin-bottom:4px;">' + annotateMixedText(g) + '</div>'; }).join('') +
      '</div>' +
      '<h4 class="sub-heading">智能个人生词扫盲（自动汇总全站未熟词 + 生词本）</h4>' +
      '<div id="smartVocabDynamic">' + renderSmartVocabReviewHtml() + '</div>' +
      '<h4 class="sub-heading">费曼 6 问考场决策自检（展开答案自动存进度）</h4>' +
      s5c.feynman.map(function (item, i) {
        var fid = 'feyn-' + i;
        var isOpen = !!(state.openFeynman && state.openFeynman[fid]);
        return '<div class="feynman-item' + (isOpen ? ' open' : '') + '" data-feynman-id="' + fid + '">' +
          '<button type="button" class="feynman-q-btn" aria-expanded="' + (isOpen ? 'true' : 'false') + '">' +
            '<span>' + annotateMixedText(item.q) + '</span>' +
            '<span class="feynman-arrow">' + (isOpen ? '收起答案 ▲' : '展开自检 ▼') + '</span>' +
          '</button>' +
          '<div class="feynman-a">' + annotateMixedText(item.a) + '</div>' +
        '</div>';
      }).join('') +
      '<h4 class="sub-heading">' + escapeHtml(syl.short) + ' 考场逐分钟执行时间表（' + escapeHtml(syl.examTimeLabel) + '）</h4>' +
      '<div class="card"><div class="timeline-list">' +
      timetable.map(function (t) {
        return '<div class="timeline-item"><div class="timeline-time">' + escapeHtml(t.time) + '</div><div class="timeline-task">' + escapeHtml(t.task) + '</div><div class="timeline-note">' + escapeHtml(t.note) + '</div></div>';
      }).join('') +
      '</div></div>' +
      '<h4 class="sub-heading">进考场必带物品清单</h4>' +
      renderCheckListGrid(s5c.gearChecklist) +
      renderSectionDoneBtn('sec-5c') +
    '</section>';

    html += renderStageFooter(5);
    doc.getElementById('stage-5').innerHTML = html;
    syncListeningPlayerUI();
  }

  function renderAllStages() {
    renderStage1();
    renderStage2();
    renderStage3();
    renderStage4();
    renderStage5();
  }

  function updateEssayWordCount() {
    var area = doc.getElementById('essayDraftInput');
    var el = doc.getElementById('essayWordCount');
    if (!area || !el) return;
    var text = area.value.trim();
    var count = text ? text.split(/\s+/).length : 0;
    var syl = DATA.syllabus[state.cetLevel || 'cet6'];
    var status = count === 0
      ? '尚未开始默写'
      : (count < syl.essayMin ? ('还差 ' + (syl.essayMin - count) + ' 词到最低要求 ' + syl.essayMin) : (count <= syl.essayMax ? '✅ 处于理想字数区间' : '篇幅略长，注意收尾控制时间'));
    el.textContent = '当前字数：' + count + ' 词（' + syl.short + ' 目标 ' + syl.essayMin + '~' + syl.essayMax + ' 词 · ' + status + '）';
  }

  function applyTheme() {
    var isDark = state.theme === 'dark';
    doc.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
    var btn = doc.getElementById('btnThemeToggle');
    if (btn) btn.textContent = isDark ? '浅色纸感' : '护眼暗色';
    var bedDarkBtn = doc.getElementById('btnBedtimeDarkToggle');
    if (bedDarkBtn) {
      bedDarkBtn.textContent = isDark ? '☀️ 切回亮色' : '🌙 切暗色护眼';
      bedDarkBtn.classList.toggle('active', isDark);
    }
  }

  function applySyllabusUI() {
    var lvl = state.cetLevel === 'cet4' ? 'cet4' : 'cet6';
    var syl = DATA.syllabus[lvl];
    var b6 = doc.getElementById('btnCet6');
    var b4 = doc.getElementById('btnCet4');
    if (b6) {
      b6.classList.toggle('active', lvl === 'cet6');
      b6.setAttribute('aria-pressed', lvl === 'cet6' ? 'true' : 'false');
    }
    if (b4) {
      b4.classList.toggle('active', lvl === 'cet4');
      b4.setAttribute('aria-pressed', lvl === 'cet4' ? 'true' : 'false');
    }
    var bar = doc.getElementById('studyGuideBar');
    if (bar) bar.textContent = syl.guideBarText;
    var pt = doc.getElementById('printDocTitle');
    if (pt) pt.textContent = 'OpenCET · ' + syl.label + ' 考前速记单（全双语版）';
  }

  function computeRecommendedStage(dateStr) {
    if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
    var parts = dateStr.split('-');
    var exam = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    var now = new Date();
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var diffDays = Math.ceil((exam.getTime() - today.getTime()) / 86400000);
    var rec = 1;
    if (diffDays <= 2) rec = 5;
    else if (diffDays <= 7) rec = 4;
    else if (diffDays <= 30) rec = 3;
    else if (diffDays <= 90) rec = 2;
    else rec = 1;
    return { diffDays: diffDays, recStage: rec };
  }

  function applyExamCountdownUI() {
    var input = doc.getElementById('targetExamDateInput');
    if (input && input.value !== (state.targetExamDate || '')) {
      input.value = state.targetExamDate || '';
    }
    var badge = doc.getElementById('examCountdownBadge');
    var info = computeRecommendedStage(state.targetExamDate);
    var recStage = info ? info.recStage : null;

    if (badge) {
      if (!info) {
        badge.hidden = true;
        badge.textContent = '';
      } else {
        badge.hidden = false;
        badge.textContent = info.diffDays >= 0
          ? ('距考 ' + info.diffDays + ' 天 · 推荐阶段' + recStage)
          : ('已过目标日 ' + Math.abs(info.diffDays) + ' 天');
      }
    }

    var deskTabs = doc.querySelectorAll('#desktopNav .step-tab');
    for (var i = 0; i < deskTabs.length; i += 1) {
      var sVal = Number(deskTabs[i].getAttribute('data-stage'));
      deskTabs[i].classList.toggle('is-recommended', recStage === sVal);
    }
    var mobTabs = doc.querySelectorAll('#mobileNav .mob-tab');
    for (var j = 0; j < mobTabs.length; j += 1) {
      var mVal = Number(mobTabs[j].getAttribute('data-stage'));
      mobTabs[j].classList.toggle('is-recommended', recStage === mVal);
    }
  }

  function applyDrillTransButton() {
    var btn = doc.getElementById('btnDrillTransToggle');
    if (!btn) return;
    btn.textContent = state.showDrillTrans ? '练习译文：全部显示' : '练习译文：默认隐藏';
    btn.classList.toggle('is-active', !!state.showDrillTrans);
    btn.setAttribute('aria-pressed', state.showDrillTrans ? 'true' : 'false');
  }

  function applyAutoSpeakButton() {
    var btn = doc.getElementById('vocabAutoSpeakBtn');
    if (!btn) return;
    var on = !!state.autoSpeakWord;
    btn.textContent = on ? '🎧 点词自动读：开' : '🎧 点词自动读：关';
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  }

  function captureScrollPosition() {
    var sKey = String(state.activeStage || 1);
    var curY = Math.max(0, Math.round(global.scrollY || global.pageYOffset || 0));
    if (!isPlainObject(state.scrollYByStage)) state.scrollYByStage = { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 };
    state.scrollYByStage[sKey] = curY;

    var panel = doc.getElementById('stage-' + sKey);
    if (!panel) return;
    var secs = panel.querySelectorAll('.section-block');
    var headerEl = doc.querySelector('.site-header');
    var headerH = headerEl ? headerEl.getBoundingClientRect().height : 0;
    var foundId = '';
    for (var i = 0; i < secs.length; i += 1) {
      var rect = secs[i].getBoundingClientRect();
      if (rect.top <= headerH + 80) foundId = secs[i].id;
    }
    if (!foundId && secs.length > 0) foundId = secs[0].id;
    if (foundId) {
      state.lastSectionId = foundId;
      state.lastSectionLabel = getSectionLabelById(foundId);
    }
  }

  function hideScrollResumeBanner() {
    var b = doc.getElementById('scrollResumeBanner');
    if (b) b.hidden = true;
  }

  function showScrollResumeBanner(stageNum, y) {
    var b = doc.getElementById('scrollResumeBanner');
    var t = doc.getElementById('scrollResumeText');
    if (!b || !t) return;
    var label = state.lastSectionLabel || ('阶段 ' + stageNum);
    t.textContent = '📍 已自动回到上次学习位置：' + label + '（' + Math.round(y) + 'px）';
    b.hidden = false;
  }

  function restoreScrollPosition(showBanner) {
    var sNum = Number(state.activeStage) || 1;
    var targetY = Number(state.scrollYByStage && state.scrollYByStage[String(sNum)]) || 0;
    if (targetY > 40) {
      global.setTimeout(function () {
        global.scrollTo(0, targetY);
        if (showBanner) showScrollResumeBanner(sNum, targetY);
        global.setTimeout(function () { scrollTrackingReady = true; }, 120);
      }, 60);
    } else {
      scrollTrackingReady = true;
    }
  }

  function updateSectionDoneUI(secId) {
    var isDone = !!(state.completedSections && state.completedSections[secId]);
    var btn = doc.querySelector('[data-toggle-section="' + secId + '"]');
    if (btn) {
      btn.classList.toggle('is-done', isDone);
      btn.setAttribute('aria-pressed', isDone ? 'true' : 'false');
      btn.textContent = isDone ? '✅ 本节已学完（再次点击取消）' : '✓ 标记本节已学完（自动存进度）';
    }
    var pill = doc.querySelector('.toc-pill[data-jump-sec="' + secId + '"]');
    if (pill) {
      pill.classList.toggle('is-done', isDone);
      var baseLabel = pill.getAttribute('data-toc-label') || '';
      pill.textContent = (isDone ? '✓ ' : '') + baseLabel;
    }
    for (var s = 1; s <= 5; s += 1) {
      var list = STAGE_SECTIONS[String(s)] || [];
      if (list.indexOf(secId) !== -1) {
        var cnt = 0;
        for (var i = 0; i < list.length; i += 1) {
          if (state.completedSections && state.completedSections[list[i]]) cnt += 1;
        }
        var cntEl = doc.querySelector('[data-stage-toc-count="' + s + '"]');
        if (cntEl) cntEl.textContent = cnt + ' / ' + list.length + ' 已学完';
      }
    }
  }

  function switchStage(stageNum, scrollTop) {
    var prevStage = Number(state.activeStage) || 1;
    var target = Number(stageNum);
    if (target < 1 || target > 5) target = 1;

    if (scrollTrackingReady && target !== prevStage) {
      captureScrollPosition();
    }

    state.activeStage = target;
    if (scrollTop) {
      if (!isPlainObject(state.scrollYByStage)) state.scrollYByStage = { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 };
      state.scrollYByStage[String(target)] = 0;
      var firstToc = DATA['stage' + target] && DATA['stage' + target].toc && DATA['stage' + target].toc[0];
      state.lastSectionId = firstToc ? firstToc.id : '';
      state.lastSectionLabel = firstToc ? firstToc.label : '';
      hideScrollResumeBanner();
    }
    saveState();

    var panels = doc.querySelectorAll('.stage-panel');
    for (var i = 0; i < panels.length; i += 1) {
      panels[i].classList.toggle('active', panels[i].id === 'stage-' + target);
    }

    var deskTabs = doc.querySelectorAll('#desktopNav .step-tab');
    for (var j = 0; j < deskTabs.length; j += 1) {
      var dVal = Number(deskTabs[j].getAttribute('data-stage'));
      deskTabs[j].classList.toggle('active', dVal === target);
      deskTabs[j].classList.toggle('done', !!state.completedStages[String(dVal)]);
    }

    var mobTabs = doc.querySelectorAll('#mobileNav .mob-tab');
    for (var k = 0; k < mobTabs.length; k += 1) {
      var mVal = Number(mobTabs[k].getAttribute('data-stage'));
      mobTabs[k].classList.toggle('active', mVal === target);
    }

    if (target === 5) {
      var smartEl = doc.getElementById('smartVocabDynamic');
      if (smartEl) smartEl.innerHTML = renderSmartVocabReviewHtml();
    }

    if (scrollTop) {
      global.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  function detectBrowserEnv() {
    var ua = (global.navigator && global.navigator.userAgent) ? global.navigator.userAgent : '';
    var proto = (global.location && global.location.protocol) ? global.location.protocol : '';
    var isWechat = /MicroMessenger/i.test(ua);
    var isMqq = !isWechat && /MQQBrowser/i.test(ua);
    var isLocalProto = proto === 'file:' || proto === 'content:';
    return {
      isWechat: isWechat,
      isMqq: isMqq,
      isLocalProto: isLocalProto,
      needsBanner: isWechat || isMqq || isLocalProto || !storageWritable
    };
  }

  function updateWechatBanner() {
    var banner = doc.getElementById('wechatWarnBanner');
    var textEl = doc.getElementById('wechatWarnText');
    if (!banner) return;
    var env = detectBrowserEnv();
    if (!(env.needsBanner && !state.wechatBannerDismissed)) {
      banner.hidden = true;
      return;
    }
    if (env.isWechat) {
      banner.classList.remove('is-mqq');
      if (textEl) textEl.innerHTML = '⚠️ <strong>微信聊天内直接打开是临时页面，退回聊天会丢进度！</strong>请点右上角「···」→ 选「用 QQ浏览器 打开」并添加书签！';
    } else {
      banner.classList.add('is-mqq');
      if (textEl) textEl.innerHTML = '📱 <strong>QQ浏览器五通道持久化已开启：</strong>建议添加到浏览器书签（书签会连同 #s= 进度自动保存），也可随时点顶栏「💾 进度码」一键复制或导出带进度的独立 HTML。';
    }
    banner.hidden = false;
  }

  function setProgressFeedback(elId, msg, isErr) {
    var el = doc.getElementById(elId);
    if (!el) return;
    el.textContent = msg || '';
    el.classList.toggle('is-ok', !!msg && !isErr);
    el.classList.toggle('is-err', !!msg && !!isErr);
  }

  function copyTextSync(text) {
    var savedX = global.scrollX || global.pageXOffset || 0;
    var savedY = global.scrollY || global.pageYOffset || 0;
    try {
      var ta = doc.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '0';
      ta.style.left = '-9999px';
      ta.style.width = '2em';
      ta.style.height = '2em';
      ta.style.opacity = '0';
      doc.body.appendChild(ta);
      try { ta.focus({ preventScroll: true }); } catch (_ef) { ta.focus(); }
      ta.select();
      if (typeof ta.setSelectionRange === 'function') ta.setSelectionRange(0, text.length);
      var ok = doc.execCommand('copy');
      doc.body.removeChild(ta);
      global.scrollTo(savedX, savedY);
      return !!ok;
    } catch (_e) {
      try { global.scrollTo(savedX, savedY); } catch (_e2) {}
      return false;
    }
  }

  function copyTextCompat(text, callback) {
    var ua = (global.navigator && global.navigator.userAgent) ? global.navigator.userAgent : '';
    var proto = (global.location && global.location.protocol) ? global.location.protocol : '';
    var hasAsyncClipboard = !!(global.navigator && global.navigator.clipboard && typeof global.navigator.clipboard.writeText === 'function');
    var preferSync = proto === 'file:' || proto === 'content:' || !global.isSecureContext || /MQQBrowser/i.test(ua) || !hasAsyncClipboard;

    if (preferSync) {
      var ok = copyTextSync(text);
      if (typeof callback === 'function') callback(ok);
      return;
    }

    global.navigator.clipboard.writeText(text).then(function () {
      if (typeof callback === 'function') callback(true);
    }, function () {
      if (typeof callback === 'function') callback(copyTextSync(text));
    });
  }

  function refreshProgressModalContent() {
    if (scrollTrackingReady) captureScrollPosition();
    var code = 'OPENCET-' + encodeCompactState(state);
    var previewEl = doc.getElementById('progressCodePreview');
    if (previewEl) previewEl.textContent = code;

    var secDoneCount = 0;
    for (var i = 0; i < SECTION_IDS.length; i += 1) {
      if (state.completedSections && state.completedSections[SECTION_IDS[i]]) secDoneCount += 1;
    }
    var masteredCount = countTrueKeys(state.masteredWords);
    var totalCore = getAllCoreWordIds().length;
    var savedCount = Array.isArray(state.savedVocab) ? state.savedVocab.length : 0;
    var drillCount = isPlainObject(state.drillAnswers) ? Object.keys(state.drillAnswers).length : 0;
    var curScroll = Math.round(Number(state.scrollYByStage[String(state.activeStage || 1)]) || 0);

    var summaryEl = doc.getElementById('progressSummaryBox');
    if (summaryEl) {
      summaryEl.innerHTML = '' +
        '<strong>当前实时进度（' + (state.cetLevel === 'cet4' ? 'CET-4' : 'CET-6') + '）：</strong>阶段 ' + state.activeStage +
        (state.lastSectionLabel ? (' · ' + escapeHtml(state.lastSectionLabel)) : '') +
        '（滚动位置 ' + curScroll + 'px）<br>' +
        '小节打卡：<strong>' + secDoneCount + ' / ' + SECTION_IDS.length + ' 节</strong> ｜ ' +
        '核心词已熟：<strong>' + masteredCount + ' / ' + totalCore + ' 词</strong> ｜ ' +
        '生词本：<strong>' + savedCount + ' 词</strong> ｜ ' +
        '练习作答：<strong>' + drillCount + ' 题</strong>';
    }
  }

  function openProgressModal() {
    refreshProgressModalContent();
    setProgressFeedback('copyCodeFeedback', '', false);
    setProgressFeedback('restoreCodeFeedback', '', false);
    setProgressFeedback('exportHtmlFeedback', '', false);
    var overlay = doc.getElementById('progressOverlay');
    if (!overlay) return;
    overlay.hidden = false;
    overlay.setAttribute('aria-hidden', 'false');
  }

  function closeProgressModal() {
    var overlay = doc.getElementById('progressOverlay');
    if (!overlay) return;
    overlay.hidden = true;
    overlay.setAttribute('aria-hidden', 'true');
  }

  function copyProgressCode() {
    if (scrollTrackingReady) captureScrollPosition();
    var code = 'OPENCET-' + encodeCompactState(state);
    var previewEl = doc.getElementById('progressCodePreview');
    if (previewEl) previewEl.textContent = code;
    copyTextCompat(code, function (ok) {
      setProgressFeedback('copyCodeFeedback', ok ? '✓ 已复制！发到备忘录或跨设备即可还原' : '自动复制受限，请长按上方进度码全选复制', !ok);
    });
  }

  function applyRestoredState(nextState, statusLabel) {
    state = normalizeState(nextState);
    applyTheme();
    applySyllabusUI();
    applyExamCountdownUI();
    applyDrillTransButton();
    applyAutoSpeakButton();
    updateWechatBanner();
    renderAllStages();
    renderBedtimeUI();
    switchStage(state.activeStage || 1, false);
    saveState({ immediate: true, statusText: statusLabel || '✓ 进度已恢复' });
    restoreScrollPosition(true);
  }

  function restoreProgressFromInput() {
    var input = doc.getElementById('progressRestoreInput');
    var raw = input ? input.value : '';
    var decoded = decodeCompactState(raw);
    if (!decoded) {
      setProgressFeedback('restoreCodeFeedback', '未识别到有效进度码，请确认完整粘贴 OPENCET-v1:... 或含 #s=v1:... 的链接', true);
      return;
    }
    applyRestoredState(decoded, '✓ 进度码已恢复');
    setProgressFeedback('restoreCodeFeedback', '✓ 恢复成功！已同步小节打卡、生词本与阅读位置', false);
    if (input) input.value = '';
    global.setTimeout(closeProgressModal, 420);
  }

  function exportProgressHtml() {
    try {
      if (scrollTrackingReady) captureScrollPosition();
      saveState({ immediate: true });

      var clone = doc.documentElement.cloneNode(true);
      ['stage-1', 'stage-2', 'stage-3', 'stage-4', 'stage-5'].forEach(function (id) {
        var el = clone.querySelector('#' + id);
        if (el) el.innerHTML = '';
      });
      ['vocabOverlay', 'progressOverlay', 'aiOverlay', 'bedtimeOverlay', 'scrollResumeBanner', 'wechatWarnBanner'].forEach(function (id) {
        var el = clone.querySelector('#' + id);
        if (el) {
          el.setAttribute('hidden', '');
          if (id.indexOf('Overlay') !== -1) el.setAttribute('aria-hidden', 'true');
        }
      });
      var keyInputClone = clone.querySelector('#aiApiKeyInput');
      if (keyInputClone) keyInputClone.setAttribute('value', '');

      var oldPreload = clone.querySelector('#opcetPreloadedState');
      if (oldPreload && oldPreload.parentNode) oldPreload.parentNode.removeChild(oldPreload);

      // 确保导出态严格不含任何 API Key
      var safeState = JSON.parse(JSON.stringify(state));
      delete safeState.apiKey;
      var safeJson = JSON.stringify(safeState)
        .replace(/</g, '\\u003c')
        .replace(/>/g, '\\u003e')
        .replace(/&/g, '\\u0026');

      var preloadScript = doc.createElement('script');
      preloadScript.id = 'opcetPreloadedState';
      preloadScript.textContent = 'window.__PRELOADED_STATE__ = ' + safeJson + ';';
      var headEl = clone.querySelector('head');
      if (headEl) headEl.appendChild(preloadScript);
      else clone.insertBefore(preloadScript, clone.firstChild);

      var now = new Date();
      var stamp = String(now.getFullYear()) + pad2(now.getMonth() + 1) + pad2(now.getDate()) + '_' + pad2(now.getHours()) + pad2(now.getMinutes());
      var filename = 'OpenCET进度存档_' + stamp + '.html';
      var blob = new Blob(['<!DOCTYPE html>\n' + clone.outerHTML], { type: 'text/html;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var link = doc.createElement('a');
      link.href = url;
      link.download = filename;
      link.style.display = 'none';
      doc.body.appendChild(link);
      link.click();
      doc.body.removeChild(link);
      global.setTimeout(function () { try { URL.revokeObjectURL(url); } catch (_e) {} }, 1500);
      setProgressFeedback('exportHtmlFeedback', '✓ 已生成并触发下载：' + filename, false);
    } catch (_e) {
      setProgressFeedback('exportHtmlFeedback', '当前内置浏览器不支持文件下载，请改用上方「复制进度码」', true);
    }
  }

  /* ================================================================
     AI 通道检测、DSH/Bridge 对话、API 直连与 DeepSeek App 唤起
     ================================================================ */
  function readStoredApiKey() {
    try { return global.localStorage.getItem(API_KEY_STORAGE_KEY) || ''; } catch (_e) { return ''; }
  }

  function writeStoredApiKey(val) {
    try {
      if (val) global.localStorage.setItem(API_KEY_STORAGE_KEY, val);
      else global.localStorage.removeItem(API_KEY_STORAGE_KEY);
    } catch (_e) {}
  }

  function isDshSameOrigin() {
    return !!(global.location && typeof global.location.pathname === 'string' && global.location.pathname.indexOf('/api/workbench-v2/') !== -1);
  }

  function getEffectiveDshBase() {
    var input = doc.getElementById('dshApiBaseInput');
    var raw = input && input.value ? input.value.trim() : '';
    if (!raw) {
      if (isDshSameOrigin()) raw = (global.location.origin || '') + '/api/workbench-v2';
      else if (dshBridgeDetected && global.location && global.location.origin) raw = global.location.origin + '/api/dsh-bridge';
      else raw = state.dshApiBase || DEFAULT_DSH_API_BASE;
    }
    return raw.replace(/\/+$/, '');
  }

  function getActiveAiChannel() {
    if (isDshSameOrigin()) return { type: 'dsh', label: '🟢 同源 DSH 免费通道' };
    if (dshBridgeDetected) return { type: 'dsh', label: '🟢 本地桥接 DSH 免费通道' };
    if (state.dshApiBase) return { type: 'dsh', label: '🟡 自定义 DSH 地址' };
    if (readStoredApiKey()) return { type: 'api', label: '⚡ 本地 API 直连' };
    return { type: 'app', label: '📱 手机 DeepSeek App / 需配置' };
  }

  function refreshChannelPills() {
    var ch = getActiveAiChannel();
    var p1 = doc.getElementById('vocabAiChannelPill');
    var p2 = doc.getElementById('aiDrawerChannelPill');
    var ob = doc.getElementById('dshOriginBadge');
    if (p1) p1.textContent = ch.label;
    if (p2) p2.textContent = ch.label;
    if (ob) ob.hidden = !(isDshSameOrigin() || dshBridgeDetected);
  }

  function probeLocalDshBridge() {
    if (typeof global.fetch !== 'function' || !global.location || global.location.protocol === 'file:') return;
    if (isDshSameOrigin()) {
      dshBridgeDetected = true;
      refreshChannelPills();
      return;
    }
    global.fetch('/api/dsh-bridge/status', { method: 'GET' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (info) {
        if (info && info.ok && info.dshConnected) {
          dshBridgeDetected = true;
          refreshChannelPills();
        }
      })
      .catch(function () {});
  }

  function extractDialogueItems(data) {
    if (Array.isArray(data)) return data;
    if (data && Array.isArray(data.items)) return data.items;
    if (data && Array.isArray(data.messages)) return data.messages;
    if (data && Array.isArray(data.dialogue)) return data.dialogue;
    return [];
  }

  function extractItemText(it) {
    if (!it) return '';
    return it.summary || it.message || it.content || it.text || '';
  }

  function stopPolling() {
    if (activePollTimer) {
      global.clearInterval(activePollTimer);
      activePollTimer = null;
    }
    var stopBtn = doc.getElementById('btnDshStopPoll');
    if (stopBtn) stopBtn.hidden = true;
  }

  function renderChatLog(containerEl, history, emptyHint) {
    if (!containerEl) return;
    if (!history || history.length === 0) {
      containerEl.innerHTML = emptyHint ? ('<div class="chat-empty-hint">' + escapeHtml(emptyHint) + '</div>') : '';
      return;
    }
    containerEl.innerHTML = history.map(function (msg) {
      var isUser = msg.role === 'user';
      return '<div class="chat-bubble ' + (isUser ? 'chat-bubble-user' : 'chat-bubble-assistant') + '">' +
        '<div class="chat-bubble-role">' + (isUser ? '我' : '🤖 OpenCET AI 助教') + '</div>' +
        '<div>' + escapeHtml(msg.content) + '</div>' +
      '</div>';
    }).join('');
    containerEl.scrollTop = containerEl.scrollHeight;
  }

  function launchDeepSeekAppWithPrompt(prompt, feedbackId) {
    if (!prompt || !prompt.trim()) {
      setProgressFeedback(feedbackId, '请先输入提问内容', true);
      return;
    }
    copyTextCompat(prompt.trim(), function (ok) {
      var frame = doc.getElementById('aiDeepLinkFrame');
      if (frame) {
        try { frame.src = 'deepseek://'; } catch (_e) {}
      }
      if (ok) setProgressFeedback(feedbackId, '✅ 提示词已复制！切入免费 DeepSeek App 长按「粘贴」即可，当前学习页不会丢失。', false);
      else setProgressFeedback(feedbackId, '已尝试唤起 DeepSeek App；若未自动复制，请手动复制提问。', true);
    });
  }

  function openDeepSeekWebWithPrompt(prompt, feedbackId) {
    if (!prompt || !prompt.trim()) {
      setProgressFeedback(feedbackId, '请先输入提问内容', true);
      return;
    }
    copyTextCompat(prompt.trim(), function () {
      var opened = null;
      try { opened = global.open(DEEPSEEK_WEB_URL, '_blank', 'noopener'); } catch (_e) { opened = null; }
      if (!opened) {
        try {
          var a = doc.createElement('a');
          a.href = DEEPSEEK_WEB_URL;
          a.target = '_blank';
          a.rel = 'noopener';
          a.style.display = 'none';
          doc.body.appendChild(a);
          a.click();
          doc.body.removeChild(a);
        } catch (_e2) {}
      }
      setProgressFeedback(feedbackId, '✅ 提示词已复制并已打开 DeepSeek 网页版，粘贴发送即可。', false);
    });
  }

  function sendChatViaDsh(fullMessage, onProgress, onReply, onError) {
    var apiBase = getEffectiveDshBase();
    var target = (state.dshTarget || '@coordinator').trim() || '@coordinator';
    stopPolling();
    onProgress('正在通过 DSH 免费账号通道发送...');

    global.fetch(apiBase + '/dialogue', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ target: target, actor: 'human', urgent: true, message: fullMessage })
    })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (resData) {
        var sentSeq = 0;
        if (resData && typeof resData.seq === 'number') sentSeq = resData.seq;
        else if (resData && resData.entry && typeof resData.entry.seq === 'number') sentSeq = resData.entry.seq;
        var lastSeenSeq = sentSeq;
        onProgress('🚀 已送达 DSH（seq #' + sentSeq + '），正在等待回复...');

        var stopBtn = doc.getElementById('btnDshStopPoll');
        if (stopBtn) stopBtn.hidden = false;

        activePollTimer = global.setInterval(function () {
          global.fetch(apiBase + '/dialogue?limit=40', { method: 'GET' })
            .then(function (r) {
              if (!r.ok) throw new Error('HTTP ' + r.status);
              return r.json();
            })
            .then(function (pollData) {
              var allItems = extractDialogueItems(pollData);
              var replies = allItems.filter(function (entry) {
                var s = Number(entry && entry.seq);
                return !isNaN(s) && s > lastSeenSeq && entry.actor !== 'human' && extractItemText(entry).trim().length > 0;
              });
              if (replies.length > 0) {
                lastSeenSeq = Number(replies[replies.length - 1].seq) || lastSeenSeq;
                var combinedText = replies.map(function (r) { return extractItemText(r).trim(); }).join('\n\n');
                stopPolling();
                onReply(combinedText);
              }
            })
            .catch(function () {});
        }, 1600);
      })
      .catch(function (err) {
        onError(err);
      });
  }

  function sendChatViaApi(messages, onStream, onDone, onError) {
    var apiKey = readStoredApiKey();
    var endpoint = state.aiEndpoint || DEFAULT_AI_ENDPOINT;
    var model = state.aiModel || 'deepseek-chat';

    global.fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + apiKey
      },
      body: JSON.stringify({ model: model, messages: messages, stream: true })
    })
      .then(function (res) {
        if (!res.ok) {
          return res.text().then(function (t) { throw new Error('HTTP ' + res.status + (t ? (' ' + t.slice(0, 100)) : '')); });
        }
        var ctype = res.headers && res.headers.get ? (res.headers.get('content-type') || '') : '';
        if (!res.body || typeof res.body.getReader !== 'function' || ctype.indexOf('application/json') !== -1) {
          return res.json().then(function (json) {
            var content = (json && json.choices && json.choices[0] && json.choices[0].message && json.choices[0].message.content) || '';
            onDone(content || '（未返回文本内容）');
          });
        }

        var reader = res.body.getReader();
        var decoder = typeof TextDecoder !== 'undefined' ? new TextDecoder('utf-8') : null;
        var buffer = '';
        var fullContent = '';
        var reasoningBuf = '';

        function pump() {
          return reader.read().then(function (chunk) {
            if (chunk.done) {
              onDone(fullContent || reasoningBuf || '（未返回文本内容）');
              return;
            }
            buffer += decoder ? decoder.decode(chunk.value, { stream: true }) : '';
            var lines = buffer.split(/\r?\n/);
            buffer = lines.pop() || '';
            for (var i = 0; i < lines.length; i += 1) {
              var ln = lines[i].trim();
              if (!ln || ln.indexOf('data:') !== 0) continue;
              var payload = ln.slice(5).trim();
              if (payload === '[DONE]') continue;
              try {
                var parsed = JSON.parse(payload);
                var delta = parsed && parsed.choices && parsed.choices[0] && parsed.choices[0].delta;
                if (delta) {
                  if (delta.reasoning_content) reasoningBuf += delta.reasoning_content;
                  if (delta.content) fullContent += delta.content;
                }
              } catch (_ep) {}
            }
            onStream(fullContent || (reasoningBuf ? ('【思考过程】\n' + reasoningBuf) : '正在生成...'));
            return pump();
          });
        }
        return pump();
      })
      .catch(onError);
  }

  /* ================================================================
     点词即查弹窗 + 原地多轮 AI 对话气泡
     ================================================================ */
  function extractWordContext(wordSpan) {
    if (!wordSpan) return '';
    var container = wordSpan.closest('.bi-en, .drill-question-en, .option-en, .vocab-example-box, .card-body, .slot-warning, .feynman-a, .check-item-desc');
    if (!container) return '';
    return container.textContent.replace(/\s+/g, ' ').trim().slice(0, 280);
  }

  function buildVocabSystemContext() {
    var entry = GLOSSARY[currentModalLemma];
    if (!entry) return '';
    var syl = DATA.syllabus[state.cetLevel || 'cet6'].short;
    return [
      '你是专注 ' + syl + ' 备考的温和高效英语助教。用户正在查词：',
      '单词：' + currentModalClicked + (currentModalClicked.toLowerCase() !== currentModalLemma ? ('（原型：' + currentModalLemma + '）') : ''),
      '音标：' + entry.phonetic + ' ｜ 词性：' + entry.pos + ' ｜ 中文：' + entry.zh,
      '搭配提示：' + entry.usage,
      currentModalContext ? ('所在原句语境：' + currentModalContext) : ''
    ].filter(Boolean).join('\n');
  }

  function renderCurrentVocabChat() {
    var logEl = doc.getElementById('vocabAiChatLog');
    var hist = vocabChatSessions[currentModalLemma] || [];
    renderChatLog(logEl, hist, '点击上方快问胶囊，或在下方直接追问（自动带入单词所在原句上下文）。');
  }

  function sendVocabAiMessage(questionText) {
    var q = (questionText || '').trim();
    if (!q || !currentModalLemma) return;
    if (!vocabChatSessions[currentModalLemma]) vocabChatSessions[currentModalLemma] = [];
    var hist = vocabChatSessions[currentModalLemma];
    hist.push({ role: 'user', content: q });
    renderCurrentVocabChat();

    var ch = getActiveAiChannel();
    var sysPrompt = buildVocabSystemContext();

    if (ch.type === 'dsh') {
      var historyText = hist.slice(0, -1).map(function (m) {
        return (m.role === 'user' ? '追问：' : '助教：') + m.content;
      }).join('\n');
      var fullDshMsg = [sysPrompt, historyText ? ('\n【前序对话】\n' + historyText) : '', '\n【当前问题】\n' + q].filter(Boolean).join('\n');
      hist.push({ role: 'assistant', content: '⏳ 正在连接 DSH 免费账号助教...' });
      renderCurrentVocabChat();
      sendChatViaDsh(
        fullDshMsg,
        function (statusMsg) { setProgressFeedback('vocabAiFeedback', statusMsg, false); },
        function (replyText) {
          hist[hist.length - 1].content = replyText;
          renderCurrentVocabChat();
          setProgressFeedback('vocabAiFeedback', '✓ 已收到 DSH 免费通道回复（可继续原地追问）', false);
        },
        function () {
          hist.pop();
          renderCurrentVocabChat();
          copyTextCompat(fullDshMsg, function () {
            setProgressFeedback('vocabAiFeedback', 'DSH 暂未响应，已复制完整带语境提问！可点下方「📱 复制并唤起免费 DeepSeek App」或检查设置。', true);
          });
        }
      );
      return;
    }

    if (ch.type === 'api') {
      var apiMessages = [{ role: 'system', content: sysPrompt }].concat(hist);
      hist.push({ role: 'assistant', content: '⚡ 正在生成...' });
      renderCurrentVocabChat();
      setProgressFeedback('vocabAiFeedback', '正在请求本地配置的模型...', false);
      sendChatViaApi(
        apiMessages,
        function (partial) {
          hist[hist.length - 1].content = partial;
          renderCurrentVocabChat();
        },
        function (finalTxt) {
          hist[hist.length - 1].content = finalTxt;
          renderCurrentVocabChat();
          setProgressFeedback('vocabAiFeedback', '✓ 生成完成（可继续追问）', false);
        },
        function (err) {
          hist.pop();
          renderCurrentVocabChat();
          setProgressFeedback('vocabAiFeedback', 'API 请求失败：' + (err && err.message ? err.message : '网络受限'), true);
        }
      );
      return;
    }

    // 离线/未配 API/未连 DSH：直接生成完整提示词并引导一键唤起免费 DeepSeek App
    var promptForApp = sysPrompt + '\n\n【我的问题】\n' + q;
    hist.push({
      role: 'assistant',
      content: '当前未连接到 DSH 本地桥接或自填 API。\n\n已为你把带原句语境的提问复制到剪贴板！请直接点击下方「📱 复制并唤起免费 DeepSeek App」粘贴发送；或点「⚙️ 配置/免费教程」查看电脑端 DSH 零费用直连方法。'
    });
    renderCurrentVocabChat();
    launchDeepSeekAppWithPrompt(promptForApp, 'vocabAiFeedback');
  }

  function openVocabModal(clickedWord, lemma, contextSentence) {
    var entry = GLOSSARY[lemma];
    if (!entry) return;
    currentModalLemma = lemma;
    currentModalClicked = clickedWord;
    currentModalContext = contextSentence || '';

    doc.getElementById('vocabWordTitle').textContent = clickedWord;
    doc.getElementById('vocabPhonetic').textContent = entry.phonetic;
    doc.getElementById('vocabPos').textContent = entry.pos;
    doc.getElementById('vocabZh').textContent = entry.zh;
    doc.getElementById('vocabUsage').textContent = entry.usage;

    var noteEl = doc.getElementById('vocabLemmaNote');
    if (clickedWord.toLowerCase() !== lemma) {
      noteEl.textContent = '词形还原原型：' + lemma;
      noteEl.style.display = 'block';
    } else {
      noteEl.textContent = '';
      noteEl.style.display = 'none';
    }

    var ctxWrap = doc.getElementById('vocabContextWrap');
    var ctxEl = doc.getElementById('vocabContextNote');
    if (ctxWrap && ctxEl) {
      if (currentModalContext) {
        ctxWrap.hidden = false;
        ctxEl.textContent = '所在原句：' + currentModalContext;
      } else {
        ctxWrap.hidden = true;
        ctxEl.textContent = '';
      }
    }

    updateVocabStarBtn();
    applyAutoSpeakButton();
    refreshChannelPills();
    renderCurrentVocabChat();
    setProgressFeedback('vocabAiFeedback', '', false);

    var overlay = doc.getElementById('vocabOverlay');
    overlay.hidden = false;
    overlay.setAttribute('aria-hidden', 'false');

    if (state.autoSpeakWord) {
      playWordAudio(clickedWord, 'us', doc.getElementById('vocabSpeakUsBtn'));
    }
  }

  function closeVocabModal() {
    stopPolling();
    clearSpeakState();
    var overlay = doc.getElementById('vocabOverlay');
    overlay.hidden = true;
    overlay.setAttribute('aria-hidden', 'true');
    currentModalLemma = null;
  }

  function updateVocabStarBtn() {
    if (!currentModalLemma) return;
    var btn = doc.getElementById('vocabStarBtn');
    var saved = state.savedVocab.indexOf(currentModalLemma) !== -1;
    btn.classList.toggle('is-starred', saved);
    btn.textContent = saved ? '⭐ 已加入考前扫盲生词本（点击移除）' : '⭐ 加入考前扫盲生词本';
  }

  function syncSavedWordHighlights() {
    var spans = doc.querySelectorAll('.cet-word');
    for (var i = 0; i < spans.length; i += 1) {
      var lm = spans[i].getAttribute('data-lemma');
      spans[i].classList.toggle('is-saved', state.savedVocab.indexOf(lm) !== -1);
    }
    var smartEl = doc.getElementById('smartVocabDynamic');
    if (smartEl) smartEl.innerHTML = renderSmartVocabReviewHtml();
    bedtimeRuntime.renderedLyricsTrackId = '';
    if (bedtimeRuntime.lyricsOpen) renderBedtimeUI();
  }

  function toggleSavedLemma(lemma) {
    var idx = state.savedVocab.indexOf(lemma);
    if (idx === -1) state.savedVocab.push(lemma);
    else state.savedVocab.splice(idx, 1);
    saveState();
    updateVocabStarBtn();
    syncSavedWordHighlights();
  }

  /* ================================================================
     全局 🤖 AI 助教抽屉 & 情境提示词构造
     ================================================================ */
  function findDrillById(drillId) {
    var list = [].concat(
      DATA.stage1.sec1B.drills || [],
      DATA.stage2.sec2A.drills || [],
      DATA.stage2.sec2B.drills || [],
      DATA.stage3.sec3C.drills || [],
      DATA.stage5.sec5A.drills || []
    );
    for (var i = 0; i < list.length; i += 1) {
      if (list[i].id === drillId) return list[i];
    }
    return null;
  }

  function buildDrillAiPrompt(drillId) {
    var d = findDrillById(drillId);
    if (!d) return '';
    var syl = DATA.syllabus[state.cetLevel || 'cet6'].short;
    var chosen = state.drillAnswers[drillId];
    var letters = ['A', 'B', 'C', 'D'];
    var optLines = d.options.map(function (o, idx) {
      return letters[idx] + '. ' + o.en + '（' + o.zh + '）';
    }).join('\n');
    var chosenText = chosen !== undefined ? (letters[chosen] + '. ' + d.options[chosen].en) : '尚未作答';
    var material = '';
    if (d.passageEn) {
      material = '原文段落：' + d.passageEn + '\n（中文：' + d.passageZh + '）';
    } else if (Array.isArray(d.transcript) && d.transcript.length > 0) {
      material = '完整听力原文：\n' + d.transcript.map(function (ln) {
        return ln.speaker + ': ' + ln.en + '\n（' + ln.zh + '）';
      }).join('\n');
    } else {
      material = '听力关键句：' + d.audioCueEn + '\n（中文：' + d.audioCueZh + '）';
    }
    return [
      '我正在备考 ' + syl + '，请帮我把下面这道' + d.tag + '讲透：',
      '', material,
      '题干：' + d.questionEn + '（' + d.questionZh + '）',
      '选项：\n' + optLines,
      '我的选择：' + chosenText,
      '讲义解析：' + d.explanation,
      '',
      '请用通俗大白话拆解：1）正确答案的同义替换点在哪里？2）其余三个选项各自踩了什么经典设坑？3）考场遇到这类题的 15 秒速判口诀。'
    ].join('\n');
  }

  function buildMatchAiPrompt(qId) {
    var s3b = DATA.stage3.sec3B;
    var q = null;
    for (var i = 0; i < s3b.questions.length; i += 1) {
      if (s3b.questions[i].id === qId) { q = s3b.questions[i]; break; }
    }
    if (!q) return '';
    var syl = DATA.syllabus[state.cetLevel || 'cet6'].short;
    var chosen = state.drillAnswers[qId];
    var paras = s3b.paragraphs.map(function (p) { return p.label + ' ' + p.en + '（' + p.zh + '）'; }).join('\n');
    return [
      '我正在备考 ' + syl + ' 长篇段落匹配，请讲透下面这题的双锚点定位法：',
      '', paras,
      '待匹配题干：' + q.en + '（' + q.zh + '）',
      '我的选择：' + (chosen !== undefined ? q.options[chosen] : '未作答') + '｜ 正确答案：' + q.options[q.correct],
      '讲义提示：' + q.explanation
    ].join('\n');
  }

  function buildTransAiPrompt(tdId) {
    var drills = DATA.stage3.sec3D.transDrills || [];
    var td = null;
    for (var i = 0; i < drills.length; i += 1) {
      if (drills[i].id === tdId) { td = drills[i]; break; }
    }
    if (!td) return '';
    var syl = DATA.syllabus[state.cetLevel || 'cet6'].short;
    return [
      '我正在备考 ' + syl + ' 段落翻译，请用“抓主干 + 不写错保底”法帮我讲透：',
      '题目：' + td.title,
      '中文原句：' + td.sourceZh,
      '一层主干：' + td.layer1Core,
      '保底译文：' + td.layer2PlainEn,
      '高分译文：' + td.layer3HighEn,
      '要点：' + td.analysis
    ].join('\n');
  }

  function buildEssayAiPrompt() {
    var area = doc.getElementById('essayDraftInput');
    var draft = area ? area.value.trim() : (state.essayDraft || '').trim();
    var syl = DATA.syllabus[state.cetLevel || 'cet6'];
    if (!draft) {
      return '我正在用“万能三段式 7 句双轨骨架”准备 ' + syl.short + ' 作文（目标 ' + syl.essayTarget + '），请给我一个热门话题题干并示范 7 句零双谓语范文。';
    }
    return [
      '我正在练习 ' + syl.short + ' 作文（目标 ' + syl.essayTarget + '），请帮我逐句批改下面草稿：',
      '', '【我的作文草稿】\n' + draft, '',
      '请按 4 步输出：1）单句双谓语/主谓一致/时态/词性硬伤排雷；2）挑 2 句升级为“✨高分整句”和“🛡️忘词保底整句”；3）按 15 分制估分；4）考前最值得记住的 3 条修改建议。'
    ].join('\n');
  }

  function buildVocabStoryAiPrompt(scope) {
    var pool = [];
    if (scope === 'smart') {
      DATA.stage1.sec1A.polysemyWords.forEach(function (w) {
        if (!state.masteredWords[w.id]) pool.push(w.word + '（' + w.zh + '）');
      });
    }
    getAll45WordsList().forEach(function (w) {
      if (!state.masteredWords[w.id]) pool.push(w.word + '（' + w.zh + '）');
    });
    (state.savedVocab || []).forEach(function (lm) {
      if (GLOSSARY[lm]) pool.push(lm + '（' + GLOSSARY[lm].zh + '）');
    });
    var picked = pool.slice(0, 16);
    if (picked.length === 0) picked = getAll45WordsList().slice(0, 10).map(function (w) { return w.word + '（' + w.zh + '）'; });
    var syl = DATA.syllabus[state.cetLevel || 'cet6'].short;
    return [
      '我正在备考 ' + syl + '，下面是我目前重点复习/尚未完全熟记的生词：',
      picked.join('、'), '',
      '请用这些词编一篇约 90 词的四六级高频话题英文短文（目标词用 **加粗** 标出），附逐句中文翻译和 3 个易混词辨析。'
    ].join('\n');
  }

  function selectAiDrawerTab(tabName) {
    aiDrawerActiveTab = tabName;
    var tabs = ['chat', 'guide', 'settings'];
    var btnMap = { chat: 'aiTabBtnChat', guide: 'aiTabBtnGuide', settings: 'aiTabBtnSettings' };
    var panelMap = { chat: 'aiPanelChat', guide: 'aiPanelGuide', settings: 'aiPanelSettings' };
    tabs.forEach(function (t) {
      var active = (t === tabName);
      var btn = doc.getElementById(btnMap[t]);
      var panel = doc.getElementById(panelMap[t]);
      if (btn) {
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-selected', active ? 'true' : 'false');
      }
      if (panel) panel.hidden = !active;
    });
  }

  function renderDrawerChatLog() {
    var logEl = doc.getElementById('aiDrawerChatLog');
    var copyBtn = doc.getElementById('btnCopyAiReply');
    if (!logEl) return;
    if (drawerChatHistory.length === 0) {
      logEl.hidden = true;
      if (copyBtn) copyBtn.hidden = true;
      return;
    }
    logEl.hidden = false;
    renderChatLog(logEl, drawerChatHistory, '');
    var hasAssistant = drawerChatHistory.some(function (m) { return m.role === 'assistant' && m.content; });
    if (copyBtn) copyBtn.hidden = !hasAssistant;
  }

  function openAiDrawer(opts) {
    opts = opts || {};
    var badgeEl = doc.getElementById('aiContextBadge');
    var promptEl = doc.getElementById('aiPromptInput');
    if (badgeEl) badgeEl.textContent = opts.badge || '自由提问';
    if (promptEl && typeof opts.prompt === 'string') promptEl.value = opts.prompt;

    var sameOrigin = isDshSameOrigin();
    var dshBaseInput = doc.getElementById('dshApiBaseInput');
    if (dshBaseInput) {
      if (sameOrigin) dshBaseInput.value = (global.location.origin || '') + '/api/workbench-v2';
      else if (dshBridgeDetected) dshBaseInput.value = (global.location.origin || '') + '/api/dsh-bridge';
      else dshBaseInput.value = state.dshApiBase || DEFAULT_DSH_API_BASE;
    }
    var dshTargetInput = doc.getElementById('dshTargetInput');
    if (dshTargetInput) dshTargetInput.value = state.dshTarget || '@coordinator';
    var endpointInput = doc.getElementById('aiEndpointInput');
    if (endpointInput) endpointInput.value = state.aiEndpoint || DEFAULT_AI_ENDPOINT;
    var modelSelect = doc.getElementById('aiModelSelect');
    if (modelSelect) modelSelect.value = state.aiModel || 'deepseek-chat';
    var apiKeyInput = doc.getElementById('aiApiKeyInput');
    if (apiKeyInput) apiKeyInput.value = readStoredApiKey();

    refreshChannelPills();
    renderDrawerChatLog();
    setProgressFeedback('aiDrawerFeedback', '', false);
    setProgressFeedback('aiDshFeedback', '', false);
    selectAiDrawerTab(opts.tab || 'chat');

    var overlay = doc.getElementById('aiOverlay');
    if (overlay) {
      overlay.hidden = false;
      overlay.setAttribute('aria-hidden', 'false');
    }
  }

  function closeAiDrawer() {
    stopPolling();
    var overlay = doc.getElementById('aiOverlay');
    if (!overlay) return;
    overlay.hidden = true;
    overlay.setAttribute('aria-hidden', 'true');
  }

  function sendDrawerMessage() {
    var promptEl = doc.getElementById('aiPromptInput');
    var q = promptEl ? promptEl.value.trim() : '';
    if (!q) {
      setProgressFeedback('aiDrawerFeedback', '请先输入提问内容或点击题目旁「🤖」带入上下文', true);
      return;
    }
    drawerChatHistory.push({ role: 'user', content: q });
    renderDrawerChatLog();

    var ch = getActiveAiChannel();
    var syl = DATA.syllabus[state.cetLevel || 'cet6'].short;
    var sysMsg = '你是专业且耐心的 ' + syl + ' 双语助教，擅长拆解阅读同义替换、听力信号、翻译主干与作文防坑技巧。';

    if (ch.type === 'dsh') {
      var prevTxt = drawerChatHistory.slice(0, -1).map(function (m) {
        return (m.role === 'user' ? '用户：' : '助教：') + m.content;
      }).join('\n');
      var fullMsg = [sysMsg, prevTxt ? ('\n【前序对话】\n' + prevTxt) : '', '\n【当前请求】\n' + q].filter(Boolean).join('\n');
      drawerChatHistory.push({ role: 'assistant', content: '⏳ 正在发送至 DSH 免费账号助教...' });
      renderDrawerChatLog();
      sendChatViaDsh(
        fullMsg,
        function (s) { setProgressFeedback('aiDrawerFeedback', s, false); },
        function (replyTxt) {
          drawerChatHistory[drawerChatHistory.length - 1].content = replyTxt;
          renderDrawerChatLog();
          if (promptEl) promptEl.value = '';
          setProgressFeedback('aiDrawerFeedback', '✓ 已收到 DSH 回复（可在上方输入继续追问）', false);
        },
        function () {
          drawerChatHistory.pop();
          renderDrawerChatLog();
          copyTextCompat(fullMsg, function () {
            setProgressFeedback('aiDrawerFeedback', '无法直接访问 DSH，已自动复制提问！可点「📱 复制并唤起免费 DeepSeek App」或切到「📖 免费接入教程」。', true);
          });
        }
      );
      return;
    }

    if (ch.type === 'api') {
      var apiMessages = [{ role: 'system', content: sysMsg }].concat(drawerChatHistory);
      drawerChatHistory.push({ role: 'assistant', content: '⚡ 正在请求模型生成...' });
      renderDrawerChatLog();
      sendChatViaApi(
        apiMessages,
        function (partial) {
          drawerChatHistory[drawerChatHistory.length - 1].content = partial;
          renderDrawerChatLog();
        },
        function (finalTxt) {
          drawerChatHistory[drawerChatHistory.length - 1].content = finalTxt;
          renderDrawerChatLog();
          if (promptEl) promptEl.value = '';
          setProgressFeedback('aiDrawerFeedback', '✓ 生成完成（可继续输入追问）', false);
        },
        function (err) {
          drawerChatHistory.pop();
          renderDrawerChatLog();
          setProgressFeedback('aiDrawerFeedback', '请求失败：' + (err && err.message ? err.message : '网络受限'), true);
        }
      );
      return;
    }

    drawerChatHistory.push({
      role: 'assistant',
      content: '当前处于纯离线静态模式（未启动电脑 DSH 桥接，也未填 API Key）。\n\n已将提问复制到剪贴板，请直接点击「📱 复制并唤起免费 DeepSeek App」或「🌐 打开 DeepSeek 网页版」免费发送；或在「📖 免费接入教程」查看 1 分钟电脑 DSH 免 API 直连方法。'
    });
    renderDrawerChatLog();
    launchDeepSeekAppWithPrompt(q, 'aiDrawerFeedback');
  }

  function testDshConnection() {
    var apiBase = getEffectiveDshBase();
    if (typeof global.fetch !== 'function') {
      setProgressFeedback('aiDshFeedback', '当前浏览器不支持 fetch 请求', true);
      return;
    }
    setProgressFeedback('aiDshFeedback', '正在检测 DSH / 桥接连接...', false);
    global.fetch(apiBase + '/state', { method: 'GET' })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (data) {
        dshBridgeDetected = true;
        refreshChannelPills();
        var title = (data && (data.title || data.project || data.status)) ? ('（' + (data.title || data.project || data.status) + '）') : '';
        setProgressFeedback('aiDshFeedback', '🟢 连接成功！免费 DS 账号通道已就绪' + title, false);
      })
      .catch(function () {
        setProgressFeedback('aiDshFeedback', '暂未检测到运行中的 DSH（请先启动 DSH 并运行 node scripts/dsh_bridge_server.js，或查看免费教程）。', true);
      });
  }

  /* ================================================================
     事件绑定与初始化
     ================================================================ */
  function bindEvents() {
    // 考纲切换 CET-6 / CET-4
    ['btnCet6', 'btnCet4'].forEach(function (id) {
      var el = doc.getElementById(id);
      if (el) {
        el.addEventListener('click', function () {
          userInteracted = true;
          state.cetLevel = el.getAttribute('data-cet-level') === 'cet4' ? 'cet4' : 'cet6';
          saveState();
          applySyllabusUI();
          renderStage2();
          renderStage4();
          renderStage5();
          switchStage(state.activeStage, false);
        });
      }
    });

    // 目标考试日
    var dateInput = doc.getElementById('targetExamDateInput');
    if (dateInput) {
      dateInput.addEventListener('change', function (e) {
        userInteracted = true;
        state.targetExamDate = e.target.value || '';
        applyExamCountdownUI();
        saveState();
      });
    }

    doc.getElementById('btnThemeToggle').addEventListener('click', function () {
      userInteracted = true;
      state.theme = state.theme === 'dark' ? 'light' : 'dark';
      saveState();
      applyTheme();
    });

    doc.getElementById('btnDrillTransToggle').addEventListener('click', function () {
      userInteracted = true;
      state.showDrillTrans = !state.showDrillTrans;
      saveState();
      applyDrillTransButton();
      renderStage1();
      renderStage2();
      renderStage3();
      renderStage5();
      switchStage(state.activeStage, false);
    });

    doc.getElementById('btnPrint').addEventListener('click', function () {
      global.print();
    });

    // 进度码模态框
    doc.getElementById('btnProgressModal').addEventListener('click', openProgressModal);
    doc.getElementById('progressBackdrop').addEventListener('click', closeProgressModal);
    doc.getElementById('progressCloseBtn').addEventListener('click', closeProgressModal);
    doc.getElementById('btnCopyProgressCode').addEventListener('click', copyProgressCode);
    doc.getElementById('btnRestoreProgressCode').addEventListener('click', restoreProgressFromInput);
    doc.getElementById('btnExportProgressHtml').addEventListener('click', exportProgressHtml);

    // 全局 AI 助教抽屉
    doc.getElementById('btnAiDrawer').addEventListener('click', function () {
      openAiDrawer({ badge: '自由提问', prompt: '' });
    });
    doc.getElementById('aiBackdrop').addEventListener('click', closeAiDrawer);
    doc.getElementById('aiCloseBtn').addEventListener('click', closeAiDrawer);
    ['aiTabBtnChat', 'aiTabBtnGuide', 'aiTabBtnSettings'].forEach(function (id) {
      var el = doc.getElementById(id);
      if (el) el.addEventListener('click', function () { selectAiDrawerTab(el.getAttribute('data-ai-tab')); });
    });
    doc.getElementById('btnCopyAiPrompt').addEventListener('click', function () {
      var pEl = doc.getElementById('aiPromptInput');
      var txt = pEl ? pEl.value.trim() : '';
      if (!txt) return;
      copyTextCompat(txt, function (ok) {
        setProgressFeedback('aiDrawerFeedback', ok ? '✓ 已复制提问内容' : '复制受限，请手动全选', !ok);
      });
    });
    doc.getElementById('btnClearDrawerChat').addEventListener('click', function () {
      drawerChatHistory = [];
      renderDrawerChatLog();
      setProgressFeedback('aiDrawerFeedback', '已清空对话记录', false);
    });
    doc.getElementById('btnDrawerSend').addEventListener('click', sendDrawerMessage);
    doc.getElementById('btnDshStopPoll').addEventListener('click', function () {
      stopPolling();
      setProgressFeedback('aiDrawerFeedback', '已停止等待 DSH 回复', false);
      setProgressFeedback('vocabAiFeedback', '已停止等待 DSH 回复', false);
    });
    doc.getElementById('btnAiLaunchApp').addEventListener('click', function () {
      var pEl = doc.getElementById('aiPromptInput');
      launchDeepSeekAppWithPrompt(pEl ? pEl.value : '', 'aiDrawerFeedback');
    });
    doc.getElementById('btnAiOpenWeb').addEventListener('click', function () {
      var pEl = doc.getElementById('aiPromptInput');
      openDeepSeekWebWithPrompt(pEl ? pEl.value : '', 'aiDrawerFeedback');
    });
    doc.getElementById('btnCopyAiReply').addEventListener('click', function () {
      var last = '';
      for (var i = drawerChatHistory.length - 1; i >= 0; i -= 1) {
        if (drawerChatHistory[i].role === 'assistant') { last = drawerChatHistory[i].content; break; }
      }
      if (!last) return;
      copyTextCompat(last, function (ok) {
        setProgressFeedback('aiDrawerFeedback', ok ? '✓ 已复制最新 AI 回复' : '手动复制即可', !ok);
      });
    });
    doc.getElementById('btnDshTest').addEventListener('click', testDshConnection);

    doc.getElementById('dshApiBaseInput').addEventListener('input', function (e) {
      state.dshApiBase = e.target.value.trim();
      refreshChannelPills();
      saveState({ flash: false });
    });
    doc.getElementById('dshTargetInput').addEventListener('input', function (e) {
      state.dshTarget = e.target.value.trim() || '@coordinator';
      saveState({ flash: false });
    });
    doc.getElementById('aiEndpointInput').addEventListener('input', function (e) {
      state.aiEndpoint = e.target.value.trim() || DEFAULT_AI_ENDPOINT;
      saveState({ flash: false });
    });
    doc.getElementById('aiModelSelect').addEventListener('change', function (e) {
      state.aiModel = e.target.value;
      saveState({ flash: false });
    });
    doc.getElementById('aiApiKeyInput').addEventListener('input', function (e) {
      writeStoredApiKey(e.target.value.trim());
      refreshChannelPills();
    });

    // 微信横幅与滚动恢复横幅
    var wechatCodeBtn = doc.getElementById('btnWechatOpenCode');
    if (wechatCodeBtn) wechatCodeBtn.addEventListener('click', openProgressModal);
    var wechatCloseBtn = doc.getElementById('btnCloseWechatWarn');
    if (wechatCloseBtn) {
      wechatCloseBtn.addEventListener('click', function () {
        userInteracted = true;
        state.wechatBannerDismissed = true;
        updateWechatBanner();
        saveState({ immediate: true });
      });
    }
    var resumeTopBtn = doc.getElementById('btnResumeScrollTop');
    if (resumeTopBtn) {
      resumeTopBtn.addEventListener('click', function () {
        userInteracted = true;
        hideScrollResumeBanner();
        state.scrollYByStage[String(state.activeStage || 1)] = 0;
        var firstToc = DATA['stage' + (state.activeStage || 1)].toc[0];
        state.lastSectionId = firstToc ? firstToc.id : '';
        state.lastSectionLabel = firstToc ? firstToc.label : '';
        saveState({ immediate: true });
        global.scrollTo({ top: 0, behavior: 'smooth' });
      });
    }
    var resumeCloseBtn = doc.getElementById('btnCloseScrollResume');
    if (resumeCloseBtn) resumeCloseBtn.addEventListener('click', hideScrollResumeBanner);

    // 桌面 & 手机 5 阶段导航
    doc.getElementById('desktopNav').addEventListener('click', function (e) {
      var tab = e.target.closest('.step-tab');
      if (tab) {
        userInteracted = true;
        switchStage(tab.getAttribute('data-stage'), true);
      }
    });
    doc.getElementById('mobileNav').addEventListener('click', function (e) {
      var tab = e.target.closest('.mob-tab');
      if (tab) {
        userInteracted = true;
        switchStage(tab.getAttribute('data-stage'), true);
      }
    });

    // 单词卡弹窗 + 双引擎发音 + 原地多轮 AI 气泡交互
    doc.getElementById('vocabBackdrop').addEventListener('click', closeVocabModal);
    doc.getElementById('vocabCloseBtn').addEventListener('click', closeVocabModal);
    doc.getElementById('vocabSpeakUsBtn').addEventListener('click', function (e) {
      if (!currentModalClicked && !currentModalLemma) return;
      playWordAudio(currentModalClicked || currentModalLemma, 'us', e.currentTarget);
    });
    doc.getElementById('vocabSpeakUkBtn').addEventListener('click', function (e) {
      if (!currentModalClicked && !currentModalLemma) return;
      playWordAudio(currentModalClicked || currentModalLemma, 'uk', e.currentTarget);
    });
    doc.getElementById('vocabAutoSpeakBtn').addEventListener('click', function () {
      userInteracted = true;
      state.autoSpeakWord = !state.autoSpeakWord;
      applyAutoSpeakButton();
      saveState();
      if (state.autoSpeakWord && (currentModalClicked || currentModalLemma)) {
        playWordAudio(currentModalClicked || currentModalLemma, 'us', doc.getElementById('vocabSpeakUsBtn'));
      }
    });
    doc.getElementById('vocabSpeakContextBtn').addEventListener('click', function (e) {
      if (!currentModalContext) return;
      playWordAudio(currentModalContext, 'us', e.currentTarget);
    });
    doc.getElementById('vocabStarBtn').addEventListener('click', function () {
      userInteracted = true;
      if (currentModalLemma) toggleSavedLemma(currentModalLemma);
    });
    doc.getElementById('vocabQuickChips').addEventListener('click', function (e) {
      var chip = e.target.closest('[data-vocab-ask]');
      if (chip) {
        userInteracted = true;
        sendVocabAiMessage(chip.getAttribute('data-vocab-ask'));
      }
    });
    doc.getElementById('vocabAiSendBtn').addEventListener('click', function () {
      userInteracted = true;
      var inp = doc.getElementById('vocabAiInput');
      if (!inp) return;
      var txt = inp.value.trim();
      if (!txt) return;
      inp.value = '';
      sendVocabAiMessage(txt);
    });
    doc.getElementById('vocabAiInput').addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        doc.getElementById('vocabAiSendBtn').click();
      }
    });
    doc.getElementById('vocabAiClearBtn').addEventListener('click', function () {
      if (currentModalLemma) {
        delete vocabChatSessions[currentModalLemma];
        renderCurrentVocabChat();
        setProgressFeedback('vocabAiFeedback', '已清空当前单词对话', false);
      }
    });
    doc.getElementById('vocabAiAppBtn').addEventListener('click', function () {
      if (!currentModalLemma) return;
      var hist = vocabChatSessions[currentModalLemma] || [];
      var lastUser = '';
      for (var i = hist.length - 1; i >= 0; i -= 1) {
        if (hist[i].role === 'user') { lastUser = hist[i].content; break; }
      }
      var prompt = buildVocabSystemContext() + '\n\n请帮我深度讲解这个词：\n' + (lastUser || '1）结合原句给出记忆点与 2 个双语例句；2）写作最易踩的介词/词性坑。');
      launchDeepSeekAppWithPrompt(prompt, 'vocabAiFeedback');
    });
    doc.getElementById('vocabAiSettingsBtn').addEventListener('click', function () {
      closeVocabModal();
      openAiDrawer({ tab: 'guide', badge: '免费接入教程' });
    });

    // 🌙 睡前磨耳朵 5 轨播放器事件绑定
    var bedtimeHeaderBtn = doc.getElementById('btnBedtimePlayer');
    if (bedtimeHeaderBtn) {
      bedtimeHeaderBtn.addEventListener('click', function () {
        userInteracted = true;
        openBedtimeModal();
      });
    }
    var bedtimeBackdrop = doc.getElementById('bedtimeBackdrop');
    if (bedtimeBackdrop) bedtimeBackdrop.addEventListener('click', closeBedtimeModal);
    var bedtimeCloseBtn = doc.getElementById('bedtimeCloseBtn');
    if (bedtimeCloseBtn) bedtimeCloseBtn.addEventListener('click', closeBedtimeModal);

    var bedtimePrevBtn = doc.getElementById('btnBedtimePrev');
    if (bedtimePrevBtn) {
      bedtimePrevBtn.addEventListener('click', function () {
        userInteracted = true;
        stepBedtimeTrack(-1);
      });
    }
    var bedtimePlayBtn = doc.getElementById('btnBedtimePlayPause');
    if (bedtimePlayBtn) {
      bedtimePlayBtn.addEventListener('click', function () {
        userInteracted = true;
        toggleBedtimePlayPause();
      });
    }
    var bedtimeNextBtn = doc.getElementById('btnBedtimeNext');
    if (bedtimeNextBtn) {
      bedtimeNextBtn.addEventListener('click', function () {
        userInteracted = true;
        stepBedtimeTrack(1);
      });
    }

    var bedtimeSeekEl = doc.getElementById('bedtimeSeekbar');
    if (bedtimeSeekEl) {
      bedtimeSeekEl.addEventListener('input', function (e) {
        userInteracted = true;
        bedtimeRuntime.isSeeking = true;
        seekBedtimeTrack(e.target ? e.target.value : bedtimeSeekEl.value);
      });
      bedtimeSeekEl.addEventListener('change', function (e) {
        userInteracted = true;
        bedtimeRuntime.isSeeking = false;
        seekBedtimeTrack(e.target ? e.target.value : bedtimeSeekEl.value);
      });
    }

    var bedtimeRateGroup = doc.getElementById('bedtimeRateGroup');
    if (bedtimeRateGroup) {
      bedtimeRateGroup.addEventListener('click', function (e) {
        var rBtn = e.target.closest('[data-bedtime-rate]');
        if (!rBtn) return;
        userInteracted = true;
        setBedtimeRate(rBtn.getAttribute('data-bedtime-rate'));
      });
    }

    var bedtimeLoopBtn = doc.getElementById('btnBedtimeLoopMode');
    if (bedtimeLoopBtn) {
      bedtimeLoopBtn.addEventListener('click', function () {
        userInteracted = true;
        toggleBedtimeLoopMode();
      });
    }

    var bedtimeDarkBtn = doc.getElementById('btnBedtimeDarkToggle');
    if (bedtimeDarkBtn) {
      bedtimeDarkBtn.addEventListener('click', function () {
        userInteracted = true;
        state.theme = state.theme === 'dark' ? 'light' : 'dark';
        saveState();
        applyTheme();
      });
    }

    var bedtimeLyricsBtn = doc.getElementById('btnBedtimeToggleLyrics');
    if (bedtimeLyricsBtn) {
      bedtimeLyricsBtn.addEventListener('click', function () {
        userInteracted = true;
        toggleBedtimeLyrics();
      });
    }

    var bedtimeTimerGroup = doc.getElementById('bedtimeTimerGroup');
    if (bedtimeTimerGroup) {
      bedtimeTimerGroup.addEventListener('click', function (e) {
        var tBtn = e.target.closest('[data-sleep-timer]');
        if (!tBtn) return;
        userInteracted = true;
        setBedtimeSleepTimer(tBtn.getAttribute('data-sleep-timer'));
      });
    }

    var bedtimePlaylistEl = doc.getElementById('bedtimePlaylist');
    if (bedtimePlaylistEl) {
      bedtimePlaylistEl.addEventListener('click', function (e) {
        var item = e.target.closest('[data-bedtime-idx]');
        if (!item) return;
        userInteracted = true;
        playBedtimeTrack(Number(item.getAttribute('data-bedtime-idx')), true);
      });
    }

    var bedtimeLyricsListEl = doc.getElementById('bedtimeLyricsList');
    if (bedtimeLyricsListEl) {
      bedtimeLyricsListEl.addEventListener('click', function (e) {
        var wordSpan = e.target.closest('.cet-word');
        if (!wordSpan) return;
        userInteracted = true;
        e.stopPropagation();
        e.preventDefault();
        openVocabModal(wordSpan.textContent, wordSpan.getAttribute('data-lemma'), extractWordContext(wordSpan));
      });
    }

    doc.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        var vocabOv = doc.getElementById('vocabOverlay');
        if (vocabOv && !vocabOv.hidden) {
          closeVocabModal();
          return;
        }
        closeBedtimeModal();
        closeProgressModal();
        closeAiDrawer();
      }
    });

    // 主体事件委托（先拦截播放控件、快捷发音按钮与 .cet-word，选项内点击绝不误触！）
    doc.getElementById('mainWrap').addEventListener('click', function (e) {
      var openBedtimeBtn = e.target.closest('[data-open-bedtime]');
      if (openBedtimeBtn) {
        userInteracted = true;
        openBedtimeModal();
        return;
      }

      var listenToggleBtn = e.target.closest('[data-listen-toggle]');
      if (listenToggleBtn) {
        userInteracted = true;
        toggleListenDrill(listenToggleBtn.getAttribute('data-listen-toggle'));
        return;
      }

      var listenBackBtn = e.target.closest('[data-listen-back]');
      if (listenBackBtn) {
        userInteracted = true;
        nudgeListenDrill(listenBackBtn.getAttribute('data-listen-back'), -5);
        return;
      }

      var listenReplayBtn = e.target.closest('[data-listen-replay]');
      if (listenReplayBtn) {
        userInteracted = true;
        replayListenDrill(listenReplayBtn.getAttribute('data-listen-replay'));
        return;
      }

      var listenRateBtn = e.target.closest('[data-listen-rate]');
      if (listenRateBtn) {
        userInteracted = true;
        setListenRate(listenRateBtn.getAttribute('data-listen-rate'));
        return;
      }

      var speakBtn = e.target.closest('[data-speak-word]');
      if (speakBtn) {
        userInteracted = true;
        e.stopPropagation();
        e.preventDefault();
        playWordAudio(speakBtn.getAttribute('data-speak-word'), 'us', speakBtn);
        return;
      }

      var wordSpan = e.target.closest('.cet-word');
      if (wordSpan) {
        userInteracted = true;
        e.stopPropagation();
        e.preventDefault();
        openVocabModal(wordSpan.textContent, wordSpan.getAttribute('data-lemma'), extractWordContext(wordSpan));
        return;
      }

      var transcriptToggleBtn = e.target.closest('[data-toggle-transcript]');
      if (transcriptToggleBtn) {
        userInteracted = true;
        var trId = transcriptToggleBtn.getAttribute('data-toggle-transcript');
        var trDrill = findListeningDrill(trId);
        var curTrShown = isTranscriptShown(trDrill);
        if (!isPlainObject(state.revealedTranscripts)) state.revealedTranscripts = {};
        state.revealedTranscripts[trId] = !curTrShown;
        saveState();
        renderAllStages();
        switchStage(state.activeStage, false);
        return;
      }

      var toggleDrillTransBtn = e.target.closest('[data-toggle-drill-trans]');
      if (toggleDrillTransBtn) {
        userInteracted = true;
        var dtId = toggleDrillTransBtn.getAttribute('data-toggle-drill-trans');
        var subIds = dtId === 's3_match_paras'
          ? ((DATA.stage3 && DATA.stage3.sec3B && DATA.stage3.sec3B.questions) || []).map(function (q) { return q.id; })
          : null;
        var curShown = isDrillTransShown(dtId, subIds);
        if (!isPlainObject(state.revealedDrills)) state.revealedDrills = {};
        state.revealedDrills[dtId] = !curShown;
        saveState();
        renderAllStages();
        switchStage(state.activeStage, false);
        return;
      }

      var aiDrillBtn = e.target.closest('[data-ai-drill]');
      if (aiDrillBtn) {
        userInteracted = true;
        var dId = aiDrillBtn.getAttribute('data-ai-drill');
        openAiDrawer({ badge: '真题精讲 · ' + dId, prompt: buildDrillAiPrompt(dId) });
        return;
      }
      var aiMatchBtn = e.target.closest('[data-ai-match]');
      if (aiMatchBtn) {
        userInteracted = true;
        var mId = aiMatchBtn.getAttribute('data-ai-match');
        openAiDrawer({ badge: '双锚点匹配 · ' + mId, prompt: buildMatchAiPrompt(mId) });
        return;
      }
      var aiTransBtn = e.target.closest('[data-ai-trans]');
      if (aiTransBtn) {
        userInteracted = true;
        var tId = aiTransBtn.getAttribute('data-ai-trans');
        openAiDrawer({ badge: '翻译三层拆干 · ' + tId, prompt: buildTransAiPrompt(tId) });
        return;
      }
      var aiEssayBtn = e.target.closest('[data-ai-essay]');
      if (aiEssayBtn) {
        userInteracted = true;
        openAiDrawer({ badge: '作文逐句批改与估分', prompt: buildEssayAiPrompt() });
        return;
      }
      var aiVocabBtn = e.target.closest('[data-ai-vocab-story]');
      if (aiVocabBtn) {
        userInteracted = true;
        openAiDrawer({ badge: '未熟生词编双语短文', prompt: buildVocabStoryAiPrompt(aiVocabBtn.getAttribute('data-ai-vocab-story')) });
        return;
      }

      var jumpBtn = e.target.closest('[data-jump-sec]');
      if (jumpBtn) {
        userInteracted = true;
        var secEl = doc.getElementById(jumpBtn.getAttribute('data-jump-sec'));
        if (secEl) {
          var headerEl = doc.querySelector('.site-header');
          var headerH = headerEl ? headerEl.getBoundingClientRect().height : 0;
          var top = Math.max(0, Math.round(secEl.getBoundingClientRect().top + (global.scrollY || global.pageYOffset || 0) - headerH - 12));
          global.scrollTo({ top: top, behavior: 'smooth' });
        }
        return;
      }

      var secDoneBtn = e.target.closest('[data-toggle-section]');
      if (secDoneBtn) {
        userInteracted = true;
        var sId = secDoneBtn.getAttribute('data-toggle-section');
        if (state.completedSections[sId]) delete state.completedSections[sId];
        else state.completedSections[sId] = true;
        saveState({ immediate: true });
        updateSectionDoneUI(sId);
        return;
      }

      var checkCard = e.target.closest('[data-toggle-check]');
      if (checkCard) {
        userInteracted = true;
        var ckId = checkCard.getAttribute('data-toggle-check');
        if (state.checkItems[ckId]) delete state.checkItems[ckId];
        else state.checkItems[ckId] = true;
        saveState();
        renderAllStages();
        switchStage(state.activeStage, false);
        return;
      }

      var maskedZh = e.target.closest('.vocab-card.hide-cn .vocab-zh-main, .vocab-card.hide-cn .vocab-example-zh, .vocab-card.hide-cn .poly-exam');
      if (maskedZh) { maskedZh.classList.toggle('revealed'); return; }
      var maskedChunk = e.target.closest('.cn-chunks-grid.hide-en .cn-chunk-en');
      if (maskedChunk) { maskedChunk.classList.toggle('revealed'); return; }

      var optBtn = e.target.closest('[data-drill-id]');
      if (optBtn) {
        if (e.target.closest('.cet-word')) return;
        userInteracted = true;
        var drillId = optBtn.getAttribute('data-drill-id');
        state.drillAnswers[drillId] = Number(optBtn.getAttribute('data-opt-idx'));
        if (!isPlainObject(state.revealedDrills)) state.revealedDrills = {};
        state.revealedDrills[drillId] = true;
        if (!isPlainObject(state.revealedTranscripts)) state.revealedTranscripts = {};
        state.revealedTranscripts[drillId] = true;
        saveState();
        renderAllStages();
        switchStage(state.activeStage, false);
        return;
      }

      var masterBtn = e.target.closest('[data-toggle-master]');
      if (masterBtn) {
        userInteracted = true;
        var wid = masterBtn.getAttribute('data-toggle-master');
        if (state.masteredWords[wid]) delete state.masteredWords[wid];
        else state.masteredWords[wid] = true;
        saveState();
        renderStage1();
        renderStage4();
        renderStage5();
        switchStage(state.activeStage, false);
        return;
      }

      var catBtn = e.target.closest('[data-vocab-cat]');
      if (catBtn) {
        userInteracted = true;
        state.vocabFilterCat = catBtn.getAttribute('data-vocab-cat');
        saveState();
        renderStage4();
        switchStage(state.activeStage, false);
        return;
      }

      var removeBtn = e.target.closest('[data-remove-saved]');
      if (removeBtn) {
        userInteracted = true;
        toggleSavedLemma(removeBtn.getAttribute('data-remove-saved'));
        return;
      }

      var actionBtn = e.target.closest('[data-action]');
      if (actionBtn) {
        userInteracted = true;
        var act = actionBtn.getAttribute('data-action');
        if (act === 'toggle-vocab-cn') {
          state.hideVocabCn = !state.hideVocabCn;
          saveState();
          renderStage1();
          renderStage4();
        } else if (act === 'toggle-unmastered-only') {
          state.vocabFilterUnmastered = !state.vocabFilterUnmastered;
          saveState();
          renderStage4();
        } else if (act === 'toggle-chunk-en') {
          state.hideChunkEn = !state.hideChunkEn;
          saveState();
          renderStage4();
        } else if (act === 'toggle-skeleton-simple') {
          state.skeletonSimpleOnly = !state.skeletonSimpleOnly;
          saveState();
          renderStage4();
          renderStage5();
        }
        switchStage(state.activeStage, false);
        return;
      }

      var layerBtn = e.target.closest('[data-toggle-layer]');
      if (layerBtn) {
        userInteracted = true;
        var lid = layerBtn.getAttribute('data-toggle-layer');
        var box = doc.getElementById('layer-' + lid);
        if (box) {
          var isOpen = box.classList.toggle('open');
          layerBtn.textContent = isOpen ? (lid.indexOf('s1_sent') === 0 ? '收起四步拆干 ▲' : '收起三层拆干 ▲') : (lid.indexOf('s1_sent') === 0 ? '展开四步拆干 ▼' : '展开三层拆干与双语译文 ▼');
          if (isOpen) state.openLayers[lid] = true;
          else delete state.openLayers[lid];
          saveState();
        }
        return;
      }

      var essayBtn = e.target.closest('[data-essay-tab]');
      if (essayBtn) {
        userInteracted = true;
        state.activeEssayIdx = Number(essayBtn.getAttribute('data-essay-tab'));
        saveState();
        renderStage4();
        switchStage(state.activeStage, false);
        return;
      }

      var feynmanBtn = e.target.closest('.feynman-q-btn');
      if (feynmanBtn) {
        userInteracted = true;
        var parent = feynmanBtn.closest('.feynman-item');
        var open = parent.classList.toggle('open');
        feynmanBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
        var arrow = feynmanBtn.querySelector('.feynman-arrow');
        if (arrow) arrow.textContent = open ? '收起答案 ▲' : '展开自检 ▼';
        var fid = parent.getAttribute('data-feynman-id');
        if (fid) {
          if (open) state.openFeynman[fid] = true;
          else delete state.openFeynman[fid];
          saveState();
        }
        return;
      }

      var completeBtn = e.target.closest('[data-complete-stage]');
      if (completeBtn) {
        userInteracted = true;
        var doneStage = completeBtn.getAttribute('data-complete-stage');
        var gotoStage = completeBtn.getAttribute('data-goto-stage');
        state.completedStages[String(doneStage)] = true;
        saveState({ immediate: true });
        if (gotoStage) {
          switchStage(Number(gotoStage), true);
        } else if (completeBtn.id === 'stage5PrintBtn') {
          switchStage(5, false);
          global.print();
        }
        return;
      }

      var gotoOnlyBtn = e.target.closest('[data-goto-stage]');
      if (gotoOnlyBtn) {
        userInteracted = true;
        switchStage(Number(gotoOnlyBtn.getAttribute('data-goto-stage')), true);
        return;
      }

      if (e.target.id === 'clearDraftBtn') {
        userInteracted = true;
        state.essayDraft = '';
        saveState({ immediate: true });
        var area = doc.getElementById('essayDraftInput');
        if (area) area.value = '';
        updateEssayWordCount();
      }
    });

    doc.getElementById('mainWrap').addEventListener('input', function (e) {
      if (e.target && e.target.id === 'essayDraftInput') {
        userInteracted = true;
        state.essayDraft = e.target.value;
        saveState();
        updateEssayWordCount();
        return;
      }
      var seekEl = e.target && e.target.closest ? e.target.closest('[data-listen-seek]') : null;
      if (seekEl) {
        userInteracted = true;
        listenRuntime.isSeeking = true;
        seekListenDrill(seekEl.getAttribute('data-listen-seek'), seekEl.value);
      }
    });

    doc.getElementById('mainWrap').addEventListener('change', function (e) {
      var seekEl = e.target && e.target.closest ? e.target.closest('[data-listen-seek]') : null;
      if (seekEl) {
        userInteracted = true;
        listenRuntime.isSeeking = false;
        seekListenDrill(seekEl.getAttribute('data-listen-seek'), seekEl.value);
      }
    });

    global.addEventListener('scroll', function () {
      if (!scrollTrackingReady) return;
      if (scrollSaveTimer) return;
      scrollSaveTimer = global.setTimeout(function () {
        scrollSaveTimer = null;
        captureScrollPosition();
        saveState({ flash: false });
      }, 150);
    }, { passive: true });

    doc.addEventListener('visibilitychange', function () {
      if (doc.hidden) {
        if (scrollTrackingReady) captureScrollPosition();
        saveState({ immediate: true });
      }
    });

    global.addEventListener('pagehide', function () {
      if (scrollTrackingReady) captureScrollPosition();
      saveState({ immediate: true });
    });

    global.addEventListener('beforeunload', function () {
      if (scrollTrackingReady) captureScrollPosition();
      saveState({ immediate: true });
    });
  }

  function init() {
    applyTheme();
    applySyllabusUI();
    applyExamCountdownUI();
    applyDrillTransButton();
    applyAutoSpeakButton();
    updateWechatBanner();
    renderAllStages();
    renderBedtimeUI();
    bindEvents();
    switchStage(state.activeStage || 1, false);
    restoreScrollPosition(true);
    probeLocalDshBridge();

    if (initSyncSource === 'hash') updateSaveStatusUI('✓ 已从网址还原进度', true);
    else if (initSyncSource === 'preloaded') updateSaveStatusUI('✓ 已从存档还原进度', true);
    else if (initSyncSource === 'winname') updateSaveStatusUI('✓ 已从缓存还原进度', true);
    else if (initSyncSource === 'cookie') updateSaveStatusUI('✓ 已从Cookie还原进度', true);

    readFromIdb(function (idbState) {
      if (userInteracted) return;
      if (!hadSyncLocalStorage && getProgressScore(idbState) > getProgressScore(state)) {
        applyRestoredState(idbState, '✓ 已从离线数据库恢复');
      }
    });
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init);
  else init();
})(window, document);
