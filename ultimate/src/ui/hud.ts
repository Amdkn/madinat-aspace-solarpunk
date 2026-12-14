// L2 — Head-up display and panels, plain DOM (no framework: Sobriété). Every number shown carries its source:
// the SIMULÉ / LIVE badge is never hidden (SPEC-001 F-02). Text that comes from GitHub is escaped.

import { RINGS, polar } from '../domain/layout';
import { PAVILIONS, PAVILION_BY_ID, RECIPES, type PavilionId, type WorkKind } from '../domain/ontology';
import { OFFERS, TIERS } from '../domain/bd01Catalogue';
import { currentRide, rideTarget } from '../domain/rides';
import { burnoutRisk, dayOf, hourOf, type CityState, type WorkItem, type WorkStatus } from '../domain/sim';

export const esc = (v: unknown) =>
  String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export type PanelId = 'pavilion' | 'deck' | 'souk' | 'journal' | 'phone' | 'help' | null;

export interface HudCallbacks {
  setSpeed(n: number): void;
  decide(id: string, approve: boolean): void;
  batchGo(): void;
  pickOffer(offerId: string): void;
  loadLive(repo: string): void;
  clearLive(): void;
  connectCubefarm(url: string): void;
  cfMerge(itemId: string): void;
  cfMessageCeo(text: string): void;
  disconnectCubefarm(): void;
  exportJournal(): void;
  reset(): void;
  toggleAutoMerge(): void;
}

const COLUMNS: { id: WorkStatus[]; label: string }[] = [
  { id: ['backlog'], label: 'Backlog' },
  { id: ['in_progress', 'fix'], label: 'En cours' },
  { id: ['review', 'ready'], label: 'QA / Prêt' },
  { id: ['blocked', 'partial'], label: 'Bloqué / Partiel' },
  { id: ['merged'], label: 'Livré' },
];

export class Hud {
  private el = (id: string) => document.getElementById(id)!;
  panel: PanelId = null;
  pavilion: PavilionId = 'rd';
  liveRepo: string | null = null;
  liveError: string | null = null;
  cubefarm: { url: string; state: string; detail: string; demo: boolean; canWrite: boolean } | null = null;
  /** Item id waiting for its confirming second click. */
  armed: string | null = null;
  private radar: CanvasRenderingContext2D;
  private toastTimer = 0;

  constructor(private cb: HudCallbacks) {
    this.radar = (this.el('radar') as HTMLCanvasElement).getContext('2d')!;
    document.querySelectorAll<HTMLButtonElement>('[data-speed]').forEach((b) => (b.onclick = () => cb.setSpeed(Number(b.dataset.speed))));
    document.querySelectorAll<HTMLButtonElement>('[data-open]').forEach((b) => (b.onclick = () => this.open(b.dataset.open as PanelId)));
    this.el('panel').addEventListener('click', (e) => this.onPanelClick(e));
    this.el('panel').addEventListener('submit', (e) => {
      e.preventDefault();
      const input = (e.target as HTMLFormElement).querySelector('input');
      if (!input) return;
      if (input.name === 'cubefarm') cb.connectCubefarm(input.value);
      else if (input.name === 'ceo') {
        cb.cfMessageCeo(input.value);
        input.value = '';
      }
      else cb.loadLive(input.value);
    });
  }

  open(p: PanelId, pavilion?: PavilionId): void {
    if (pavilion) this.pavilion = pavilion;
    this.panel = this.panel === p && !pavilion ? null : p;
    this.el('panel').classList.toggle('open', this.panel !== null);
    this.el('panel').dataset.sig = '';
  }

