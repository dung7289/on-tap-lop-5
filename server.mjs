import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const APP_DIR = path.dirname(fileURLToPath(import.meta.url));
const APP_REAL = fs.realpathSync(APP_DIR);
const WORKSPACE_ROOT = path.resolve(APP_DIR, '..');
const WORKSPACE_REAL = fs.realpathSync(WORKSPACE_ROOT);
const DIST_DIR = path.join(APP_DIR, 'dist');
const PUBLIC_DIR = path.join(APP_DIR, 'public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.pdf': 'application/pdf',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.doc': 'application/msword',
  '.rar': 'application/vnd.rar',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
};

const INLINE_EXTS = new Set([
  '.pdf',
  '.html',
  '.htm',
  '.webp',
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.svg',
  '.txt',
]);

function parsePort(rawPort) {
  if (rawPort === undefined || rawPort === '') {
    return 5175;
  }
  const trimmed = String(rawPort).trim();
  if (!/^\d+$/.test(trimmed)) {
    return null;
  }
  const parsed = Number.parseInt(trimmed, 10);
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > 65535) {
    return null;
  }
  return parsed;
}

function getMimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return MIME_TYPES[ext] || 'application/octet-stream';
}

function sendJson(req, res, statusCode, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': String(Buffer.byteLength(body)),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...extraHeaders,
  });
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  res.end(body);
}

function sendHtml(req, res, statusCode, html, extraHeaders = {}) {
  res.writeHead(statusCode, {
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Length': String(Buffer.byteLength(html)),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...extraHeaders,
  });
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  res.end(html);
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function isDistReady() {
  try {
    const st = await fsp.stat(path.join(DIST_DIR, 'index.html'));
    return st.isFile();
  } catch {
    return false;
  }
}

async function getCatalogItemCount() {
  const candidates = [
    path.join(DIST_DIR, 'data', 'catalog.json'),
    path.join(PUBLIC_DIR, 'data', 'catalog.json'),
  ];
  for (const candidate of candidates) {
    try {
      const raw = await fsp.readFile(candidate, 'utf8');
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.items)) {
        return parsed.items.length;
      }
      return 0;
    } catch (err) {
      if (err && (err.code === 'ENOENT' || err.code === 'ENOTDIR')) {
        continue;
      }
      return 0;
    }
  }
  return 0;
}

function isInsideDir(targetReal, dirReal) {
  const targetLower = targetReal.toLowerCase();
  const dirLower = dirReal.toLowerCase();
  const prefix = dirLower.endsWith(path.sep) ? dirLower : dirLower + path.sep;
  return targetLower.startsWith(prefix);
}

function isInsideOrEqualDir(targetReal, dirReal) {
  const targetLower = targetReal.toLowerCase();
  const dirLower = dirReal.toLowerCase();
  const prefix = dirLower.endsWith(path.sep) ? dirLower : dirLower + path.sep;
  return targetLower === dirLower || targetLower.startsWith(prefix);
}

function buildNormalizedRelCandidates(segments) {
  const variants = [
    segments.join(path.sep),
    segments.map((s) => s.normalize('NFC')).join(path.sep),
    segments.map((s) => s.normalize('NFD')).join(path.sep),
  ];
  return [...new Set(variants)];
}

async function resolveSafeFile(baseDir, segments) {
  if (!segments || segments.length === 0) {
    return null;
  }
  let baseReal;
  try {
    baseReal = await fsp.realpath(baseDir);
  } catch {
    return null;
  }

  for (const rel of buildNormalizedRelCandidates(segments)) {
    const candidate = path.join(baseReal, rel);
    try {
      const realTarget = await fsp.realpath(candidate);
      if (!isInsideDir(realTarget, baseReal)) {
        return { forbidden: true };
      }
      const st = await fsp.stat(realTarget);
      if (!st.isFile()) {
        return null;
      }
      return { filePath: realTarget, stat: st };
    } catch (err) {
      if (err && (err.code === 'ENOENT' || err.code === 'ENOTDIR')) {
        continue;
      }
      throw err;
    }
  }
  return null;
}

