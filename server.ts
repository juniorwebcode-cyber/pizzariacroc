import crypto from 'crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const app = express();

app.use(express.json({ limit: '5mb' }));

const uploadsDir = path.resolve(__dirname, 'public', 'uploads');
const dataDir = path.resolve(__dirname, '.data');
const adminAuthFile = path.resolve(dataDir, 'admin-auth.json');
const storeDataFile = path.resolve(dataDir, 'store-state.json');

if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

app.use('/uploads', express.static(uploadsDir));

// Ephemeral fallback secret if SESSION_SECRET env var is unset
const RUNTIME_SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

const DEFAULT_ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'admin@x.com').trim().toLowerCase();

interface StoredAdminCredential {
  email: string;
  salt: string;
  hash: string;
  claimedAt: string;
}

function readClaimedCredential(): StoredAdminCredential | null {
  try {
    if (!fs.existsSync(adminAuthFile)) return null;
    const raw = fs.readFileSync(adminAuthFile, 'utf8');
    const parsed = JSON.parse(raw) as StoredAdminCredential;
    if (parsed && parsed.email && parsed.salt && parsed.hash) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function isPasscodeConfigured(): boolean {
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  if (envPass && envPass.length > 0) return true;
  return Boolean(readClaimedCredential());
}

function signSessionToken(email: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      email,
      role: 'admin',
      exp: Date.now() + 12 * 60 * 60 * 1000,
    })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', RUNTIME_SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifySessionToken(token: string): { email: string } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', RUNTIME_SESSION_SECRET)
    .update(payload)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      email?: string;
      role?: string;
      exp?: number;
    };
    if (decoded.role !== 'admin' || !decoded.email || !decoded.exp || decoded.exp < Date.now()) {
      return null;
    }
    return { email: decoded.email };
  } catch {
    return null;
  }
}

// Optional Firebase ID token verification for Google Sign-In admin uploads (no IAM required)
let cachedCerts: { certs: Record<string, string>; expiresAt: number } | null = null;

async function getGooglePublicCerts(): Promise<Record<string, string>> {
  if (cachedCerts && cachedCerts.expiresAt > Date.now()) {
    return cachedCerts.certs;
  }
  const resp = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!resp.ok) return {};
  const certs = (await resp.json()) as Record<string, string>;
  cachedCerts = { certs, expiresAt: Date.now() + 60 * 60 * 1000 };
  return certs;
}

