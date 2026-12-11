#!/usr/bin/env node
/**
 * OpenCET 零依赖本地静态服务与 DSH 自动桥接代理（默认端口 8097）
 * 1. 自动读取 ~/.dsh/workbench-v2/runtime-endpoint.json 发现运行中的 DSH 工作台；
 * 2. 提供同源 /api/dsh-bridge/* 与 /api/workbench-v2/* 反向代理，彻底绕开浏览器跨端口限制；
 * 3. 提供 /api/dsh-bridge/status 实时状态检测接口；
 * 4. 静态托管 index.html / css / js / audio / docs，支持音频 HTTP Range (206 Partial Content) 拖动。
 */

'use strict';

const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { URL } = require('url');

const ROOT_DIR = path.resolve(__dirname, '..');
const DEFAULT_PORT = Number(process.env.PORT || 8097);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.wav': 'audio/wav'
};

function resolveDshEndpoint() {
  const explicit = process.env.DSH_API_BASE && process.env.DSH_API_BASE.trim();
  if (explicit) {
    return { apiBase: explicit.replace(/\/+$/, ''), source: 'env:DSH_API_BASE' };
  }
  const dshHome = process.env.DSH_HOME && process.env.DSH_HOME.trim()
    ? path.resolve(process.env.DSH_HOME.trim())
    : path.join(os.homedir(), '.dsh');
  const wbHome = process.env.DSH_WORKBENCH_HOME && process.env.DSH_WORKBENCH_HOME.trim()
    ? path.resolve(process.env.DSH_WORKBENCH_HOME.trim())
    : path.join(dshHome, 'workbench-v2');
  const epFile = path.join(wbHome, 'runtime-endpoint.json');
  if (fs.existsSync(epFile)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(epFile, 'utf8'));
      if (parsed && typeof parsed.apiBase === 'string' && parsed.apiBase.trim()) {
        return {
          apiBase: parsed.apiBase.trim().replace(/\/+$/, ''),
          origin: parsed.origin || '',
          pid: parsed.pid || null,
          source: epFile
        };
      }
    } catch (_e) {
      // ignore malformed json
    }
  }
  return { apiBase: '', source: 'none' };
}

function sendJson(res, status, obj) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(obj));
}

function checkDshAlive(apiBase) {
  return new Promise((resolve) => {
    if (!apiBase) return resolve(false);
    try {
      const target = new URL(apiBase + '/state');
      const client = target.protocol === 'https:' ? https : http;
      const req = client.request(target, { method: 'GET', timeout: 1500 }, (r) => {
        r.resume();
        resolve(r.statusCode >= 200 && r.statusCode < 500);
      });
      req.on('error', () => resolve(false));
      req.on('timeout', () => {
        req.destroy();
        resolve(false);
      });
      req.end();
    } catch (_e) {
      resolve(false);
    }
  });
}

function proxyToDsh(req, res, suffixPath, apiBase) {
  if (!apiBase) {
    return sendJson(res, 503, {
      ok: false,
      error: '未检测到运行中的 DSH 工作台（未找到 ~/.dsh/workbench-v2/runtime-endpoint.json）。请先启动 DSH。'
    });
  }
  let targetUrl;
  try {
    targetUrl = new URL(apiBase + suffixPath);
  } catch (_e) {
    return sendJson(res, 400, { ok: false, error: '无效的 DSH apiBase 地址' });
  }

  const client = targetUrl.protocol === 'https:' ? https : http;
  const headers = Object.assign({}, req.headers, { host: targetUrl.host });
  delete headers.origin;
  delete headers.referer;

  const proxyReq = client.request(
    targetUrl,
    { method: req.method, headers, timeout: 15000 },
    (proxyRes) => {
      res.statusCode = proxyRes.statusCode || 502;
      Object.keys(proxyRes.headers).forEach((k) => {
        if (k.toLowerCase() !== 'transfer-encoding') {
          res.setHeader(k, proxyRes.headers[k]);
        }
      });
      res.setHeader('Access-Control-Allow-Origin', '*');
      proxyRes.pipe(res);
    }
  );

  proxyReq.on('error', (err) => {
    sendJson(res, 502, { ok: false, error: 'DSH 桥接转发失败: ' + err.message });
  });
  proxyReq.on('timeout', () => {
    proxyReq.destroy();
    sendJson(res, 504, { ok: false, error: 'DSH 桥接请求超时' });
  });

  req.pipe(proxyReq);
}