function parseByteRange(rangeHeader, size) {
  const trimmed = String(rangeHeader).trim();
  const match = /^bytes=(\d*)-(\d*)$/i.exec(trimmed);
  if (!match) {
    return null;
  }
  const [, startStr, endStr] = match;
  if (startStr === '' && endStr === '') {
    return null;
  }

  if (startStr === '') {
    const suffixLen = Number(endStr);
    if (!Number.isSafeInteger(suffixLen) || suffixLen <= 0) {
      return null;
    }
    const start = Math.max(0, size - suffixLen);
    const end = size - 1;
    return { start, end };
  }

  if (endStr === '') {
    const start = Number(startStr);
    if (!Number.isSafeInteger(start) || start < 0 || start >= size) {
      return null;
    }
    return { start, end: size - 1 };
  }

  const start = Number(startStr);
  const end = Number(endStr);
  if (
    !Number.isSafeInteger(start) ||
    !Number.isSafeInteger(end) ||
    start < 0 ||
    start >= size ||
    end < start
  ) {
    return null;
  }
  return { start, end: Math.min(end, size - 1) };
}

function serveFileWithRange(req, res, filePath, stat, options = {}) {
  const size = stat.size;
  const ext = path.extname(filePath).toLowerCase();
  const mimeType = getMimeType(filePath);
  const headers = {
    'Content-Type': mimeType,
    'Accept-Ranges': 'bytes',
    'X-Content-Type-Options': 'nosniff',
    'Last-Modified': stat.mtime.toUTCString(),
    'Cache-Control': options.cacheControl || 'no-cache',
  };
  if (INLINE_EXTS.has(ext)) {
    headers['Content-Disposition'] = 'inline';
  }

  const rawRange = req.headers.range;
  if (rawRange !== undefined) {
    const rangeStr = Array.isArray(rawRange) ? rawRange[0] : String(rawRange);
    if (size === 0) {
      res.writeHead(416, {
        ...headers,
        'Content-Range': 'bytes */0',
        'Content-Length': '0',
      });
      res.end();
      return;
    }

    const parsedRange = parseByteRange(rangeStr, size);
    if (!parsedRange) {
      res.writeHead(416, {
        ...headers,
        'Content-Range': `bytes */${size}`,
        'Content-Length': '0',
      });
      res.end();
      return;
    }

    const { start, end } = parsedRange;
    const chunkSize = end - start + 1;
    res.writeHead(206, {
      ...headers,
      'Content-Range': `bytes ${start}-${end}/${size}`,
      'Content-Length': String(chunkSize),
    });
    if (req.method === 'HEAD') {
      res.end();
      return;
    }

    const stream = fs.createReadStream(filePath, { start, end });
    res.on('close', () => {
      if (!stream.destroyed) {
        stream.destroy();
      }
    });
    stream.on('error', (err) => {
      if (!res.headersSent) {
        sendJson(req, res, 500, { error: 'Failed to read file' });
      } else {
        res.destroy(err);
      }
    });
    stream.pipe(res);
    return;
  }

  res.writeHead(200, {
    ...headers,
    'Content-Length': String(size),
  });
  if (req.method === 'HEAD' || size === 0) {
    res.end();
    return;
  }

  const stream = fs.createReadStream(filePath);
  res.on('close', () => {
    if (!stream.destroyed) {
      stream.destroy();
    }
  });
  stream.on('error', (err) => {
    if (!res.headersSent) {
      sendJson(req, res, 500, { error: 'Failed to read file' });
    } else {
      res.destroy(err);
    }
  });
  stream.pipe(res);
}

async function handleFilesRequest(req, res, pathname) {
  if (pathname === '/files' || pathname === '/files/') {
    return sendJson(req, res, 400, { error: 'Empty file path' });
  }

  const rawSubpath = pathname.slice('/files/'.length);
  if (!rawSubpath) {
    return sendJson(req, res, 400, { error: 'Empty file path' });
  }

  if (/[\x00-\x1f\x7f\\]|%00|%5c/i.test(rawSubpath)) {
    return sendJson(req, res, 403, { error: 'Forbidden' });
  }

  const rawSegments = rawSubpath.split('/');
  if (/^[a-zA-Z]:|^[a-zA-Z]%3a/i.test(rawSegments[0])) {
    return sendJson(req, res, 403, { error: 'Forbidden' });
  }

  for (const rawSeg of rawSegments) {
    if (rawSeg === '' || rawSeg === '.' || rawSeg === '..') {
      return sendJson(req, res, 403, { error: 'Forbidden' });
    }
  }

  const decodedSegments = [];
  for (const rawSeg of rawSegments) {
    let seg;
    try {
      seg = decodeURIComponent(rawSeg);
    } catch {
      return sendJson(req, res, 400, { error: 'Invalid URL encoding' });
    }
    if (
      seg === '' ||
      seg === '.' ||
      seg === '..' ||
      seg.startsWith('.') ||
      /[\x00-\x1f\x7f/\\:]/.test(seg)
    ) {
      return sendJson(req, res, 403, { error: 'Forbidden' });
    }
    decodedSegments.push(seg);
  }

  if (decodedSegments[0].toLowerCase() === 'app') {
    return sendJson(req, res, 403, { error: 'Forbidden' });
  }

  let realTarget = null;
  for (const rel of buildNormalizedRelCandidates(decodedSegments)) {
    const candidate = path.join(WORKSPACE_ROOT, rel);
    try {
      realTarget = await fsp.realpath(candidate);
      break;
    } catch (err) {
      if (err && (err.code === 'ENOENT' || err.code === 'ENOTDIR')) {
        continue;
      }
      throw err;
    }
  }

  if (!realTarget) {
    return sendJson(req, res, 404, { error: 'File not found' });
  }

  if (!isInsideDir(realTarget, WORKSPACE_REAL) || isInsideOrEqualDir(realTarget, APP_REAL)) {
    return sendJson(req, res, 403, { error: 'Forbidden' });
  }

  const relFromWorkspace = path.relative(WORKSPACE_REAL, realTarget);
  const realSegments = relFromWorkspace.split(path.sep).filter(Boolean);
  if (
    realSegments.length === 0 ||
    realSegments[0].toLowerCase() === 'app' ||
    realSegments.some((s) => s.startsWith('.'))
  ) {
    return sendJson(req, res, 403, { error: 'Forbidden' });
  }

  const st = await fsp.stat(realTarget);
  if (!st.isFile()) {
    return sendJson(req, res, 403, { error: 'Forbidden: target is not a regular file' });
  }

  return serveFileWithRange(req, res, realTarget, st, { cacheControl: 'no-cache' });
}