  toast(msg: string): void {
    const t = this.el('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => t.classList.remove('show'), 3800);
  }

  hint(msg: string | null): void {
    const h = this.el('hint');
    h.textContent = msg ?? '';
    h.style.opacity = msg ? '1' : '0';
  }

  private onPanelClick(e: Event): void {
    const t = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
    if (!t) return;
    const { act, id } = t.dataset;
    if (act === 'close') this.open(null);
    if (act === 'go' && id) this.cb.decide(id, true);
    if (act === 'no' && id) this.cb.decide(id, false);
    if (act === 'batch') this.cb.batchGo();
    if (act === 'offer' && id) this.cb.pickOffer(id);
    if (act === 'pav' && id) this.open('pavilion', id as PavilionId);
    if (act === 'export') this.cb.exportJournal();
    if (act === 'reset') this.cb.reset();
    if (act === 'clear-live') this.cb.clearLive();
    if (act === 'cf-off') this.cb.disconnectCubefarm();
    if (act === 'cf-merge' && id) {
      if (this.armed === id) {
        this.armed = null;
        this.cb.cfMerge(id);
      } else this.armed = id;
    }
    if (act === 'automerge') this.cb.toggleAutoMerge();
    this.el('panel').dataset.sig = '';
  }

  /** The waypoint currently guided on screen (beam, radar, distance), chosen by main. */
  waypoint: { x: number; z: number; label: string } | null = null;

  update(s: CityState, player: { x: number; z: number; heading: number; mode: string }, frame: number): void {
    const h = hourOf(s);
    const hh = String(Math.floor(h)).padStart(2, '0');
    const mm = String(Math.floor((h % 1) * 60)).padStart(2, '0');
    this.el('clock').textContent = `Jour ${dayOf(s)} · ${hh}:${mm}`;
    document.querySelectorAll<HTMLButtonElement>('[data-speed]').forEach((b) => b.classList.toggle('on', Number(b.dataset.speed) === s.speed));
    const byOrigin = new Map<string, number>();
    for (const w of s.work) if (w.source === 'live') byOrigin.set(w.origin ?? 'github', (byOrigin.get(w.origin ?? 'github') ?? 0) + 1);
    this.el('source').innerHTML = `<span class="badge sim">SIMULÉ</span>${[...byOrigin].map(([o, n]) => `<span class="badge live">LIVE · ${n} ${o === 'cubefarm' ? 'Cubefarm' : 'GitHub'}</span>`).join('')}`;

    // Energy widget.
    const e = s.energy;
    const pct = Math.round((e.batteryKwh / e.capacityKwh) * 100);
    this.el('energy').innerHTML = `<b>Énergie</b> <span class="badge sim">SIM</span><div>☀ ${e.solarKw.toFixed(0)} kW · ⚡ ${e.demandKw.toFixed(0)} kW</div><div class="bar"><i style="width:${pct}%;background:${pct < 15 ? '#ef4444' : '#c9a34e'}"></i></div><small>Batterie ${e.batteryKwh.toFixed(0)}/${e.capacityKwh} kWh · toitures ${e.roofsKwp} kWc</small>`;

    // Missions = real decisions and blocked work (never fictional rewards).
    const risk = burnoutRisk(s);
    const ap = s.approvals.slice(0, 4);
    const att = s.attention;
    this.el('missions').innerHTML =
      `<b>Missions du CEO</b><div class="att">Attention ${'●'.repeat(Math.floor(att.points))}${'○'.repeat(att.max - Math.floor(att.points))} <span class="risk ${risk}">${risk === 'calm' ? 'serein' : risk === 'busy' ? 'chargé' : 'surcharge'}</span></div>` +
      (ap.length
        ? ap.map((a) => `<div class="mission ${a.irreversible ? 'irr' : ''}">${a.irreversible ? '⚠ ' : ''}${esc(a.title)}</div>`).join('') +
          (s.approvals.length > 4 ? `<div class="more">+ ${s.approvals.length - 4} autres</div>` : '') +
          `<small>Rendez-vous au Gong d'Or (dôme) ou ouvrez le Pont [Tab].</small>`
        : '<div class="mission ok">Aucune décision en attente. Explorez, construisez.</div>') +
      this.rideHtml(s, player);

    if (frame % 3 === 0) this.drawRadar(s, player);
    if (this.panel) this.renderPanel(s);
  }

  private rideHtml(s: CityState, p: { x: number; z: number; mode: string }): string {
    const r = currentRide(s);
    const lib = s.liberty;
    const ledger = lib ? `<small>Liberty Ride : ${lib.done} à l'heure · ${lib.late} en retard · ${lib.faresSim.toFixed(2)} $ <span class="badge sim">SIM</span></small>` : '';
    if (!r) return ledger ? `<div class="ride">${ledger}</div>` : '';
    const t = rideTarget(r);
    const d = Math.round(Math.hypot(t.at.x - p.x, t.at.z - p.z));
    const left = Math.round(r.deadline - s.minutes);
    const head = r.status === 'offered'
      ? `<b>Course proposée</b> · ${esc(r.passenger)} : ${esc(r.pickupLabel)} → ${esc(r.dropoffLabel)} · ${r.fareSim.toFixed(2)} $ SIM <div><kbd>R</kbd> accepter</div>`
      : `<b>${r.status === 'on_board' ? 'Déposer' : 'Aller chercher'}</b> ${esc(r.passenger)} — ${esc(t.label)} · <b>${d} m</b> · ${left >= 0 ? `${left} min restantes` : `retard ${-left} min`}${p.mode !== 'supercar' ? '<div class="warn">Prenez la supercar (F) près de la Porte Sud.</div>' : ''}`;
    return `<div class="ride">${head}${ledger}</div>`;
  }

  private drawRadar(s: CityState, p: { x: number; z: number; heading: number }): void {
    const c = this.radar;
    const W = c.canvas.width;
    const k = (W / 2 - 6) / (RINGS.city.r + 10);
    c.clearRect(0, 0, W, W);
    c.save();
    c.translate(W / 2, W / 2);
    c.fillStyle = 'rgba(15,22,30,0.82)';
    c.beginPath();
    c.arc(0, 0, W / 2 - 2, 0, Math.PI * 2);
    c.fill();
    const circle = (r: number, stroke: string, width = 1) => {
      c.strokeStyle = stroke;
      c.lineWidth = width;
      c.beginPath();
      c.arc(0, 0, r * k, 0, Math.PI * 2);
      c.stroke();
    };
    c.fillStyle = '#277d88';
    c.beginPath();
    c.arc(0, 0, RINGS.lagoon.outer * k, 0, Math.PI * 2);
    c.arc(0, 0, RINGS.lagoon.inner * k, 0, Math.PI * 2, true);
    c.fill();
    circle(RINGS.dome.r, '#c9a34e', 2);
    circle(RINGS.boulevard.median, '#6f747a', 4);
    circle(RINGS.tram.r, '#c9a34e', 1);
    circle(RINGS.crown.outer, '#e8dfc8', 1);
    for (const pv of PAVILIONS) {
      const q = polar(pv.angleDeg, RINGS.pavilions.center);
      const busy = s.work.some((w) => w.pavilion === pv.id && w.status === 'blocked');
      c.fillStyle = pv.color;
      c.beginPath();
      c.arc(q.x * k, q.z * k, busy ? 6 : 4, 0, Math.PI * 2);
      c.fill();
      if (busy) {
        c.strokeStyle = '#ef4444';
        c.lineWidth = 2;
        c.stroke();
      }
    }
    for (const e of s.enclaves) {
      const q = polar(e.angleDeg, e.r);
      c.fillStyle = e.status === 'operational' ? '#e8dfc8' : '#7fe3d6';
      c.fillRect(q.x * k - 3, q.z * k - 3, 6, 6);
    }
    if (this.waypoint) {
      c.strokeStyle = '#7fe3d6';
      c.lineWidth = 2;
      c.beginPath();
      c.arc(this.waypoint.x * k, this.waypoint.z * k, 5, 0, Math.PI * 2);
      c.stroke();
      c.beginPath();
      c.moveTo(p.x * k, p.z * k);
      c.lineTo(this.waypoint.x * k, this.waypoint.z * k);
      c.setLineDash([3, 4]);
      c.stroke();
      c.setLineDash([]);
    }
    if (s.approvals.length) {
      c.fillStyle = '#ffd36a';
      c.beginPath();
      c.arc(14 * k, 6 * k, 4, 0, Math.PI * 2);
      c.fill();
    }
    c.fillStyle = '#ffffff';
    c.translate(p.x * k, p.z * k);
    c.rotate(-p.heading + Math.PI);
    c.beginPath();
    c.moveTo(0, -7);
    c.lineTo(5, 5);
    c.lineTo(-5, 5);
    c.closePath();
    c.fill();
    c.restore();
  }

  private renderPanel(s: CityState): void {
    // Re-render only when something visible changed (cheap signature), so buttons stay clickable.
    const sig = `${this.panel}|${this.pavilion}|${s.work.length}|${s.work.filter((w) => w.status === 'merged').length}|${s.approvals.length}|${s.journal.length}|${s.enclaves.map((e) => e.status).join()}|${Math.floor(s.attention.points)}|${this.liveRepo}|${this.liveError}|${this.armed}|${this.cubefarm?.canWrite}|${this.cubefarm?.state}|${(s.liveAgents ?? []).map((a) => a.status[0]).join('')}|${s.autoMerge}|${Math.floor(s.minutes / 10)}`;
    const panel = this.el('panel');
    if (panel.dataset.sig === sig) return;
    // Never rebuild under the pointer (a button would vanish mid-click); a click clears the signature to force it.
    if (panel.dataset.sig && panel.matches(':hover')) return;
    panel.dataset.sig = sig;
    const close = '<button class="x" data-act="close">×</button>';
    let html = '';
    if (this.panel === 'pavilion') html = this.pavilionHtml(s);
    if (this.panel === 'deck') html = this.deckHtml(s);
    if (this.panel === 'souk') html = this.soukHtml();
    if (this.panel === 'journal') html = this.journalHtml(s);
    if (this.panel === 'phone') html = this.phoneHtml(s);
    if (this.panel === 'help') html = HELP;
    panel.innerHTML = close + html;
  }

  private card(w: WorkItem): string {
    const title = w.url ? `<a href="${esc(w.url)}" target="_blank" rel="noopener noreferrer">${esc(w.title)}</a>` : esc(w.title);
    const prog = w.source === 'sim' && w.status !== 'merged' ? `<i class="prog" style="width:${Math.round(w.progress * 100)}%"></i>` : '';
    const merge = w.origin === 'cubefarm' && w.status === 'ready' && this.cubefarm?.canWrite
      ? `<button class="gongbtn ${this.armed === w.id ? 'armed' : ''}" data-act="cf-merge" data-id="${esc(w.id)}">${this.armed === w.id ? 'Confirmer : merger pour de vrai' : 'Merger au Gong'}</button>`
      : '';
    return `<div class="card ${w.source}"><span class="badge ${w.source}">${w.source === 'live' ? 'LIVE' : 'SIM'}</span> ${title}${w.reviewFails ? ` <em>QA ✗${w.reviewFails}</em>` : ''}${merge}${prog}</div>`;
  }

  private kanban(items: WorkItem[]): string {
    return `<div class="kanban">${COLUMNS.map((col) => {
      const list = items.filter((w) => col.id.includes(w.status));
      // Actionable items (ready to merge, blocked) always show first; then the most recent ones.
      const urgent = list.filter((w) => w.status === 'ready' || w.status === 'blocked');
      const rest = list.filter((w) => w.status !== 'ready' && w.status !== 'blocked').slice(-Math.max(0, 8 - urgent.length));
      return `<div class="col"><h4>${col.label} <small>${list.length}</small></h4>${[...urgent, ...rest].map((w) => this.card(w)).join('')}</div>`;
    }).join('')}</div>`;
  }

  private pavilionHtml(s: CityState): string {
    const p = PAVILION_BY_ID[this.pavilion];
    const staff = s.agents.filter((a) => a.pavilion === p.id);
    const r = RECIPES[p.produces];
    const inv = s.inventory[p.id];
    const needs = r.needs.length ? r.needs.map((k: WorkKind) => `${RECIPES[k].label} ×${inv[k] ?? 0}`).join(', ') : 'aucun intrant (source)';
    return `<h2 style="border-color:${p.color}">${esc(p.name)} <small>${esc(p.code)}</small></h2>
      <p>Produit : <b>${r.label}</b> · Intrants en stock : ${needs} · Livrés : ${s.shipped[p.produces] ?? 0} <span class="badge sim">SIM</span></p>
      <div class="agents">${staff.map((a) => `<div class="agent"><b>${esc(a.name)}</b> <small>${a.role}</small><span class="act ${a.activity}">${a.activity}</span><div class="needs"><i style="width:${a.needs.energy * 100}%" title="énergie"></i><i style="width:${a.needs.focus * 100}%" title="focus"></i><i style="width:${a.needs.social * 100}%" title="social"></i></div></div>`).join('')}</div>
      ${this.liveRoster(s, p.id)}
      ${this.kanban(s.work.filter((w) => w.pavilion === p.id))}`;
  }

  private liveRoster(s: CityState, id: PavilionId): string {
    const live = (s.liveAgents ?? []).filter((a) => a.pavilion === id);
    if (!live.length) return '';
    return `<h3>Agents réels <span class="badge live">LIVE</span></h3><div class="agents">${live.map((a) => `<div class="agent live"><b>${esc(a.name)}</b> <small>${esc(a.origin)}</small><span class="act ${a.waiting ? 'waiting' : a.status === 'working' ? 'working' : 'resting'}">${esc(a.status)}</span><small>${esc(a.task)}</small></div>`).join('')}</div>`;
  }

  private approvalsHtml(s: CityState): string {
    if (!s.approvals.length) return '<p class="ok">Aucune décision en attente.</p>';
    return `<button class="go big" data-act="batch">GO groupé (${s.approvals.length}) — 2 pts d'attention</button>
      <div class="approvals">${s.approvals.map((a) => `<div class="ap ${a.irreversible ? 'irr' : ''}"><span>${a.irreversible ? '⚠ irréversible · ' : ''}${esc(a.title)}</span><button data-act="go" data-id="${a.id}">GO</button><button data-act="no" data-id="${a.id}">Non</button></div>`).join('')}</div>`;
  }

  private deckHtml(s: CityState): string {
    const rows = PAVILIONS.map((p) => {
      const items = s.work.filter((w) => w.pavilion === p.id);
      const n = (st: WorkStatus[]) => items.filter((w) => st.includes(w.status)).length;
      const working = s.agents.filter((a) => a.pavilion === p.id && (a.activity === 'working' || a.activity === 'reviewing')).length;
      return `<tr data-act="pav" data-id="${p.id}"><td><i class="dot" style="background:${p.color}"></i>${esc(p.short)}</td><td>${working}/6</td><td>${n(['backlog'])}</td><td>${n(['in_progress', 'fix'])}</td><td>${n(['review', 'ready'])}</td><td>${n(['blocked', 'partial'])}</td><td>${s.shipped[p.produces] ?? 0}</td></tr>`;
    }).join('');
    return `<h2>Pont de commandement — Bayt al-Hikma</h2>
      <p>Merge par défaut : <button data-act="automerge">${s.autoMerge ? 'ON' : 'OFF'}</button> · Le fondateur ne valide que l'irréversible.</p>
      ${this.approvalsHtml(s)}
      <table class="deck"><tr><th>Pavillon</th><th>Actifs</th><th>Backlog</th><th>En cours</th><th>QA</th><th>Bloqué</th><th>Livrés</th></tr>${rows}</table>
      <p><small>Chaîne de valeur : Sales → Legal → Forge → Ops → Clients → Finance ; Growth et Talent alimentent en continu. Les drones dorés transportent chaque livrable.</small></p>`;
  }

  private soukHtml(): string {
    return `<h2>Grand Souk — Catalogue BD01</h2><p>6 offres × 4 paliers × 8 capacités × 8 domaines. Choisir une offre ouvre le Mode Architecte : cliquez une parcelle (couronne ou périphérie) pour déposer l'enclave. Sa construction attend votre GO.</p>
      <div class="offers">${OFFERS.map((o) => `<div class="offer" style="border-color:${o.color}"><h3>${esc(o.id)} · ${esc(o.name)}</h3><p>${esc(o.promise)}</p><ul>${TIERS.map((t) => `<li><b>${esc(t.name)}</b> ${esc(t.monthly)} — ${esc(o.tiers[t.id])}</li>`).join('')}</ul><button data-act="offer" data-id="${esc(o.id)}">Commander une enclave</button></div>`).join('')}</div>`;
  }

  private journalHtml(s: CityState): string {
    return `<h2>Journal R10 — reçus</h2><p><button data-act="export">Exporter (JSON)</button> Chaque ligne est un événement de l'état, horodaté et sourcé.</p>
      <div class="journal">${s.journal.slice(-120).reverse().map((j) => `<div><span class="badge ${j.source}">${j.source === 'live' ? 'LIVE' : 'SIM'}</span> <small>J${Math.floor(j.at / 1440) + 1} ${String(Math.floor((j.at % 1440) / 60)).padStart(2, '0')}:${String(Math.floor(j.at % 60)).padStart(2, '0')}</small> ${esc(j.text)}</div>`).join('')}</div>`;
  }

  private phoneHtml(s: CityState): string {
    return `<h2>Téléphone A0</h2>
      <h3>Source LIVE (lecture seule)</h3>
      <form><input name="repo" placeholder="owner/repo (public)" value="${esc(this.liveRepo ?? '')}" /><button>Brancher</button></form>
      ${this.liveRepo ? `<p>Branché sur <b>${esc(this.liveRepo)}</b> · ${s.work.filter((w) => w.source === 'live').length} éléments · <button data-act="clear-live">Débrancher</button></p>` : '<p>Les issues et PR réelles apparaissent sur les Kanban des pavillons, marquées LIVE. Rien n\'est jamais écrit sur GitHub.</p>'}
      ${this.liveError ? `<p class="err">${esc(this.liveError)}</p>` : ''}
      <h3>Orchestrateur Cubefarm (LIVE, lecture seule)</h3>
      <form><input name="cubefarm" placeholder="proxy  ou  ws://127.0.0.1:4471/ws" value="${esc(this.cubefarm?.url ?? '')}" /><button>Connecter</button></form>
      ${this.cubefarm?.canWrite ? `<form><input name="ceo" placeholder="Message au CEO de Cubefarm" /><button>Envoyer</button></form>` : ''}
      ${this.cubefarm ? `<p>État : <b>${esc(this.cubefarm.state)}</b>${this.cubefarm.canWrite ? ' · écritures actives (relais local)' : ' · lecture seule (connectez-vous par <code>proxy</code> pour écrire)'}${this.cubefarm.demo ? ' (démo Cubefarm)' : ''} · ${(s.liveAgents ?? []).filter((a) => a.origin === 'cubefarm').length} agents réels · <button data-act="cf-off">Déconnecter</button></p>${this.cubefarm.state === 'error' ? `<p class="err">${esc(this.cubefarm.detail)}</p>` : ''}` : '<p>Lancez <code>npx cubefarm --demo --floors 8</code> (ou votre vrai bureau) : l\'étage 1 devient la Forge, les étages suivants suivent la chaîne de valeur.</p>'}
      <h3>Partie</h3><p>Sauvegarde automatique locale toutes les 10 s. <button data-act="reset">Nouvelle cité</button></p>`;
  }
}

const HELP = `<h2>Commandes</h2><table class="help">
<tr><td>ZQSD / WASD / flèches</td><td>Marcher, piloter</td></tr>
<tr><td>Souris (clic pour capturer)</td><td>Caméra · molette = zoom</td></tr>
<tr><td>Maj</td><td>Courir / turbo</td></tr><tr><td>Espace</td><td>Sauter · monter (eVTOL)</td></tr>
<tr><td>C</td><td>Descendre (eVTOL)</td></tr><tr><td>F</td><td>Monter/descendre d'un véhicule, du tram · sauter en parachute (eVTOL > 30 m)</td></tr>
<tr><td>E</td><td>Interagir : pupitre de pavillon, Gong d'Or, Souk</td></tr><tr><td>Tab</td><td>Pont de commandement</td></tr>
<tr><td>R</td><td>Accepter une course Liberty Ride (puis supercar : arrêtez-vous près du passager, puis de sa destination)</td></tr><tr><td>B</td><td>Mode Architecte</td></tr><tr><td>J</td><td>Journal R10</td></tr><tr><td>P</td><td>Téléphone (source LIVE)</td></tr>
<tr><td>1 / 2 / 3 / 4</td><td>Vitesse ×1 / ×10 / ×60 / pause</td></tr><tr><td>H</td><td>Cette aide</td></tr><tr><td>Échap</td><td>Fermer</td></tr></table>`;