function serveStatic(req, res, pathname) {
  let relPath = decodeURIComponent(pathname.split('?')[0]);
  if (relPath === '/' || relPath === '') relPath = '/index.html';
  const safePath = path.normalize(relPath).replace(/^(\.\.[/\\])+/, '').replace(/^[/\\]+/, '');
  let absPath = path.resolve(ROOT_DIR, safePath);
  if (absPath !== ROOT_DIR && !absPath.startsWith(ROOT_DIR + path.sep)) {
    res.statusCode = 403;
    return res.end('Forbidden');
  }
  if (fs.existsSync(absPath) && fs.statSync(absPath).isDirectory()) {
    absPath = path.join(absPath, 'index.html');
  }
  if (!fs.existsSync(absPath) || !fs.statSync(absPath).isFile()) {
    res.statusCode = 404;
    return res.end('Not Found');
  }

  const stat = fs.statSync(absPath);
  const fileSize = stat.size;
  const ext = path.extname(absPath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const rangeHeader = req.headers.range;

  if (rangeHeader) {
    const m = /^bytes=(\d*)-(\d*)$/i.exec(String(rangeHeader).trim());
    if (!m || (!m[1] && !m[2])) {
      res.writeHead(416, {
        'Content-Range': `bytes */${fileSize}`,
        'Accept-Ranges': 'bytes'
      });
      return res.end();
    }

    let start;
    let end;
    if (m[1] === '') {
      const suffixLen = Number(m[2]);
      start = Math.max(0, fileSize - suffixLen);
      end = fileSize - 1;
    } else {
      start = Number(m[1]);
      end = m[2] === '' ? fileSize - 1 : Math.min(Number(m[2]), fileSize - 1);
    }

    if (isNaN(start) || isNaN(end) || start < 0 || start >= fileSize || start > end) {
      res.writeHead(416, {
        'Content-Range': `bytes */${fileSize}`,
        'Accept-Ranges': 'bytes'
      });
      return res.end();
    }

    const chunkSize = end - start + 1;
    res.writeHead(206, {
      'Content-Type': contentType,
      'Accept-Ranges': 'bytes',
      'Content-Range': `bytes ${start}-${end}/${fileSize}`,
      'Content-Length': chunkSize,
      'Cache-Control': 'no-cache'
    });
    if (req.method === 'HEAD') {
      return res.end();
    }
    return fs.createReadStream(absPath, { start, end }).pipe(res);
  }

  res.writeHead(200, {
    'Content-Type': contentType,
    'Content-Length': fileSize,
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'no-cache'
  });
  if (req.method === 'HEAD') {
    return res.end();
  }
  fs.createReadStream(absPath).pipe(res);
}

const server = http.createServer(async (req, res) => {
  const reqUrl = req.url || '/';
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, HEAD, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Range');
    return res.end();
  }

  if (reqUrl === '/api/dsh-bridge/status') {
    const info = resolveDshEndpoint();
    const alive = await checkDshAlive(info.apiBase);
    return sendJson(res, 200, {
      ok: true,
      dshConnected: alive,
      apiBase: info.apiBase,
      source: info.source
    });
  }

  if (reqUrl.startsWith('/api/dsh-bridge/')) {
    const info = resolveDshEndpoint();
    const suffix = reqUrl.slice('/api/dsh-bridge'.length);
    return proxyToDsh(req, res, suffix, info.apiBase);
  }

  if (reqUrl.startsWith('/api/workbench-v2/')) {
    const info = resolveDshEndpoint();
    const suffix = reqUrl.slice('/api/workbench-v2'.length);
    return proxyToDsh(req, res, suffix, info.apiBase);
  }

  return serveStatic(req, res, reqUrl);
});

server.listen(DEFAULT_PORT, '127.0.0.1', () => {
  const info = resolveDshEndpoint();
  console.log(`OpenCET Bridge Server running at: http://127.0.0.1:${DEFAULT_PORT}`);
  console.log(`DSH endpoint discovery (${info.source}): ${info.apiBase || '(not detected yet, static mode active)'}`);
});