function buildUnbuiltStatusHtml(boundPort, catalogItems) {
  const safePort = escapeHtml(boundPort);
  const safeCount = escapeHtml(catalogItems);
  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Ôn Tập Lớp 5 — Máy chủ đang hoạt động (Chưa build giao diện)</title>
  <style>
    :root {
      color-scheme: light;
    }
    body {
      margin: 0;
      min-height: 100vh;
      font-family: 'Be Vietnam Pro', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      background: #EFF6FF;
      color: #0F172A;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 24px;
    }
    .card {
      max-width: 680px;
      width: 100%;
      background: #FFFFFF;
      border: 2px solid #DCE7FE;
      border-radius: 22px;
      padding: 28px 32px;
      box-shadow: 0 10px 28px -8px rgba(37, 99, 235, 0.16), inset 0 -3px 0 0 rgba(219, 234, 254, 0.8);
    }
    .badge {
      display: inline-block;
      background: #FEF3C7;
      color: #92400E;
      border: 1px solid #FCD34D;
      border-radius: 999px;
      padding: 4px 12px;
      font-size: 13px;
      font-weight: 700;
      margin-bottom: 12px;
    }
    h1 {
      margin: 0 0 12px;
      font-size: 24px;
      color: #1E3A8A;
    }
    p {
      margin: 0 0 14px;
      line-height: 1.6;
      color: #334155;
    }
    pre {
      margin: 12px 0 18px;
      padding: 14px 16px;
      background: #0F172A;
      color: #F8FAFC;
      border-radius: 14px;
      overflow-x: auto;
      font-size: 14px;
      line-height: 1.5;
    }
    .meta {
      background: #F1F5FD;
      border: 1px solid #DCE7FE;
      border-radius: 14px;
      padding: 12px 16px;
      margin-bottom: 18px;
      font-size: 14px;
    }
    .links {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
    }
    a.btn {
      display: inline-block;
      text-decoration: none;
      background: #2563EB;
      color: #FFFFFF;
      font-weight: 600;
      padding: 10px 16px;
      border-radius: 12px;
      box-shadow: 0 3px 0 0 #1D4ED8;
    }
    a.btn-secondary {
      background: #F59E0B;
      color: #0F172A;
      box-shadow: 0 3px 0 0 #D97706;
    }
  </style>
</head>
<body>
  <main class="card">
    <div class="badge">Chưa có bản build giao diện (app/dist/)</div>
    <h1>Máy chủ Ôn Tập Lớp 5 đang chạy tại cổng ${safePort}</h1>
    <p>
      Máy chủ cục bộ đã sẵn sàng phục vụ API và tài liệu gốc tại <code>/files/...</code>, nhưng thư mục
      <code>app/dist/index.html</code> chưa được tạo.
    </p>
    <div class="meta">
      <div><strong>Trạng thái chỉ mục (catalog.json):</strong> ${safeCount} tài liệu</div>
      <div><strong>Trạng thái build (distReady):</strong> false</div>
    </div>
    <p>Hãy mở terminal trong thư mục <code>app/</code> và chạy lệnh sau để build giao diện React:</p>
    <pre>cd /d "${escapeHtml(APP_DIR)}"
npm.cmd run build</pre>
    <div class="links">
      <a class="btn" href="/api/health">Kiểm tra /api/health</a>
      <a class="btn btn-secondary" href="/data/catalog.json">Xem /data/catalog.json</a>
    </div>
  </main>
</body>
</html>`;
}

function createRequestHandler(getBoundPort) {
  return async (req, res) => {
    try {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        return sendJson(
          req,
          res,
          405,
          { error: 'Method Not Allowed' },
          { Allow: 'GET, HEAD' },
        );
      }

      const rawUrl = req.url || '/';
      let rawPathOnly = rawUrl.split(/[?#]/, 1)[0];
      if (/^https?:\/\//i.test(rawPathOnly)) {
        const afterScheme = rawPathOnly.replace(/^https?:\/\/[^/]*/i, '');
        rawPathOnly = afterScheme || '/';
      }
      if (!rawPathOnly.startsWith('/')) {
        return sendJson(req, res, 400, { error: 'Invalid URL' });
      }
      if (/[\x00-\x1f\x7f\\]|%00|%5c/i.test(rawPathOnly)) {
        return sendJson(req, res, 403, { error: 'Forbidden' });
      }
      for (const rawPart of rawPathOnly.split('/')) {
        if (rawPart === '.' || rawPart === '..') {
          return sendJson(req, res, 403, { error: 'Forbidden' });
        }
        if (rawPart.length > 0) {
          let decodedPart;
          try {
            decodedPart = decodeURIComponent(rawPart);
          } catch {
            return sendJson(req, res, 400, { error: 'Invalid URL encoding' });
          }
          if (
            decodedPart === '.' ||
            decodedPart === '..' ||
            decodedPart.startsWith('.') ||
            /[\x00-\x1f\x7f/\\]/.test(decodedPart)
          ) {
            return sendJson(req, res, 403, { error: 'Forbidden' });
          }
        }
      }
      if (rawPathOnly.startsWith('/files/') && rawPathOnly.slice('/files/'.length).includes('//')) {
        return sendJson(req, res, 403, { error: 'Forbidden' });
      }

      const pathname = rawPathOnly;

      if (pathname === '/api/health') {
        const [distReady, catalogItems] = await Promise.all([
          isDistReady(),
          getCatalogItemCount(),
        ]);
        return sendJson(req, res, 200, {
          ok: true,
          port: getBoundPort(),
          distReady,
          catalogItems,
        });
      }

      if (pathname === '/files' || pathname.startsWith('/files/')) {
        return await handleFilesRequest(req, res, pathname);
      }

      if (/[\x00-\x1f\x7f\\]|%00|%5c/i.test(pathname)) {
        return sendJson(req, res, 403, { error: 'Forbidden' });
      }

      const rawSegments = pathname.split('/').filter((s) => s.length > 0);
      const segments = [];
      for (const rawSeg of rawSegments) {
        if (rawSeg === '.' || rawSeg === '..') {
          return sendJson(req, res, 403, { error: 'Forbidden' });
        }
        let decodedSeg;
        try {
          decodedSeg = decodeURIComponent(rawSeg);
        } catch {
          return sendJson(req, res, 400, { error: 'Invalid URL encoding' });
        }
        if (
          decodedSeg === '' ||
          decodedSeg === '.' ||
          decodedSeg === '..' ||
          decodedSeg.startsWith('.') ||
          /[\x00-\x1f\x7f/\\]/.test(decodedSeg)
        ) {
          return sendJson(req, res, 403, { error: 'Forbidden' });
        }
        segments.push(decodedSeg);
      }

      if (segments[0] === 'api') {
        return sendJson(req, res, 404, { error: 'Not found' });
      }

      if (segments[0] === 'data' || segments[0] === 'rendered') {
        if (segments.length < 2) {
          return sendJson(req, res, 404, { error: 'Not found' });
        }
        const fromDist = await resolveSafeFile(DIST_DIR, segments);
        if (fromDist?.forbidden) {
          return sendJson(req, res, 403, { error: 'Forbidden' });
        }
        if (fromDist) {
          return serveFileWithRange(req, res, fromDist.filePath, fromDist.stat, {
            cacheControl: segments[0] === 'data' ? 'no-store' : 'no-cache',
          });
        }
        const fromPublic = await resolveSafeFile(PUBLIC_DIR, segments);
        if (fromPublic?.forbidden) {
          return sendJson(req, res, 403, { error: 'Forbidden' });
        }
        if (fromPublic) {
          return serveFileWithRange(req, res, fromPublic.filePath, fromPublic.stat, {
            cacheControl: segments[0] === 'data' ? 'no-store' : 'no-cache',
          });
        }
        return sendJson(req, res, 404, { error: 'Not found' });
      }

      if (segments[0] === 'assets') {
        if (segments.length < 2) {
          return sendJson(req, res, 404, { error: 'Not found' });
        }
        const fromDist = await resolveSafeFile(DIST_DIR, segments);
        if (fromDist?.forbidden) {
          return sendJson(req, res, 403, { error: 'Forbidden' });
        }
        if (fromDist) {
          return serveFileWithRange(req, res, fromDist.filePath, fromDist.stat, {
            cacheControl: 'public, max-age=31536000, immutable',
          });
        }
        return sendJson(req, res, 404, { error: 'Not found' });
      }

      if (segments.length > 0) {
        const exactDist = await resolveSafeFile(DIST_DIR, segments);
        if (exactDist?.forbidden) {
          return sendJson(req, res, 403, { error: 'Forbidden' });
        }
        if (exactDist) {
          const ext = path.extname(exactDist.filePath).toLowerCase();
          return serveFileWithRange(req, res, exactDist.filePath, exactDist.stat, {
            cacheControl: ext === '.html' || ext === '.htm' ? 'no-store' : 'no-cache',
          });
        }

        const lastSeg = segments[segments.length - 1];
        const ext = path.posix.extname(lastSeg).toLowerCase();
        if (ext !== '' && ext !== '.html' && ext !== '.htm') {
          return sendJson(req, res, 404, { error: 'Not found' });
        }
      }

      const distIndex = await resolveSafeFile(DIST_DIR, ['index.html']);
      if (distIndex && !distIndex.forbidden) {
        return serveFileWithRange(req, res, distIndex.filePath, distIndex.stat, {
          cacheControl: 'no-store',
        });
      }

      const catalogItems = await getCatalogItemCount();
      return sendHtml(req, res, 200, buildUnbuiltStatusHtml(getBoundPort(), catalogItems));
    } catch (err) {
      console.error('[server] Lỗi xử lý yêu cầu:', err);
      if (!res.headersSent) {
        return sendJson(req, res, 500, { error: 'Internal Server Error' });
      }
      res.destroy(err);
    }
  };
}

const port = parsePort(process.env.PORT);
if (port === null) {
  console.error(
    `[server] Lỗi: PORT không hợp lệ "${process.env.PORT}" (phải là số nguyên từ 0 đến 65535).`,
  );
  process.exit(1);
}

const explicitHost = process.env.HOST && process.env.HOST.trim() !== ''
  ? process.env.HOST.trim()
  : null;
const primaryHost = explicitHost || '127.0.0.1';

let boundPort = port;
const handler = createRequestHandler(() => boundPort);

const primaryServer = http.createServer(handler);
let secondaryServer = null;

primaryServer.on('error', (err) => {
  console.error(`[server] Không thể khởi động máy chủ trên ${primaryHost}:${port}:`, err.message);
  process.exit(1);
});

primaryServer.listen(port, primaryHost, () => {
  const addr = primaryServer.address();
  if (addr && typeof addr === 'object') {
    boundPort = addr.port;
  }
  console.log(`[server] Máy chủ Ôn Tập Lớp 5 đang chạy tại http://${primaryHost}:${boundPort}`);

  if (!explicitHost) {
    const ipv6Server = http.createServer(handler);
    ipv6Server.on('error', (err) => {
      const ignored = new Set(['EADDRNOTAVAIL', 'EAFNOSUPPORT', 'EADDRINUSE', 'EACCES']);
      if (!ignored.has(err?.code)) {
        console.warn('[server] Cảnh báo IPv6 ::1:', err?.message || err);
      }
    });
    ipv6Server.listen(boundPort, '::1', () => {
      secondaryServer = ipv6Server;
      console.log(`[server] Đã mở thêm loopback IPv6 tại http://[::1]:${boundPort}`);
    });
  }
});

let shuttingDown = false;
function shutdown(signal) {
  if (shuttingDown) {
    return;
  }
  shuttingDown = true;
  console.log(`[server] Nhận tín hiệu ${signal}, đang đóng máy chủ...`);

  const servers = [primaryServer];
  if (secondaryServer) {
    servers.push(secondaryServer);
  }

  let pending = servers.length;
  const done = () => {
    pending -= 1;
    if (pending <= 0) {
      process.exit(0);
    }
  };

  for (const srv of servers) {
    try {
      srv.close(() => done());
      srv.closeAllConnections?.();
    } catch {
      done();
    }
  }

  setTimeout(() => process.exit(0), 2000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
