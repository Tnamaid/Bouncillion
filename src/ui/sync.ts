import type { Journal } from '../core/journal';

/** Envoie le journal dans la base privée de la page. Sans elle, il reste sur l'appareil. */
export class Sync {
  state: 'attente' | 'ok' | 'absent' = 'attente'; private db: any = null; private busy = false;
  constructor(private j: () => Journal, private saved: () => void) {
    const use = (window as any).claude?.use;
    if (typeof use !== 'function') { this.state = 'absent'; return; }
    Promise.resolve(use('db')).then((db: any) => { this.db = db; if (!db) this.state = 'absent'; else void this.flush(); }, () => { this.state = 'absent'; });
  }
  async flush(): Promise<void> {
    if (!this.db || this.busy) return;
    this.busy = true;
    try {
      const j = this.j();
      for (const c of j.pending()) {
        const size = c.ev.length;
        await this.db.doc(`journal/${c.game}_${c.n}`).set({ v: 1, game: c.game, n: c.n, at: Date.now(), ev: JSON.stringify(c.ev) });
        j.sent(c, size); this.state = 'ok';
      }
      this.saved();
    } catch { this.state = 'absent'; /* réessayé au prochain passage */ }
    this.busy = false;
  }
}
