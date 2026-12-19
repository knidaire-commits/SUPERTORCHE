const HOUR = 60 * 60 * 1000;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      const id = env.TORCH_ROOM.idFromName('shadowdark-permanent-room');
      return env.TORCH_ROOM.get(id).fetch(request);
    }
    return env.ASSETS.fetch(request);
  }
};

export class TorchRoom {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
  }

  async load() {
    let s = await this.ctx.storage.get('state');
    if (!s) {
      s = { remaining: HOUR, running: false, lit: true, updatedAt: Date.now() };
      await this.ctx.storage.put('state', s);
    }
    return s;
  }

  async snapshot() {
    const s = await this.load();
    const now = Date.now();
    if (s.running) s.remaining = Math.max(0, s.remaining - (now - s.updatedAt));
    if (s.remaining <= 0) {
      s.remaining = 0;
      s.running = false;
      s.lit = false;
    }
    s.updatedAt = now;
    await this.ctx.storage.put('state', s);
    return { remaining: Math.ceil(s.remaining), running: s.running, lit: s.lit, updatedAt: now };
  }

  async json(data, status = 200) {
    return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
  }

  async fetch(request) {
    const url = new URL(request.url);
    const path = url.pathname;
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type, X-GM-Token', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS' } });

    if (path === '/api/status' && request.method === 'GET') {
      return this.json({ configured: Boolean(await this.ctx.storage.get('passwordHash')) });
    }
    if (path === '/api/setup' && request.method === 'POST') {
      const body = await request.json().catch(() => ({}));
      const password = String(body.password || '');
      if (password.length < 6) return this.json({ error: 'Choisis un mot de passe de 6 caractères minimum.' }, 400);
      if (await this.ctx.storage.get('passwordHash')) return this.json({ error: 'L’accès MJ est déjà configuré.' }, 409);
      const hash = await this.hash(password);
      const token = crypto.randomUUID() + crypto.randomUUID();
      await this.ctx.storage.put({ passwordHash: hash, gmToken: token });
      return this.json({ token });
    }
    if (path === '/api/login' && request.method === 'POST') {
      const body = await request.json().catch(() => ({}));
      const saved = await this.ctx.storage.get('passwordHash');
      if (!saved) return this.json({ error: 'Configure d’abord le mot de passe MJ.' }, 400);
      if (await this.hash(String(body.password || '')) !== saved) return this.json({ error: 'Mot de passe incorrect.' }, 403);
      let token = await this.ctx.storage.get('gmToken');
      if (!token) { token = crypto.randomUUID() + crypto.randomUUID(); await this.ctx.storage.put('gmToken', token); }
      return this.json({ token });
    }
    if (path === '/api/state' && request.method === 'GET') return this.json({ state: await this.snapshot() });
    if (path === '/api/control' && request.method === 'POST') {
      const token = request.headers.get('X-GM-Token');
      const savedToken = await this.ctx.storage.get('gmToken');
      if (!token || token !== savedToken) return this.json({ error: 'Commande réservée au MJ. Reconnecte-toi.' }, 403);
      const body = await request.json().catch(() => ({}));
      const s = await this.load();
      const now = Date.now();
      const current = await this.snapshot();
      s.remaining = current.remaining; s.running = current.running; s.lit = current.lit;
      if (body.action === 'start' && s.lit && s.remaining > 0) s.running = true;
      else if (body.action === 'pause') s.running = false;
      else if (body.action === 'relight') { s.remaining = HOUR; s.lit = true; s.running = false; }
      else if (body.action === 'extinguish') { s.remaining = 0; s.lit = false; s.running = false; }
      else if (body.action === 'adjust') { const m = Math.max(0, Math.min(180, Number(body.minutes) || 0)); s.remaining = m * 60000; s.lit = m > 0; s.running = false; }
      s.updatedAt = now;
      await this.ctx.storage.put('state', s);
      return this.json({ state: await this.snapshot() });
    }
    return this.json({ error: 'Route introuvable.' }, 404);
  }

  async hash(value) {
    const bytes = new TextEncoder().encode(value);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
  }
}
