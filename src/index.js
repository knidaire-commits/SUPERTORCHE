export class TorchRoom {
  constructor(ctx, env) { this.ctx = ctx; this.env = env; }
  async read() {
    let s = await this.ctx.storage.get('torch');
    if (!s) s = { remaining: 3600000, running: false, lit: true, updatedAt: Date.now(), passwordHash: null, adminToken: null };
    return s;
  }
  async save(s) { await this.ctx.storage.put('torch', s); }
  snapshot(s) {
    const now = Date.now();
    if (s.running) s.remaining = Math.max(0, s.remaining - (now - s.updatedAt));
    if (s.remaining <= 0) { s.remaining = 0; s.running = false; s.lit = false; }
    s.updatedAt = now;
    return { remaining: Math.ceil(s.remaining), running: s.running, lit: s.lit, updatedAt: now };
  }
  async fetch(request) {
    const url = new URL(request.url);
    const path = url.pathname;
    if (request.method === 'GET' && path === '/api/state') {
      const s = await this.read(); const state = this.snapshot(s); await this.save(s);
      return Response.json({ state });
    }
    if (request.method === 'GET' && path === '/api/admin/status') {
      const s = await this.read(); return Response.json({ configured: !!s.passwordHash });
    }
    if (request.method === 'POST') {
      let b = {}; try { b = await request.json(); } catch { return Response.json({error:'Requête invalide.'},{status:400}); }
      const s = await this.read();
      if (path === '/api/setup') {
        if (s.passwordHash) return Response.json({error:'Le mode MJ est déjà configuré. Connecte-toi.'},{status:409});
        if (typeof b.password !== 'string' || b.password.length < 8) return Response.json({error:'Choisis un mot de passe de 8 caractères minimum.'},{status:400});
        s.passwordHash = await hashPassword(b.password); s.adminToken = crypto.randomUUID(); await this.save(s);
        return Response.json({ token: s.adminToken });
      }
      if (path === '/api/login') {
        if (!s.passwordHash) return Response.json({error:'Configure d’abord le mode MJ.'},{status:400});
        const h = await hashPassword(String(b.password || ''));
        if (h !== s.passwordHash) return Response.json({error:'Mot de passe incorrect.'},{status:403});
        return Response.json({ token: s.adminToken });
      }
      if (path === '/api/admin/check') return Response.json({ valid: !!s.adminToken && b.token === s.adminToken });
      if (path === '/api/control') {
        if (!s.adminToken || b.token !== s.adminToken) return Response.json({error:'Commande réservée au MJ.'},{status:403});
        this.snapshot(s);
        if (b.action === 'start' && s.lit && s.remaining > 0) s.running = true;
        if (b.action === 'pause') s.running = false;
        if (b.action === 'relight') { s.remaining = 3600000; s.lit = true; s.running = false; }
        if (b.action === 'extinguish') { s.running = false; s.lit = false; s.remaining = 0; }
        if (b.action === 'adjust') { const m = Math.max(0, Math.min(180, Number(b.minutes) || 0)); s.remaining = m * 60000; s.lit = m > 0; s.running = false; }
        s.updatedAt = Date.now(); const state = this.snapshot(s); await this.save(s);
        return Response.json({ state });
      }
    }
    return Response.json({error:'Route inconnue.'},{status:404});
  }
}
async function hashPassword(value) {
  const data = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(digest)].map(x => x.toString(16).padStart(2,'0')).join('');
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      const id = env.TORCH_ROOM.idFromName('shadowdark-single-permanent-room');
      return env.TORCH_ROOM.get(id).fetch(request);
    }
    return env.ASSETS.fetch(request);
  }
};
