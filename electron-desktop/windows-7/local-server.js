// Serves the Next.js build of Shafy Doctor from this computer so the Windows 7 app opens
// without internet. Every page of the app is static, so no Next.js server is needed
// (Next.js 15 does not run on the Node.js inside Electron 22). Calls to /api/* (Ask Shafy,
// articles, marketing tools) are forwarded to the hosted app and need internet.
const fs = require('fs');
const http = require('http');
const https = require('https');
const path = require('path');

const remoteOrigin = new URL('https://doctor.shafy.dev');

const contentTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml',
  '.webmanifest': 'application/manifest+json',
  '.mp3': 'audio/mpeg',
  '.mp4': 'video/mp4',
  '.pdf': 'application/pdf',
};

/** Resolve `relative` inside `root`, refusing paths that escape it. */
function safeJoin(root, relative) {
  const target = path.join(root, relative);
  return target === root || target.startsWith(root + path.sep) ? target : null;
}

function isFile(filePath) {
  try {
    return Boolean(filePath) && fs.statSync(filePath).isFile();
  } catch {
    return false;
  }
}

function sendFile(res, filePath, status = 200, cache = 'no-cache') {
  res.writeHead(status, {
    'Content-Type': contentTypes[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
    'Cache-Control': cache,
    'X-Content-Type-Options': 'nosniff',
  });
  fs.createReadStream(filePath).pipe(res);
}

function proxyToRemote(req, res, pathname, search) {
  const headers = { ...req.headers, host: remoteOrigin.host };
  delete headers.origin;
  delete headers.referer;
  const upstream = https.request({
    hostname: remoteOrigin.hostname,
    path: pathname + search,
    method: req.method,
    headers,
  }, (response) => {
    const responseHeaders = { ...response.headers };
    // Cookies from the hosted app must stick to this local origin.
    if (responseHeaders['set-cookie']) {
      responseHeaders['set-cookie'] = responseHeaders['set-cookie'].map(cookie => cookie.replace(/;\s*Domain=[^;]*/i, ''));
    }
    res.writeHead(response.statusCode || 502, responseHeaders);
    response.pipe(res);
  });
  upstream.on('error', () => {
    if (res.headersSent) {
      res.destroy();
      return;
    }
    res.writeHead(503, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'This feature needs an internet connection. / هذه الميزة تحتاج اتصالاً بالإنترنت.' }));
  });
  req.pipe(upstream);
}

function createHandler(buildDir) {
  const pagesDir = path.join(buildDir, 'pages');
  const staticDir = path.join(buildDir, '_next', 'static');
  const publicDir = path.join(buildDir, 'public');
  const manifest = JSON.parse(fs.readFileSync(path.join(buildDir, 'routes-manifest.json'), 'utf8'));
  const dynamicRoutes = (manifest.dynamicRoutes || []).map(route => ({ page: route.page, regex: new RegExp(route.regex) }));

  function pageFile(pathname) {
    const clean = pathname.replace(/\/+$/, '') || '/index';
    const direct = [`${clean}.html`, `${clean}/index.html`]
      .map(candidate => safeJoin(pagesDir, candidate))
      .find(isFile);
    if (direct) return direct;
    const route = dynamicRoutes.find(({ regex }) => regex.test(pathname));
    return route ? safeJoin(pagesDir, `${route.page}.html`) : null;
  }

  return (req, res) => {
    let url;
    try {
      url = new URL(req.url, 'http://localhost');
    } catch {
      res.writeHead(400).end();
      return;
    }
    const pathname = decodeURIComponent(url.pathname);

    if (pathname.startsWith('/api/')) {
      proxyToRemote(req, res, url.pathname, url.search);
      return;
    }
    if (pathname === '/_next/image') {
      // Without the Next.js image optimizer, serve the original image.
      const source = url.searchParams.get('url') || '';
      const local = source.startsWith('/') && !source.startsWith('//') ? safeJoin(publicDir, source) : null;
      if (isFile(local)) {
        sendFile(res, local);
      } else if (/^https:\/\//.test(source)) {
        res.writeHead(302, { Location: source }).end();
      } else {
        res.writeHead(404).end();
      }
      return;
    }
    if (pathname.startsWith('/_next/static/')) {
      const file = safeJoin(staticDir, pathname.slice('/_next/static/'.length));
      if (isFile(file)) sendFile(res, file, 200, 'public, max-age=31536000, immutable');
      else res.writeHead(404).end();
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405).end();
      return;
    }

    const publicFile = safeJoin(publicDir, pathname);
    if (isFile(publicFile)) {
      sendFile(res, publicFile);
      return;
    }
    const page = pageFile(pathname);
    if (isFile(page)) {
      sendFile(res, page);
      return;
    }
    const notFound = safeJoin(pagesDir, '404.html');
    if (isFile(notFound)) sendFile(res, notFound, 404);
    else res.writeHead(404).end();
  };
}

function startLocalServer(buildDir, port) {
  const server = http.createServer(createHandler(buildDir));
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => resolve(server));
  });
}

module.exports = { startLocalServer };
