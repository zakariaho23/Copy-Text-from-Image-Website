import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import dns from 'node:dns/promises';
import net from 'node:net';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const HOST = '0.0.0.0';
const isProduction = process.env.NODE_ENV === 'production';

const MAX_IMAGE_BYTES = 25 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 8000;
const MAX_REDIRECTS = 3;
const ALLOWED_IMAGE_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'image/bmp',
]);

function isBlockedIpv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // Carrier-grade NAT
  if (a === 169 && b === 254) return true; // Link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // Private 172.16/12
  if (a === 192 && b === 168) return true; // Private 192.168/16
  if (a === 192 && b === 0 && parts[2] === 2) return true; // TEST-NET
  if (a === 198 && (b === 18 || b === 19)) return true; // Benchmarking
  if (a >= 224) return true; // Multicast & reserved
  return false;
}

function isBlockedIp(rawIp: string): boolean {
  const ip = rawIp.toLowerCase().trim();
  const version = net.isIP(ip);
  if (version === 4) return isBlockedIpv4(ip);
  if (version === 6) {
    if (ip === '::' || ip === '::1') return true;
    if (ip.startsWith('fc') || ip.startsWith('fd')) return true; // Unique local
    if (ip.startsWith('fe8') || ip.startsWith('fe9') || ip.startsWith('fea') || ip.startsWith('feb')) {
      return true; // Link-local
    }
    if (ip.startsWith('ff')) return true; // Multicast
    if (ip.startsWith('::ffff:')) {
      return isBlockedIpv4(ip.slice('::ffff:'.length));
    }
    return false;
  }
  return true;
}

async function assertSafeExternalUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Please enter a valid web address starting with https:// or http://.');
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Only http:// and https:// image links are supported.');
  }

  if (parsed.username || parsed.password) {
    throw new Error('Image links with embedded credentials are not allowed.');
  }

  const hostname = parsed.hostname.toLowerCase();
  if (
    !hostname ||
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal')
  ) {
    throw new Error('Local or internal network addresses cannot be loaded.');
  }

  // Literal IP check
  const bareHost = hostname.startsWith('[') && hostname.endsWith(']')
    ? hostname.slice(1, -1)
    : hostname;
  if (net.isIP(bareHost)) {
    if (isBlockedIp(bareHost)) {
      throw new Error('This address points to a restricted network and cannot be loaded.');
    }
    return parsed;
  }

  // Resolve DNS records and block any private/loopback/metadata destination
  const records = await dns.lookup(bareHost, { all: true });
  if (records.length === 0) {
    throw new Error('Could not resolve that website address.');
  }
  for (const record of records) {
    if (isBlockedIp(record.address)) {
      throw new Error('This address points to a restricted network and cannot be loaded.');
    }
  }

  return parsed;
}

async function fetchSafeImage(rawUrl: string): Promise<{
  buffer: Buffer;
  contentType: string;
  fileName: string;
}> {
  let currentUrl = await assertSafeExternalUrl(rawUrl);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    let response: globalThis.Response | null = null;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      response = await fetch(currentUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          Accept: 'image/png,image/jpeg,image/webp,image/gif,image/bmp,image/*;q=0.8',
          'User-Agent': 'CopyTextFromImage/1.0',
        },
      });

      if (
        response.status >= 300 &&
        response.status < 400 &&
        response.headers.get('location')
      ) {
        if (hop === MAX_REDIRECTS) {
          throw new Error('Too many redirects while loading that image URL.');
        }
        const location = response.headers.get('location')!;
        const nextUrl = new URL(location, currentUrl).toString();
        currentUrl = await assertSafeExternalUrl(nextUrl);
        continue;
      }
      break;
    }

    if (!response || !response.ok) {
      throw new Error(`Could not download image (HTTP ${response?.status ?? 'error'}).`);
    }

    const rawMime = (response.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
    const contentType = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
    if (!ALLOWED_IMAGE_TYPES.has(contentType)) {
      throw new Error(
        'That link did not return a supported image (PNG, JPG, WebP, GIF, or BMP).',
      );
    }

    const declaredLength = Number(response.headers.get('content-length') ?? '0');
    if (Number.isFinite(declaredLength) && declaredLength > MAX_IMAGE_BYTES) {
      throw new Error('That image exceeds the 25 MB size limit.');
    }

    if (!response.body) {
      throw new Error('The image response was empty.');
    }

    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let totalBytes = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_IMAGE_BYTES) {
        await reader.cancel().catch(() => {});
        throw new Error('That image exceeds the 25 MB size limit.');
      }
      chunks.push(value);
    }

    if (totalBytes === 0) {
      throw new Error('The image file was empty.');
    }

    const extMap: Record<string, string> = {
      'image/png': 'png',
      'image/jpeg': 'jpg',
      'image/webp': 'webp',
      'image/gif': 'gif',
      'image/bmp': 'bmp',
    };
    const rawBase = path.basename(currentUrl.pathname) || 'imported-image';
    const cleanBase = rawBase.replace(/[^a-zA-Z0-9._-]+/g, '-').slice(0, 64) || 'imported-image';
    const hasExt = /\.(png|jpe?g|webp|gif|bmp)$/i.test(cleanBase);
    const fileName = hasExt ? cleanBase : `${cleanBase}.${extMap[contentType] ?? 'png'}`;

    return {
      buffer: Buffer.concat(chunks, totalBytes),
      contentType,
      fileName,
    };
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new Error('Timed out while trying to download that image.');
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

async function startServer(): Promise<void> {
  const app = express();

  app.disable('x-powered-by');
  app.use(express.json({ limit: '16kb' }));

  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Preserve legacy static HTML URLs by redirecting to the canonical root app
  app.get(['/copy-text-from-image.html', '/website/copy-text-from-image.html'], (_req: Request, res: Response) => {
    res.redirect(301, '/');
  });

  app.get('/health', (_req: Request, res: Response) => {
    res.status(200).json({ ok: true });
  });

  app.post('/api/fetch-image', async (req: Request, res: Response) => {
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
    if (!rawUrl || rawUrl.length > 2048) {
      res.status(400).json({ error: 'Please paste a valid image URL.' });
      return;
    }

    try {
      const { buffer, contentType, fileName } = await fetchSafeImage(rawUrl);
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('X-Image-Filename', encodeURIComponent(fileName));
      res.status(200).send(buffer);
    } catch (error) {
      const message =
        error instanceof Error && error.message
          ? error.message
          : 'Could not load that image URL.';
      res.status(400).json({ error: message });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        maxAge: '1h',
        index: 'index.html',
      }),
    );

    app.get('/{*splat}', (_req: Request, res: Response) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(503).send('Application build not found. Run npm run build first.');
      }
    });
  }

  const server = app.listen(PORT, HOST, () => {
    console.log(`Copy Text from Image running at http://${HOST}:${PORT}`);
  });

  const shutdown = () => {
    server.close(() => process.exit(0));
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

startServer().catch((error) => {
  console.error('Failed to start server:', error);
  process.exit(1);
});
