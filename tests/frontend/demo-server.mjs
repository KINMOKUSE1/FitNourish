import { createServer, request } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const STATIC_ROOT = join(process.cwd(), 'src/main/resources/static');
const PORT = Number(process.env.PORT || 8090);
const BACKEND = process.env.BACKEND || 'http://127.0.0.1:8080';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json; charset=utf-8',
};

const backend = new URL(BACKEND);

createServer((req, res) => {
  if (req.url.startsWith('/api/')) {
    const upstream = request({
      hostname: backend.hostname,
      port: backend.port || 80,
      path: req.url,
      method: req.method,
      headers: { ...req.headers, host: backend.host },
    }, (upstreamRes) => {
      res.writeHead(upstreamRes.statusCode || 502, upstreamRes.headers);
      upstreamRes.pipe(res);
    });
    upstream.on('error', () => {
      res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: '无法连接后端 ' + BACKEND + '，请先启动 Spring Boot。', code: 'NETWORK' }));
    });
    req.pipe(upstream);
    return;
  }

  let file = req.url === '/' ? '/index.html' : req.url.split('?')[0];
  const safe = normalize(file).replace(/^(\.\.(\/|\\|$))+/, '');
  const full = join(STATIC_ROOT, safe);
  if (!full.startsWith(STATIC_ROOT) || !existsSync(full) || statSync(full).isDirectory()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('not found');
    return;
  }
  res.writeHead(200, { 'Content-Type': MIME[extname(full)] || 'application/octet-stream' });
  res.end(readFileSync(full));
}).listen(PORT, '127.0.0.1', () => {
  console.log('FitNourish 前端演示: http://127.0.0.1:' + PORT);
  console.log('API 代理目标: ' + BACKEND);
});