async function verifyFirebaseAdminJwt(token: string): Promise<string | null> {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8')) as {
      kid?: string;
      alg?: string;
    };
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as {
      email?: string;
      email_verified?: boolean;
      aud?: string;
      exp?: number;
    };

    if (!header.kid || header.alg !== 'RS256') return null;
    if (!payload.email_verified || !payload.exp || payload.exp * 1000 < Date.now()) return null;

    const certs = await getGooglePublicCerts();
    const cert = certs[header.kid];
    if (!cert) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${parts[0]}.${parts[1]}`);
    const valid = verifier.verify(cert, parts[2], 'base64url');
    if (!valid) return null;

    if (payload.email === 'jonasweb2rj@gmail.com' || payload.email === DEFAULT_ADMIN_EMAIL) {
      return payload.email;
    }
    return null;
  } catch {
    return null;
  }
}

async function requireAdmin(req: Request, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Autenticação administrativa necessária.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const serverSession = verifySessionToken(token);
  if (serverSession) {
    next();
    return;
  }
  const firebaseEmail = await verifyFirebaseAdminJwt(token);
  if (firebaseEmail) {
    next();
    return;
  }
  res.status(401).json({ error: 'Sessão inválida ou expirada.' });
}

// Admin Auth Status
app.get('/api/admin/status', (_req, res) => {
  res.json({
    configured: isPasscodeConfigured(),
    email: DEFAULT_ADMIN_EMAIL,
  });
});

// One-Time First-Run Setup / Claim Route (locks itself once claimed or when ADMIN_PASSCODE env is set)
app.post('/api/admin/setup', (req, res) => {
  if (isPasscodeConfigured()) {
    res.status(403).json({ error: 'A senha administrativa já foi configurada.' });
    return;
  }

  const { email, password } = req.body as { email?: string; password?: string };
  const normalizedEmail = (email || '').trim().toLowerCase();
  if (normalizedEmail !== DEFAULT_ADMIN_EMAIL) {
    res.status(400).json({ error: `Use o e-mail administrativo ${DEFAULT_ADMIN_EMAIL}.` });
    return;
  }
  if (!password || typeof password !== 'string' || password.length < 6 || password.length > 128) {
    res.status(400).json({ error: 'A senha deve ter entre 6 e 128 caracteres.' });
    return;
  }

  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  const record: StoredAdminCredential = {
    email: normalizedEmail,
    salt,
    hash,
    claimedAt: new Date().toISOString(),
  };

  fs.writeFileSync(adminAuthFile, JSON.stringify(record, null, 2), { mode: 0o600 });
  const token = signSessionToken(normalizedEmail);
  res.json({ token, email: normalizedEmail });
});

// Admin Login Route
app.post('/api/admin/login', (req, res) => {
  const { email, password } = req.body as { email?: string; password?: string };
  const normalizedEmail = (email || '').trim().toLowerCase();

  if (!password || typeof password !== 'string') {
    res.status(400).json({ error: 'Informe e-mail e senha.' });
    return;
  }

  if (normalizedEmail !== DEFAULT_ADMIN_EMAIL) {
    res.status(401).json({ error: 'Credenciais inválidas.' });
    return;
  }

  const envPasscode = process.env.ADMIN_PASSCODE?.trim();
  if (envPasscode && envPasscode.length > 0) {
    const a = crypto.createHash('sha256').update(password).digest();
    const b = crypto.createHash('sha256').update(envPasscode).digest();
    if (!crypto.timingSafeEqual(a, b)) {
      res.status(401).json({ error: 'E-mail ou senha incorretos.' });
      return;
    }
    const token = signSessionToken(normalizedEmail);
    res.json({ token, email: normalizedEmail });
    return;
  }

  const claimed = readClaimedCredential();
  if (!claimed) {
    res.status(403).json({ error: 'Senha inicial ainda não configurada.', needsSetup: true });
    return;
  }

  const candidateHash = crypto.scryptSync(password, claimed.salt, 64);
  const storedHash = Buffer.from(claimed.hash, 'hex');
  if (candidateHash.length !== storedHash.length || !crypto.timingSafeEqual(candidateHash, storedHash)) {
    res.status(401).json({ error: 'E-mail ou senha incorretos.' });
    return;
  }

  const token = signSessionToken(normalizedEmail);
  res.json({ token, email: normalizedEmail });
});

app.get('/api/admin/verify', (req, res) => {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ valid: false });
    return;
  }
  const session = verifySessionToken(authHeader.slice(7).trim());
  if (!session) {
    res.status(401).json({ valid: false });
    return;
  }
  res.json({ valid: true, email: session.email });
});

// Server-side Storefront / Admin Backup State (for server-authenticated admin@x.com operations)
function readServerStoreState(): Record<string, unknown> {
  try {
    if (!fs.existsSync(storeDataFile)) return {};
    return JSON.parse(fs.readFileSync(storeDataFile, 'utf8')) as Record<string, unknown>;
  } catch {
    return {};
  }
}

function writeServerStoreState(next: Record<string, unknown>): void {
  fs.writeFileSync(storeDataFile, JSON.stringify(next, null, 2));
}

app.get('/api/storefront', (_req, res) => {
  const state = readServerStoreState();
  res.json({
    settings: state.settings ?? null,
    products: state.products ?? null,
    neighborhoods: state.neighborhoods ?? null,
  });
});

app.post('/api/admin/storefront', requireAdmin, (req, res) => {
  const { settings, products, neighborhoods } = req.body as Record<string, unknown>;
  const current = readServerStoreState();
  if (settings !== undefined) current.settings = settings;
  if (products !== undefined) current.products = products;
  if (neighborhoods !== undefined) current.neighborhoods = neighborhoods;
  writeServerStoreState(current);
  res.json({ ok: true });
});

app.get('/api/admin/orders', requireAdmin, (_req, res) => {
  const current = readServerStoreState();
  res.json({ orders: Array.isArray(current.orders) ? current.orders : [] });
});

app.post('/api/orders/mirror', (req, res) => {
  const { order } = req.body as { order?: Record<string, unknown> };
  if (!order || typeof order !== 'object' || !order.orderNumber) {
    res.status(400).json({ error: 'Pedido inválido.' });
    return;
  }
  const current = readServerStoreState();
  const orders = Array.isArray(current.orders) ? current.orders : [];
  current.orders = [order, ...orders].slice(0, 500);
  writeServerStoreState(current);
  res.json({ ok: true });
});

app.patch('/api/admin/orders/:orderId', requireAdmin, (req, res) => {
  const { orderId } = req.params;
  const { status } = req.body as { status?: string };
  const current = readServerStoreState();
  const orders = Array.isArray(current.orders) ? (current.orders as Array<Record<string, unknown>>) : [];
  current.orders = orders.map((o) => (o.id === orderId ? { ...o, status } : o));
  writeServerStoreState(current);
  res.json({ ok: true });
});

// Protected Image Upload Endpoint with strict path confinement
app.post('/api/upload', requireAdmin, (req, res) => {
  try {
    const { filename, dataUrl } = req.body as {
      filename?: string;
      dataUrl?: string;
    };

    if (!dataUrl || typeof dataUrl !== 'string') {
      res.status(400).json({ error: 'Imagem inválida.' });
      return;
    }

    const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp|gif);base64,(.+)$/i);
    if (!match) {
      res.status(400).json({ error: 'Formato de imagem não suportado.' });
      return;
    }

    const ext = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
    const buffer = Buffer.from(match[2], 'base64');
    if (buffer.length > 4 * 1024 * 1024) {
      res.status(400).json({ error: 'Imagem excede o limite de 4MB.' });
      return;
    }

    const safeBase = (filename || 'produto')
      .replace(/\.[^/.]+$/, '')
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 40);
    const outName = `${safeBase || 'img'}_${Date.now().toString(36)}.${ext}`;
    const resolvedTarget = path.resolve(uploadsDir, outName);
    if (!resolvedTarget.startsWith(uploadsDir + path.sep)) {
      res.status(400).json({ error: 'Caminho de arquivo inválido.' });
      return;
    }

    fs.writeFileSync(resolvedTarget, buffer);
    res.json({ url: `/uploads/${outName}` });
  } catch (err) {
    console.error('Upload error:', err);
    res.status(500).json({ error: 'Erro interno ao salvar imagem.' });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  const httpServer = http.createServer(app);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr:
          process.env.DISABLE_HMR === 'true'
            ? false
            : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`PIZZAS CROC server listening on http://localhost:${PORT}`);
  });
}

startServer();
