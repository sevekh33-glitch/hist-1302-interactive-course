/* ============================================================
   HD-2D JRPG ENGINE — Multi-Scene Movement, Click-to-Walk & UI
   ============================================================ */

const SFX = {
  enabled: true,
  ctx: null,
  beep(freq, dur = 0.08, type = 'triangle', vol = 0.07) {
    if (!this.enabled) return;
    try {
      this.ctx = this.ctx || new (window.AudioContext || window.webkitAudioContext)();
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(vol, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + dur);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start();
      osc.stop(this.ctx.currentTime + dur);
    } catch (e) {}
  },
  pickup() { this.beep(587, 0.08); setTimeout(() => this.beep(880, 0.14), 70); },
  talk() { this.beep(440, 0.045, 'square', 0.035); },
  travel() { this.beep(330, 0.06); setTimeout(() => this.beep(494, 0.09), 55); },
  fanfare() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.beep(f, 0.16, 'triangle', 0.08), i * 90)); }
};

const GRID_STORE_KEY = 'chronicle1302_grids_v1';
// Tile editor is a development tool only, enabled by opening /rpg/?dev=1
const DEV_MODE = new URLSearchParams(location.search).get('dev') === '1';

function escHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[ch]));
}

const Game = {
  canvas: null,
  ctx: null,
  keys: new Set(),
  started: false,
  modalOpen: false,
  dialogue: null,
  nearby: null,
  grids: {},
  editorBrush: '.',
  isPainting: false,
  portalCooldownUntil: 0,
  transitioning: false,
  _afterVideo: null,
  modalIds: ['trainOverlay', 'sharecropOverlay', 'notebookOverlay', 'videoOverlay', 'endingOverlay'],

  state: {
    scene: 'school',
    editorMode: false,
    player: { x: 400, y: 432, dir: 'up', moving: false },
    xp: 0,
    level: 5,
    target: null,
    pendingInteract: false,
    docs: new Set(),
    witnesses: new Set(),
    seenDispatches: new Set(),
    seenVideos: new Set(),
    insightEarned: new Set(),
    sharecropDone: false,
    insights: 0,
    published: false,
    canFinish() {
      return this.docs.size >= 2 && this.witnesses.has('school-visit') && this.witnesses.has('courthouse-briefing');
    }
  },

  init() {
    this.canvas = document.getElementById('gameCanvas');
    this.ctx = this.canvas.getContext('2d');
    this.loadGrids();
    World.preload();
    this.wireControls();
    this.switchScene('school', true, null, true);
    this.updateHUD();
    this.syncModalState();
    this.fitFrame();
    window.addEventListener('resize', () => this.fitFrame());
    window.addEventListener('orientationchange', () => setTimeout(() => this.fitFrame(), 60));
    requestAnimationFrame(t => this.loop(t));
  },

  fitFrame() {
    const frame = document.querySelector('.game-frame');
    const stage = document.querySelector('.stage-wrap');
    if (!frame || !stage) return;
    frame.style.width = '';
    const cs = window.getComputedStyle(stage);
    const maxW = Math.max(200, stage.clientWidth - parseFloat(cs.paddingLeft || 0) - parseFloat(cs.paddingRight || 0));
    const rect = frame.getBoundingClientRect();
    const compact = window.innerHeight <= 520 || window.innerWidth <= 700;
    const bottomMargin = compact ? 8 : 14;
    const availH = Math.max(150, window.innerHeight - rect.top - bottomMargin);
    const w = Math.max(200, Math.min(maxW, Math.floor(availH * 4 / 3)));
    frame.style.width = w + 'px';
  },

  loadGrids() {
    let saved = {};
    if (DEV_MODE) {
      try { saved = JSON.parse(localStorage.getItem(GRID_STORE_KEY) || '{}'); } catch (e) {}
    }
    Object.values(CHAPTER1.scenes).forEach(s => {
      const ok = Array.isArray(saved[s.id]) && saved[s.id].length === GRID_ROWS;
      const src = (DEV_MODE && ok) ? saved[s.id] : s.grid;
      this.grids[s.id] = src.map(row => row.split(''));
    });
  },

  saveGrids() {
    if (!DEV_MODE) return;
    const out = {};
    Object.keys(this.grids).forEach(id => { out[id] = this.grids[id].map(r => r.join('')); });
    try { localStorage.setItem(GRID_STORE_KEY, JSON.stringify(out)); } catch (e) {}
  },

  getGrid(sceneId) {
    return this.grids[sceneId];
  },

  getTile(sceneId, tx, ty) {
    if (tx < 0 || ty < 0 || tx >= GRID_COLS || ty >= GRID_ROWS) return '#';
    return this.grids[sceneId][ty][tx];
  },

  isBlocked(x, y) {
    // Check player's compact feet hitbox against 32x32 grid
    const pts = [[x - 8, y - 4], [x + 8, y - 4], [x - 8, y + 4], [x + 8, y + 4]];
    return pts.some(([px, py]) => this.getTile(this.state.scene, Math.floor(px / GRID_TILE), Math.floor(py / GRID_TILE)) === '#');
  },

  visibleModals() {
    return this.modalIds.filter(id => {
      const el = document.getElementById(id);
      return el && !el.classList.contains('hidden');
    });
  },

  topModal() {
    const v = this.visibleModals();
    return v.length ? v[v.length - 1] : null;
  },

  syncModalState() {
    const open = this.visibleModals();
    this.modalOpen = open.length > 0;
    document.body.classList.toggle('modal-open', this.modalOpen || !this.started);
    document.body.classList.toggle('dialogue-open', !!this.dialogue);
    if (this.modalOpen || this.dialogue || this.state.editorMode || this.transitioning) {
      this.keys.clear();
    }
    const lockHud = this.modalOpen || !!this.dialogue || !this.started || this.transitioning || this.state.editorMode;
    const nbBtn = document.getElementById('btnNotebook');
    const scBtn = document.getElementById('btnSharecrop');
    if (nbBtn) nbBtn.disabled = lockHud;
    if (scBtn) scBtn.disabled = lockHud;
    const pill = document.getElementById('promptPill');
    if (pill && lockHud) pill.classList.add('hidden');
  },

  canOpenModal(id) {
    if (!this.started || this.dialogue || this.transitioning || this.state.editorMode) return false;
    const open = this.visibleModals();
    if (open.length === 0) return true;
    return open.length === 1 && open[0] === id;
  },

  handleEscape() {
    const top = this.topModal();
    if (top === 'videoOverlay') { this.closeIntroVideo(); return true; }
    if (top === 'sharecropOverlay') { SharecropGame.close(); return true; }
    if (top === 'notebookOverlay') { this.toggleNotebook(false); return true; }
    if (top === 'trainOverlay') { document.getElementById('btnTrainContinue').click(); return true; }
    if (top === 'endingOverlay') { document.getElementById('btnKeepExploring').click(); return true; }
    if (this.dialogue) { this.closeDialogue(); return true; }
    if (this.state.editorMode && DEV_MODE) { this.toggleEditor(false); return true; }
    return false;
  },

  toggleEditor(force) {
    if (!DEV_MODE || !this.started) return false;
    if (this.modalOpen || this.dialogue || this.transitioning) return false;
    const on = force !== undefined ? !!force : !this.state.editorMode;
    if (on === this.state.editorMode) return on;
    this.state.editorMode = on;
    this.state.target = null;
    this.state.pendingInteract = false;
    this.keys.clear();
    document.getElementById('editorBar').classList.toggle('hidden', !on);
    document.getElementById('btnEditor').textContent = on ? 'Exit Grid' : 'Edit Grid (Dev)';
    this.syncModalState();
    return on;
  },

  paintAtEvent(e) {
    if (!DEV_MODE || !this.state.editorMode) return;
    const rect = this.canvas.getBoundingClientRect();
    const cx = (e.clientX - rect.left) * (this.canvas.width / rect.width);
    const cy = (e.clientY - rect.top) * (this.canvas.height / rect.height);
    const tx = Math.floor(cx / GRID_TILE);
    const ty = Math.floor(cy / GRID_TILE);
    if (tx >= 0 && ty >= 0 && tx < GRID_COLS && ty < GRID_ROWS) {
      this.grids[this.state.scene][ty][tx] = this.editorBrush;
      this.saveGrids();
    }
  },

  reset() {
    const vid = document.getElementById('introVideo');
    if (vid) {
      try { vid.pause(); vid.removeAttribute('src'); vid.load(); } catch (e) {}
    }
    this._afterVideo = null;
    this.dialogue = null;
    this.modalIds.forEach(id => {
      const el = document.getElementById(id);
      if (el) el.classList.add('hidden');
    });
    document.getElementById('titleOverlay').classList.add('hidden');
    document.getElementById('dialogueBox').classList.add('hidden');
    document.getElementById('editorBar').classList.add('hidden');
    document.getElementById('sceneFade').classList.remove('on');

    this.state.editorMode = false;
    this.state.target = null;
    this.state.pendingInteract = false;
    this.nearby = null;
    this.keys.clear();
    this.isPainting = false;
    this.transitioning = false;
    this.portalCooldownUntil = performance.now() + 800;

    this.state.docs.clear();
    this.state.witnesses.clear();
    this.state.seenDispatches.clear();
    this.state.seenVideos.clear();
    this.state.insightEarned.clear();
    this.state.sharecropDone = false;
    this.state.xp = 0;
    this.state.level = 5;
    this.state.insights = 0;
    this.state.published = false;
    this.state.scene = 'school';

    // Always restore clean default grids from data.js (never trust saved grids on replay)
    Object.values(CHAPTER1.scenes).forEach(s => {
      this.grids[s.id] = s.grid.map(row => row.split(''));
    });

    this.started = true;
    this.switchScene('school', true, null, true);
    this.updateStatusCard(HEROES.elijah);
    this.updateHUD();
    this.syncModalState();
    this.showDispatch('intro1865');
    this.fitFrame();
  },

  addXP(amount) {
    this.state.xp += amount;
    while (this.state.xp >= 300) {
      this.state.xp -= 300;
      this.state.level++;
    }
    this.updateStatusCard(HEROES.elijah);
  },

  showDispatch(dispatchId) {
    const d = CHAPTER1.dispatches[dispatchId];
    if (!d || this.state.seenDispatches.has(dispatchId)) return false;
    if (!this.canOpenModal('trainOverlay')) return false;
    this.state.seenDispatches.add(dispatchId);
    document.getElementById('trainYear').textContent = d.year;
    document.getElementById('trainKicker').textContent = d.kicker;
    document.getElementById('trainHeadline').textContent = d.headline;
    document.getElementById('trainBody').textContent = d.body;
    document.getElementById('trainNote').textContent = d.note;
    document.getElementById('btnTrainContinue').textContent = d.btn;
    document.getElementById('trainOverlay').classList.remove('hidden');
    this.syncModalState();
    SFX.travel();
    return true;
  },

  findSafeSpawn(sceneId, preferred, entryFrom) {
    const grid = this.grids[sceneId];
    const walkableCenters = [];
    const nearPortalCenters = [];
    const portalChar = entryFrom === 'prev' ? '<' : entryFrom === 'next' ? '>' : null;

    for (let r = 0; r < GRID_ROWS; r++) {
      for (let c = 0; c < GRID_COLS; c++) {
        if (grid[r][c] !== '.') continue;
        const cx = c * GRID_TILE + GRID_TILE / 2;
        const cy = r * GRID_TILE + GRID_TILE / 2;
        walkableCenters.push({ x: cx, y: cy, r, c });
        if (portalChar) {
          const touchesPortal = [[-1,0],[1,0],[0,-1],[0,1]].some(([dr, dc]) =>
            this.getTile(sceneId, c + dc, r + dr) === portalChar
          );
          if (touchesPortal) nearPortalCenters.push({ x: cx, y: cy });
        }
      }
    }

    // 1. If entering via portal, prefer a walkable tile right beside the matching return portal
    if (nearPortalCenters.length) {
      nearPortalCenters.sort((a, b) =>
        Math.hypot(a.x - preferred.x, a.y - preferred.y) - Math.hypot(b.x - preferred.x, b.y - preferred.y)
      );
      return nearPortalCenters[0];
    }

    // 2. Otherwise use preferred point if completely clear of walls
    const prevScene = this.state.scene;
    this.state.scene = sceneId;
    const clear = !this.isBlocked(preferred.x, preferred.y) &&
      this.getTile(sceneId, Math.floor(preferred.x / GRID_TILE), Math.floor(preferred.y / GRID_TILE)) === '.';
    this.state.scene = prevScene;
    if (clear) return { x: preferred.x, y: preferred.y };

    // 3. Fallback: nearest walkable tile center so the player can NEVER spawn stuck
    if (walkableCenters.length) {
      walkableCenters.sort((a, b) =>
        Math.hypot(a.x - preferred.x, a.y - preferred.y) - Math.hypot(b.x - preferred.x, b.y - preferred.y)
      );
      return { x: walkableCenters[0].x, y: walkableCenters[0].y };
    }
    return { x: preferred.x, y: preferred.y };
  },

  switchScene(sceneId, silent = false, entryFrom = null, force = false) {
    const s = CHAPTER1.scenes[sceneId];
    if (!s) return false;
    if (!force && (!this.started || this.modalOpen || this.dialogue || this.transitioning || this.state.editorMode)) {
      return false;
    }
    const rawSpawn = (entryFrom === 'prev' && s.spawnFromPrev) ? s.spawnFromPrev
      : (entryFrom === 'next' && s.spawnFromNext) ? s.spawnFromNext
      : s.spawn;
    const spawn = this.findSafeSpawn(sceneId, rawSpawn, entryFrom);
    this.state.scene = sceneId;
    this.state.player = { x: spawn.x, y: spawn.y, dir: 'down', moving: false };
    this.state.target = null;
    this.state.pendingInteract = false;
    this.nearby = null;
    this.portalCooldownUntil = performance.now() + 800;
    if (this.dialogue) {
      this.closeDialogue();
    }
    document.querySelectorAll('.scene-tab').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.scene === sceneId);
    });
    const hero = HEROES[s.heroId];
    if (hero) this.updateStatusCard(hero);
    this.syncModalState();
    if (!silent) SFX.travel();
    if (!silent && s.dispatchId && !this.state.seenDispatches.has(s.dispatchId)) {
      this.showDispatch(s.dispatchId);
    }
    return true;
  },

  travelThroughPortal(direction) {
    if (this.transitioning || this.modalOpen || this.dialogue || this.state.editorMode || !this.started) return;
    const cur = CHAPTER1.scenes[this.state.scene];
    const targetId = direction === 'next' ? cur.nextScene : cur.prevScene;
    if (!targetId) return;
    this.transitioning = true;
    this.keys.clear();
    const fade = document.getElementById('sceneFade');
    fade.classList.add('on');
    SFX.travel();
    setTimeout(() => {
      fade.classList.remove('on');
      if (!this.modalOpen && !this.dialogue) {
        this.switchScene(targetId, true, direction === 'next' ? 'prev' : 'next', true);
      }
      this.transitioning = false;
      this.syncModalState();
      const nextScene = CHAPTER1.scenes[this.state.scene];
      if (nextScene && nextScene.dispatchId && !this.state.seenDispatches.has(nextScene.dispatchId)) {
        this.showDispatch(nextScene.dispatchId);
      }
    }, 240);
  },

  updateStatusCard(npc) {
    const isElijah = npc.id === 'elijah';
    document.getElementById('stAvatarImg').src = npc.portrait;
    document.getElementById('stName').textContent = npc.shortName;
    document.getElementById('stLevel').textContent = `LV. ${isElijah ? this.state.level : npc.level}`;
    document.getElementById('stHpVal').textContent = `${npc.hp[0]}/${npc.hp[1]}`;
    document.getElementById('stHpFill').style.width = Math.round(npc.hp[0] / npc.hp[1] * 100) + '%';
    const mpVal = isElijah ? this.state.xp : npc.mp[0];
    const mpMax = isElijah ? 300 : npc.mp[1];
    document.getElementById('stMpVal').textContent = `${mpVal}/${mpMax}`;
    document.getElementById('stMpFill').style.width = Math.round(mpVal / mpMax * 100) + '%';
    document.getElementById('stClass').textContent = `CLASS: ${npc.role.toUpperCase()}`;
  },

  wireControls() {
    document.getElementById('btnEditor').classList.toggle('hidden', !DEV_MODE);

    document.getElementById('btnStart').addEventListener('click', () => {
      if (this.started) return;
      this.started = true;
      document.getElementById('titleOverlay').classList.add('hidden');
      this.syncModalState();
      this.showDispatch('intro1865');
    });

    document.getElementById('btnTrainContinue').addEventListener('click', () => {
      document.getElementById('trainOverlay').classList.add('hidden');
      this.syncModalState();
      SFX.pickup();
    });

    document.getElementById('btnVideoContinue').addEventListener('click', () => this.closeIntroVideo());
    document.getElementById('introVideo').addEventListener('ended', () => this.closeIntroVideo());

    document.getElementById('btnSharecrop').addEventListener('click', () => {
      SharecropGame.open();
    });
    document.getElementById('btnCloseSharecrop').addEventListener('click', () => SharecropGame.close());

    document.querySelectorAll('.scene-tab').forEach(btn => {
      btn.addEventListener('click', () => {
        this.switchScene(btn.dataset.scene);
      });
    });

    document.getElementById('btnNotebook').addEventListener('click', () => this.toggleNotebook());
    document.getElementById('btnCloseNotebook').addEventListener('click', () => this.toggleNotebook(false));
    document.getElementById('btnEditor').addEventListener('click', () => this.toggleEditor());
    document.getElementById('btnCloseEditor').addEventListener('click', () => this.toggleEditor(false));
    document.querySelectorAll('.brush-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        this.editorBrush = btn.dataset.brush;
        document.querySelectorAll('.brush-btn').forEach(b => b.classList.toggle('active', b === btn));
      });
    });
    document.getElementById('btnResetGrid').addEventListener('click', () => {
      if (!DEV_MODE) return;
      const id = this.state.scene;
      this.grids[id] = CHAPTER1.scenes[id].grid.map(r => r.split(''));
      this.saveGrids();
    });
    document.getElementById('btnCopyGrid').addEventListener('click', e => {
      if (!DEV_MODE) return;
      const id = this.state.scene;
      const lines = this.grids[id].map(r => `        "${r.join('')}"`).join(',\n');
      const txt = `grid: [\n${lines}\n      ]`;
      if (navigator.clipboard) navigator.clipboard.writeText(txt).catch(() => {});
      const target = e.currentTarget || e.target;
      target.textContent = '✓ Copied!';
      setTimeout(() => { target.textContent = 'Copy Grid JSON'; }, 1600);
    });

    // Grid Editor paint drag (dev mode only)
    this.canvas.addEventListener('mousedown', e => {
      if (!DEV_MODE || !this.state.editorMode) return;
      this.isPainting = true;
      this.paintAtEvent(e);
    });
    this.canvas.addEventListener('mousemove', e => {
      if (DEV_MODE && this.state.editorMode && this.isPainting) this.paintAtEvent(e);
    });
    window.addEventListener('mouseup', () => { this.isPainting = false; });

    document.getElementById('btnAudio').addEventListener('click', () => {
      SFX.enabled = !SFX.enabled;
      const b = document.getElementById('btnAudio');
      b.textContent = SFX.enabled ? 'Sound: On' : 'Sound: Off';
      b.setAttribute('aria-pressed', String(SFX.enabled));
    });

    document.getElementById('dlgNext').addEventListener('click', () => this.advanceDialogue());
    document.getElementById('dialogueBox').addEventListener('click', e => {
      if (e.target.closest('button, a')) return;
      if (this.dialogue && !this.dialogue.waitingChoice) this.advanceDialogue();
    });
    document.getElementById('btnReplay').addEventListener('click', () => this.reset());
    document.getElementById('btnKeepExploring').addEventListener('click', () => {
      document.getElementById('endingOverlay').classList.add('hidden');
      this.syncModalState();
    });

    // Click-to-walk & click-to-interact on the canvas
    this.canvas.addEventListener('click', e => {
      if (!this.started || this.modalOpen || this.state.editorMode || this.transitioning) return;
      if (this.dialogue) {
        if (!this.dialogue.waitingChoice) this.advanceDialogue();
        return;
      }
      const rect = this.canvas.getBoundingClientRect();
      const cx = (e.clientX - rect.left) * (this.canvas.width / rect.width);
      const cy = (e.clientY - rect.top) * (this.canvas.height / rect.height);

      const hitNpc = CHAPTER1.npcs.find(n => n.scene === this.state.scene && Math.hypot(cx - n.x, cy - (n.y - 24)) < 38);
      const hitDoc = CHAPTER1.docs.find(d => d.scene === this.state.scene && !this.state.docs.has(d.id) && Math.hypot(cx - d.x, cy - d.y) < 32);

      if (hitNpc) {
        this.state.target = { x: hitNpc.x, y: hitNpc.y + 34 };
        this.state.pendingInteract = true;
      } else if (hitDoc) {
        this.state.target = { x: hitDoc.x, y: hitDoc.y + 16 };
        this.state.pendingInteract = true;
      } else {
        this.state.target = { x: cx, y: cy };
        this.state.pendingInteract = false;
      }
    });

    window.addEventListener('keydown', e => {
      const k = e.key.toLowerCase();
      const t = e.target;
      const hitEl = t && t.closest ? t.closest('button, a, input, select, textarea, [contenteditable="true"]') : null;
      const onInteractive = !!(hitEl && hitEl.offsetParent !== null && !hitEl.closest('.hidden'));

      // Escape closes only the top overlay / dialogue, predictably
      if (k === 'escape') {
        if (this.handleEscape()) e.preventDefault();
        return;
      }

      if (!this.started) {
        if ((k === 'enter' || k === ' ') && !onInteractive) {
          e.preventDefault();
          document.getElementById('btnStart').click();
        }
        return;
      }

      if (this.modalOpen) {
        if (k === 'n' && this.topModal() === 'notebookOverlay') {
          e.preventDefault();
          this.toggleNotebook(false);
        }
        return; // never capture movement or global shortcuts over modals
      }

      if (this.dialogue) {
        const advanceKey = k === 'e' || ((k === ' ' || k === 'enter') && !onInteractive);
        if (advanceKey && !this.dialogue.waitingChoice) {
          e.preventDefault();
          this.advanceDialogue();
        }
        return; // Space/Enter on focused choice buttons activate natively
      }

      if (this.state.editorMode) {
        if (DEV_MODE && k === 'm') { e.preventDefault(); this.toggleEditor(false); }
        return;
      }

      // Normal world
      if (k === 'n') { e.preventDefault(); this.toggleNotebook(); return; }
      if (k === 'm' && DEV_MODE) { e.preventDefault(); this.toggleEditor(); return; }
      if (!onInteractive && (k === '1' || k === '2' || k === '3')) {
        e.preventDefault();
        const map = { '1': 'school', '2': 'courthouse', '3': 'assembly' };
        this.switchScene(map[k]);
        return;
      }
      if (k === 'e' || ((k === ' ' || k === 'enter') && !onInteractive)) {
        e.preventDefault();
        this.handleAction();
        return;
      }
      const moveKeys = ['w', 'a', 's', 'd'];
      if (moveKeys.includes(k) || (!onInteractive && k.startsWith('arrow'))) {
        e.preventDefault();
        this.keys.add(k);
      }
      // Space/arrows on focused buttons/links fall through untouched: native click/scroll preserved
    });

    window.addEventListener('keyup', e => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());

    // Touch D-pad & action button
    document.querySelectorAll('.touch-btn[data-key]').forEach(btn => {
      const key = btn.dataset.key;
      const release = () => this.keys.delete(key);
      btn.addEventListener('pointerdown', e => {
        e.preventDefault();
        if (!this.started || this.modalOpen || this.dialogue || this.state.editorMode || this.transitioning) return;
        this.keys.add(key);
      });
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointercancel', release);
      btn.addEventListener('pointerleave', release);
      btn.addEventListener('contextmenu', e => e.preventDefault());
      window.addEventListener('pointerup', release);
      window.addEventListener('pointercancel', release);
    });
    document.getElementById('btnTouchAction').addEventListener('click', () => {
      if (!this.started || this.modalOpen || this.state.editorMode || this.transitioning) return;
      this.handleAction();
    });
  },

  handleAction() {
    if (!this.started || this.modalOpen || this.state.editorMode || this.transitioning) return;
    if (this.dialogue) {
      if (!this.dialogue.waitingChoice) this.advanceDialogue();
      return;
    }
    if (!this.nearby) return;

    if (this.nearby.type === 'doc') {
      const doc = this.nearby.data;
      this.state.docs.add(doc.id);
      this.addXP(80);
      SFX.pickup();
      this.updateHUD();
      const extraChoices = doc.id === 'sharecrop-ledger' ? [{
        label: 'Play "The Sharecropping Ledger" Minigame (3 Seasons, 1867–1869) →',
        onPick: () => SharecropGame.open()
      }, {
        label: 'Continue exploring the Schoolhouse',
        onPick: () => {}
      }] : null;
      this.openDialogue({
        speaker: doc.title.toUpperCase() + ':',
        role: (doc.verbatim ? 'Primary Source · Verbatim Excerpt' : 'Historical Summary (Paraphrase)') + ' (+80 XP)',
        portrait: null,
        sourceUrl: doc.sourceUrl || null,
        sourceLabel: doc.sourceLabel ? `Read full source: ${doc.sourceLabel} ↗` : 'Read full source ↗',
        lines: [
          doc.verbatim ? `“${doc.quote}”` : doc.quote,
          `Historical Context: ${doc.summary}`
        ],
        choices: extraChoices
      });
    } else if (this.nearby.type === 'npc') {
      this.talkToNPC(this.nearby.data);
    }
  },

  playIntroVideo(hero, onDone, kickerOverride) {
    const ov = document.getElementById('videoOverlay');
    if (!ov.classList.contains('hidden')) return;
    if (!this.canOpenModal('videoOverlay')) {
      if (onDone) onDone();
      return;
    }
    this._afterVideo = onDone || null;
    document.getElementById('vidKicker').textContent = kickerOverride || hero.videoKicker || `CHARACTER INTRODUCTION · ${hero.role.toUpperCase()}`;
    document.getElementById('vidTitle').textContent = hero.name;
    const vid = document.getElementById('introVideo');
    vid.src = hero.video;
    try { vid.currentTime = 0; } catch (e) {}
    ov.classList.remove('hidden');
    this.syncModalState();
    const p = vid.play();
    if (p && p.catch) p.catch(() => {});
  },

  closeIntroVideo() {
    const ov = document.getElementById('videoOverlay');
    if (ov.classList.contains('hidden')) return;
    const vid = document.getElementById('introVideo');
    try { vid.pause(); vid.removeAttribute('src'); vid.load(); } catch (e) {}
    ov.classList.add('hidden');
    this.syncModalState();
    const cb = this._afterVideo;
    this._afterVideo = null;
    if (cb) cb();
  },

  talkToNPC(npc) {
    SFX.talk();
    const speakerHero = HEROES[npc.heroId];
    this.updateStatusCard(speakerHero);

    if (speakerHero.video && !this.state.seenVideos.has(speakerHero.id)) {
      this.state.seenVideos.add(speakerHero.id);
      this.playIntroVideo(speakerHero, () => this.openNPCDialogue(npc));
      return;
    }
    this.openNPCDialogue(npc);
  },

  missingForFinale() {
    const missing = [];
    if (!this.state.witnesses.has('school-visit')) missing.push('speak with Charlotte Forten Grimké at Freedmen\'s School (Location 1)');
    if (!this.state.witnesses.has('courthouse-briefing')) missing.push('speak with Gen. Philip Sheridan at Courthouse Square (Location 2)');
    if (this.state.docs.size < 2) missing.push(`collect at least 2 primary sources (you have ${this.state.docs.size}/3)`);
    return missing;
  },

  openNPCDialogue(npc) {
    const speakerHero = HEROES[npc.heroId];
    this.updateStatusCard(speakerHero);

    if (npc.isFinale) {
      // Do NOT count Pinchback as an interviewed witness merely for being turned away
      this.updateHUD();
      if (!this.state.canFinish()) {
        const missing = this.missingForFinale();
        this.openDialogue({
          speaker: speakerHero.name.toUpperCase() + ':',
          role: speakerHero.role,
          portrait: speakerHero.portrait,
          lines: [
            ...npc.intro,
            `Before we place our resolution on the record, finish your reporting: ${missing.join('; ')}.`
          ]
        });
        return;
      }

      const heardEarlier = ['school-visit', 'courthouse-briefing'].filter(id => this.state.witnesses.has(id)).length;
      this.openDialogue({
        speaker: speakerHero.name.toUpperCase() + ':',
        role: speakerHero.role,
        portrait: speakerHero.portrait,
        lines: [
          ...npc.intro,
          `You have gathered ${this.state.docs.size}/3 primary sources and heard ${heardEarlier} of 2 earlier witnesses, and we are now in session together. Which argument will headline The Louisiana Chronicle?`
        ],
        choices: CHAPTER1.endings.map(end => ({
          label: end.choiceLabel,
          onPick: () => this.showEnding(end)
        }))
      });
      return;
    }

    if (this.state.witnesses.has(npc.id)) {
      this.openDialogue({
        speaker: speakerHero.name.toUpperCase() + ':',
        role: speakerHero.role,
        portrait: speakerHero.portrait,
        lines: ['You have recorded this briefing in your chronicle. What would you like to revisit?'],
        choices: [
          {
            label: 'Review my field notes from this interview',
            onPick: () => {
              this.openDialogue({
                speaker: speakerHero.name.toUpperCase() + ':',
                role: speakerHero.role,
                portrait: speakerHero.portrait,
                lines: [npc.note]
              });
            }
          },
          {
            label: 'Revisit the question (practice — insight awarded once per figure)',
            onPick: () => this.openNPCQuestion(npc, true)
          },
          {
            label: 'Back to exploring',
            onPick: () => {}
          }
        ]
      });
      return;
    }

    this.openNPCQuestion(npc, false);
  },

  openNPCQuestion(npc, isRetry) {
    const speakerHero = HEROES[npc.heroId];
    this.openDialogue({
      speaker: speakerHero.name.toUpperCase() + ':',
      role: speakerHero.role,
      portrait: speakerHero.portrait,
      lines: isRetry ? [npc.question] : [...npc.intro, npc.question],
      choices: npc.choices.map(c => ({
        label: c.label,
        onPick: () => this.answerNPCChoice(npc, c)
      }))
    });
  },

  answerNPCChoice(npc, c) {
    const speakerHero = HEROES[npc.heroId];
    this.state.witnesses.add(npc.id);
    let newInsight = false;
    if (c.insight && !this.state.insightEarned.has(npc.id)) {
      this.state.insightEarned.add(npc.id);
      newInsight = true;
    }
    this.state.insights = this.state.insightEarned.size;
    if (newInsight) SFX.pickup(); else SFX.talk();
    this.updateHUD();
    const tag = newInsight ? ' · Sharp Insight!' : (c.insight ? ' · Insight Already Recorded' : ' · Practice Reply');
    this.openDialogue({
      speaker: speakerHero.name.toUpperCase() + ':',
      role: `${speakerHero.role}${tag}`,
      portrait: speakerHero.portrait,
      lines: [c.reply]
    });
  },

  openDialogue(cfg) {
    this.dialogue = { ...cfg, index: 0, waitingChoice: false };
    const img = document.getElementById('dlgPortraitImg');
    const fb = document.getElementById('dlgPortraitFallback');
    if (cfg.portrait) {
      img.src = cfg.portrait;
      img.classList.remove('hidden');
      fb.classList.add('hidden');
    } else {
      img.classList.add('hidden');
      fb.classList.remove('hidden');
    }
    document.getElementById('dlgSpeaker').textContent = cfg.speaker;
    document.getElementById('dlgRole').textContent = cfg.role;
    document.getElementById('dialogueBox').classList.remove('hidden');
    this.syncModalState();
    this.renderDialogueStep();
  },

  renderDialogueStep() {
    const d = this.dialogue;
    if (!d) return;
    document.getElementById('dlgText').textContent = d.lines[d.index];
    const link = document.getElementById('dlgSourceLink');
    if (link) {
      const url = Array.isArray(d.sourceUrl) ? d.sourceUrl[d.index] : d.sourceUrl;
      if (url) {
        link.href = url;
        link.textContent = d.sourceLabel || 'Read full source ↗';
        link.hidden = false;
      } else {
        link.hidden = true;
        link.removeAttribute('href');
      }
    }
    const choicesEl = document.getElementById('dlgChoices');
    const nextBtn = document.getElementById('dlgNext');
    choicesEl.innerHTML = '';

    const isLast = d.index === d.lines.length - 1;
    if (isLast && d.choices && d.choices.length) {
      d.waitingChoice = true;
      nextBtn.classList.add('hidden');
      d.choices.forEach(ch => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'choice-btn';
        b.textContent = '▸ ' + ch.label;
        b.addEventListener('click', () => {
          if (!this.dialogue) return;
          this.dialogue = null;
          document.getElementById('dialogueBox').classList.add('hidden');
          this.updateStatusCard(HEROES.elijah);
          this.syncModalState();
          ch.onPick();
          this.syncModalState();
        });
        choicesEl.appendChild(b);
      });
    } else {
      d.waitingChoice = false;
      nextBtn.classList.remove('hidden');
    }
  },

  advanceDialogue() {
    if (!this.dialogue || this.dialogue.waitingChoice) return;
    SFX.talk();
    this.dialogue.index++;
    if (this.dialogue.index >= this.dialogue.lines.length) {
      this.closeDialogue();
    } else {
      this.renderDialogueStep();
    }
  },

  closeDialogue() {
    this.dialogue = null;
    document.getElementById('dialogueBox').classList.add('hidden');
    this.updateStatusCard(HEROES.elijah);
    this.syncModalState();
  },

  showEnding(end) {
    this.state.published = true;
    this.state.witnesses.add('assembly-session');
    document.getElementById('endHeadline').textContent = end.headline;
    document.getElementById('endDek').textContent = end.dek;
    document.getElementById('endOutcome').textContent = end.outcome;
    document.getElementById('endHistory').textContent = end.history;

    const full = this.state.docs.size === 3 &&
      this.state.witnesses.size === 3 &&
      this.state.insights === 2 &&
      this.state.sharecropDone;
    const rank = full ? 'Master Historian' : 'Reconstruction Correspondent';
    document.getElementById('endStats').innerHTML = `
      <span>Rank: <strong>${rank}</strong></span> ·
      <span>Primary Sources: <strong>${this.state.docs.size}/3</strong></span> ·
      <span>Figures Recorded: <strong>${this.state.witnesses.size}/3</strong></span> ·
      <span>Sharp Insights: <strong>${this.state.insights}/2</strong></span> ·
      <span>Sharecropping Ledger: <strong>${this.state.sharecropDone ? 'Completed' : 'Not completed'}</strong></span>
    `;
    document.getElementById('endRankNote').textContent =
      'Master Historian requires: 3/3 primary sources, all 3 figures recorded, both Sharp Insights (2/2), and completing The Sharecropping Ledger.';
    document.getElementById('endingOverlay').classList.remove('hidden');
    this.updateHUD();
    this.syncModalState();
    SFX.fanfare();
  },

  toggleNotebook(force) {
    if (!this.started || this.transitioning) return false;
    const el = document.getElementById('notebookOverlay');
    const isHidden = el.classList.contains('hidden');
    const show = force !== undefined ? !!force : isHidden;
    if (show) {
      if (!isHidden) return true;
      if (this.dialogue || this.modalOpen) return false;
      el.classList.remove('hidden');
      this.renderNotebook();
    } else {
      el.classList.add('hidden');
    }
    this.syncModalState();
    return show;
  },

  renderNotebook() {
    document.getElementById('nbDocs').innerHTML = CHAPTER1.docs.map(d => {
      const got = this.state.docs.has(d.id);
      if (!got) {
        return `<div class="nb-item locked">
          <b>🔒 Undiscovered Primary Source</b>
          <span>Look for a golden scroll in ${escHtml(CHAPTER1.scenes[d.scene].title)}.</span>
        </div>`;
      }
      const quoteHtml = d.verbatim ? `“${escHtml(d.quote)}”` : escHtml(d.quote);
      const tag = d.verbatim
        ? 'Verbatim primary-source excerpt (exact words; [...] = omitted text)'
        : 'Summary — paraphrase (not a direct quotation)';
      const srcLink = d.sourceUrl
        ? `<div class="nb-source"><a href="${escHtml(d.sourceUrl)}" target="_blank" rel="noopener noreferrer">${escHtml(d.sourceLabel || 'Read full source')} ↗</a></div>`
        : '';
      return `<div class="nb-item">
        <b>✓ ${escHtml(d.title)}</b>
        <span class="nb-tag">${tag}</span>
        <div class="nb-quote">${quoteHtml}</div>
        <span>${escHtml(d.summary)}</span>
        ${srcLink}
      </div>`;
    }).join('');

    document.getElementById('nbWitnesses').innerHTML = CHAPTER1.npcs.map(n => {
      const got = this.state.witnesses.has(n.id);
      const h = HEROES[n.heroId];
      const replayBtn = h.video ? `<div><button type="button" class="nb-video-btn" data-vid="${h.id}">▶ Watch Intro Video</button></div>` : '';
      const lockedHint = n.isFinale
        ? 'Visit the Statehouse Assembly and place your final headline on the record with him.'
        : `Visit ${CHAPTER1.scenes[n.scene].title} to speak with them.`;
      return `<div class="nb-item ${got ? '' : 'locked'}">
        <b>${got ? '✓ ' : ''}${escHtml(h.name)} (${escHtml(h.role)})</b>
        <span>${got ? escHtml(n.note) : lockedHint}</span>
        ${replayBtn}
      </div>`;
    }).join('');
    document.querySelectorAll('.nb-video-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const h = HEROES[btn.dataset.vid];
        if (!h || !h.video) return;
        this.toggleNotebook(false);
        this.playIntroVideo(h, () => this.toggleNotebook(true));
      });
    });
  },

  updateHUD() {
    document.getElementById('hudWitnesses').textContent = `${this.state.witnesses.size} / 3`;
    document.getElementById('hudDocs').textContent = `${this.state.docs.size} / 3`;
    const qt = document.getElementById('questText');
    if (this.state.published) {
      qt.textContent = 'Chapter I published! Revisit P. B. S. Pinchback in Location 3 to try another headline, or Replay.';
      return;
    }
    const missing = this.missingForFinale();
    if (!missing.length) {
      qt.textContent = 'Ready for the finale! Travel to 3 · Statehouse Assembly and speak with P. B. S. Pinchback.';
    } else {
      qt.textContent = 'Before the finale: ' + missing.join(' · ') + '.';
    }
  },

  updatePlayer() {
    const p = this.state.player;
    if (!this.started || this.modalOpen || this.dialogue || this.state.editorMode || this.transitioning) {
      p.moving = false;
      return;
    }

    let dx = 0, dy = 0;
    if (this.keys.has('w') || this.keys.has('arrowup')) dy -= 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) dy += 1;
    if (this.keys.has('a') || this.keys.has('arrowleft')) dx -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) dx += 1;

    const speed = 3.2;
    if (dx !== 0 || dy !== 0) {
      this.state.target = null;
      this.state.pendingInteract = false;
      const mag = Math.hypot(dx, dy);
      dx = (dx / mag) * speed;
      dy = (dy / mag) * speed;
    } else if (this.state.target) {
      const tx = this.state.target.x - p.x;
      const ty = this.state.target.y - p.y;
      const dist = Math.hypot(tx, ty);
      if (dist <= speed + 2) {
        if (!this.isBlocked(this.state.target.x, this.state.target.y)) {
          p.x = this.state.target.x;
          p.y = this.state.target.y;
        }
        this.state.target = null;
        p.moving = false;
        if (this.state.pendingInteract) {
          this.state.pendingInteract = false;
          this.findNearby();
          this.handleAction();
        }
        return;
      }
      dx = (tx / dist) * speed;
      dy = (ty / dist) * speed;
    }

    p.moving = (dx !== 0 || dy !== 0);
    if (!p.moving) return;

    if (Math.abs(dx) >= Math.abs(dy)) p.dir = dx < 0 ? 'left' : 'right';
    else p.dir = dy < 0 ? 'up' : 'down';

    // Anti-stuck safeguard: if player overlaps a blocked tile, snap to nearest safe tile
    if (this.isBlocked(p.x, p.y)) {
      const safe = this.findSafeSpawn(this.state.scene, { x: p.x, y: p.y }, null);
      p.x = safe.x;
      p.y = safe.y;
    }

    // Slide smoothly along blocked tiles on X and Y independently
    let moved = false;
    if (!this.isBlocked(p.x + dx, p.y)) { p.x += dx; moved = true; }
    if (!this.isBlocked(p.x, p.y + dy)) { p.y += dy; moved = true; }
    if (!moved && this.state.target) {
      this.state.target = null;
      this.state.pendingInteract = false;
    }

    // Check if player stepped onto an exit/entrance portal
    if (performance.now() > this.portalCooldownUntil) {
      const tile = this.getTile(this.state.scene, Math.floor(p.x / GRID_TILE), Math.floor(p.y / GRID_TILE));
      if (tile === '>') this.travelThroughPortal('next');
      else if (tile === '<') this.travelThroughPortal('prev');
    }
  },

  findNearby() {
    const p = this.state.player;
    let best = null, bestDist = 64;

    CHAPTER1.docs.filter(d => d.scene === this.state.scene && !this.state.docs.has(d.id)).forEach(doc => {
      const dist = Math.hypot(p.x - doc.x, p.y - doc.y);
      if (dist < bestDist) { bestDist = dist; best = { type: 'doc', data: doc, label: `Inspect ${doc.title}` }; }
    });

    CHAPTER1.npcs.filter(n => n.scene === this.state.scene).forEach(npc => {
      const dist = Math.hypot(p.x - npc.x, p.y - npc.y);
      const h = HEROES[npc.heroId];
      if (dist < bestDist) { bestDist = dist; best = { type: 'npc', data: npc, label: `Talk to ${h.name}` }; }
    });

    this.nearby = best;
    const pill = document.getElementById('promptPill');
    if (best && this.started && !this.dialogue && !this.modalOpen && !this.state.editorMode && !this.transitioning) {
      pill.innerHTML = 'Press <kbd>E</kbd> · ';
      pill.appendChild(document.createTextNode(best.label));
      pill.classList.remove('hidden');
    } else {
      pill.classList.add('hidden');
    }
  },

  loop(time) {
    this.updatePlayer();
    this.findNearby();
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    World.draw(this.ctx, time, this.state);
    requestAnimationFrame(t => this.loop(t));
  }
};

document.addEventListener('DOMContentLoaded', () => Game.init());

/* ============================================================
   MINIGAME — The Sharecropping Ledger (1867–1869)
   Stylized structural-trap model (crop-lien / debt peonage mechanics).
   Pure single-season function: computeSeason(prevDebt, prevCash,
   seasonIdx, loanIdx, rationMode) -> row | null.
   ============================================================ */
const SharecropGame = {
  cfg: {
    startCash: 40,
    rationCashCost: 36,
    creditMult: 1.5,     // store "time price" vs. cash price (+50% markup on credit)
    oldDebtRate: 0.25,   // 25% annual interest on carried-over store debt
    rentShare: 0.5       // landlord takes half of gross crop value
  },
  loans: [
    { name: "Minimal", cost: 34, cropBase: 140, desc: "Basic seed and hand tools — limits how much cotton you can raise." },
    { name: "Standard", cost: 56, cropBase: 225, desc: "Seed plus partial mule hire — balanced crop potential." },
    { name: "Full", cost: 76, cropBase: 275, desc: "Mule, plow hire and full seed — highest potential yield, steepest bill." }
  ],
  seasons: [
    {
      year: 1867, yieldFactor: 1.10, priceFactor: 1.10,
      event: "Good spring rains and strong postwar demand: your harvest runs 10% above baseline and cotton sells for 10% above baseline.",
      badges: ["Yield +10%", "Cotton price +10%"]
    },
    {
      year: 1868, yieldFactor: 1.15, priceFactor: 0.75,
      event: "A bumper crop floods the market: your yield is 15% above baseline, but a supply glut pushes cotton prices down 25%.",
      badges: ["Yield +15%", "Cotton price -25%"]
    },
    {
      year: 1869, yieldFactor: 0.75, priceFactor: 0.80,
      event: "Boll worms and drought cut your harvest by 25%, and depressed market demand leaves cotton prices 20% below baseline.",
      badges: ["Yield -25%", "Cotton price -20%"]
    }
  ],

  idx: 0,
  cash: 40,
  debt: 0,
  peakDebt: 0,
  totalMarkupInterest: 0,
  history: [],
  step: 1,
  pendingLoan: null,
  lastRow: null,

  computeSeason(prevDebt, prevCash, seasonIdx, loanIdx, rationMode) {
    const s = this.seasons[seasonIdx];
    const loan = this.loans[loanIdx];
    const cfg = this.cfg;
    if (!s || !loan) return null;

    const gross = Math.round(loan.cropBase * s.yieldFactor * s.priceFactor);
    const rent = Math.round(gross * cfg.rentShare);
    const farmerShare = gross - rent;
    const newLoanCharge = Math.round(loan.cost * cfg.creditMult);

    let cashSpent = 0;
    let rationCredit = 0;
    if (rationMode === 'cash') {
      if (prevCash < cfg.rationCashCost) return null; // cash rations not affordable
      cashSpent = cfg.rationCashCost;
    } else {
      rationCredit = Math.round(cfg.rationCashCost * cfg.creditMult);
    }

    const oldInterest = Math.round(prevDebt * cfg.oldDebtRate);
    const totalDue = prevDebt + oldInterest + newLoanCharge + rationCredit;
    const afterCrop = farmerShare - totalDue;
    const cashAfterRations = prevCash - cashSpent;

    let usedCashToDebt = 0;
    let newDebt = 0;
    let newCash = 0;
    if (afterCrop >= 0) {
      newDebt = 0;
      newCash = cashAfterRations + afterCrop;
    } else {
      const shortfall = -afterCrop;
      usedCashToDebt = Math.min(cashAfterRations, shortfall);
      newDebt = shortfall - usedCashToDebt;
      newCash = cashAfterRations - usedCashToDebt;
    }

    return {
      year: s.year,
      seasonIdx,
      loanIdx,
      loanName: loan.name,
      rationMode,
      priorDebt: prevDebt,
      priorCash: prevCash,
      gross,
      rent,
      farmerShare,
      newLoanCharge,
      cashSpent,
      rationCredit,
      oldInterest,
      totalDue,
      afterCrop,
      cashAfterRations,
      usedCashToDebt,
      newDebt,
      newCash,
      debtDelta: newDebt - prevDebt
    };
  },

  enumerateAll() {
    const terminal = [];
    const dfs = (seasonIdx, debt, cash, seq) => {
      if (seasonIdx >= this.seasons.length) {
        terminal.push({ debt, cash, seq: seq.map(a => a.slice()) });
        return;
      }
      for (let li = 0; li < this.loans.length; li++) {
        for (const rm of ['cash', 'credit']) {
          const row = this.computeSeason(debt, cash, seasonIdx, li, rm);
          if (!row) continue;
          seq.push([li, rm]);
          dfs(seasonIdx + 1, row.newDebt, row.newCash, seq);
          seq.pop();
        }
      }
    };
    dfs(0, 0, this.cfg.startCash, []);

    const debts = terminal.map(r => r.debt).sort((a, b) => a - b);
    let best = null;
    terminal.forEach(r => {
      if (!best || r.debt < best.debt || (r.debt === best.debt && r.cash > best.cash)) best = r;
    });
    const mid = Math.floor(debts.length / 2);
    const medianDebt = debts.length % 2 ? debts[mid] : Math.round((debts[mid - 1] + debts[mid]) / 2);

    const fixedLoanBestEndDebt = [0, 1, 2].map(li => {
      const sub = terminal.filter(r => r.seq.every(a => a[0] === li)).map(r => r.debt);
      return sub.length ? Math.min(...sub) : null;
    });

    return {
      count: terminal.length,
      minDebt: debts.length ? debts[0] : 0,
      maxDebt: debts.length ? debts[debts.length - 1] : 0,
      medianDebt,
      avgDebt: debts.length ? Math.round(debts.reduce((a, b) => a + b, 0) / debts.length) : 0,
      endInDebtCount: debts.filter(d => d > 0).length,
      bestEndDebt: best ? best.debt : 0,
      bestEndCash: best ? best.cash : 0,
      bestSeq: best ? best.seq : [],
      fixedLoanBestEndDebt
    };
  },

  resetRun() {
    this.idx = 0;
    this.cash = this.cfg.startCash;
    this.debt = 0;
    this.peakDebt = 0;
    this.totalMarkupInterest = 0;
    this.history = [];
    this.step = 1;
    this.pendingLoan = null;
    this.lastRow = null;
    this.updateStats();
  },

  replayRun() {
    // Restart in place; never touches XP or sharecropDone
    this.resetRun();
    this.renderPick();
  },

  open() {
    if (!Game.started || Game.dialogue || Game.transitioning || Game.state.editorMode) return false;
    if (Game.modalOpen) return false; // never stack over another overlay
    this.resetRun(); // every open starts a fresh run from $40 / $0 debt; grants nothing by itself
    document.getElementById('sharecropOverlay').classList.remove('hidden');
    Game.syncModalState();
    this.renderPick();
    return true;
  },

  close() {
    const ov = document.getElementById('sharecropOverlay');
    const wasOpen = !ov.classList.contains('hidden');
    ov.classList.add('hidden');
    Game.syncModalState();
    return wasOpen;
  },

  updateStats() {
    const sIdx = Math.min(this.idx, this.seasons.length - 1);
    const yr = this.seasons[sIdx].year;
    document.getElementById('scSeason').textContent = `${Math.min(this.idx + 1, 3)} / 3 (${yr})`;
    document.getElementById('scCash').textContent = `$${this.cash}`;
    document.getElementById('scDebt').textContent = `$${this.debt}`;
  },

  seasonHeaderHtml(s) {
    return `<div class="sc-event-box">
      <strong>${s.year} conditions:</strong> ${escHtml(s.event)}
      <div class="sc-badges">${s.badges.map(b => `<span class="sc-badge">${escHtml(b)}</span>`).join('')}</div>
    </div>`;
  },

  renderPick() {
    this.step = 1;
    this.pendingLoan = null;
    this.updateStats();
    const s = this.seasons[this.idx];
    const cm = this.cfg.creditMult;
    document.getElementById('scStage').innerHTML = `
      ${this.seasonHeaderHtml(s)}
      <p class="sc-step-title">Step 1 of 2 — Spring ${s.year}: choose your seed &amp; supply advance</p>
      <p class="sc-step-hint">The store lends supplies on credit at a 50% markup over their cash value. Larger advances raise your crop's potential value — before 50% rent and market prices.</p>
      <div class="sc-options">
        ${this.loans.map((l, i) => `
          <button type="button" class="sc-opt" data-loan="${i}">
            <b>${escHtml(l.name)} Supplies</b>
            <span class="sc-price">Autumn charge: $${Math.round(l.cost * cm)} <small style="display:inline;font-weight:400">(cash value $${l.cost} + $${Math.round(l.cost * cm) - l.cost} markup)</small></span>
            <small>${escHtml(l.desc)}</small>
            <small><strong>Baseline crop value:</strong> $${l.cropBase}</small>
          </button>`).join('')}
      </div>`;
    document.querySelectorAll('#scStage .sc-opt[data-loan]').forEach(btn => {
      btn.addEventListener('click', () => {
        this.pendingLoan = +btn.dataset.loan;
        this.renderRationPick();
      });
    });
  },

  renderRationPick() {
    this.step = 2;
    this.updateStats();
    const s = this.seasons[this.idx];
    const l = this.loans[this.pendingLoan];
    const cfg = this.cfg;
    const canCash = this.cash >= cfg.rationCashCost;
    const creditPrice = Math.round(cfg.rationCashCost * cfg.creditMult);

    document.getElementById('scStage').innerHTML = `
      ${this.seasonHeaderHtml(s)}
      <p class="sc-step-title">Step 2 of 2 — Spring ${s.year}: feed your family</p>
      <p class="sc-step-hint">
        Supply advance chosen: <strong>${escHtml(l.name)} Supplies</strong> (autumn store charge $${Math.round(l.cost * cfg.creditMult)}).
        You currently hold <strong>$${this.cash}</strong> in cash.
        Remember: after harvest, any shortfall on your crop bill is automatically covered out of your remaining cash before it becomes store debt.
      </p>
      <div class="sc-options two">
        <button type="button" class="sc-opt" data-ration="cash" ${canCash ? '' : 'disabled'}>
          <b>Pay Rations in Cash — $${cfg.rationCashCost}</b>
          ${canCash
            ? `<small>Paid now from your $${this.cash} cash on hand at the cash price (no markup). Leaves $${this.cash - cfg.rationCashCost} cash for emergencies.</small>`
            : `<span class="sc-price">Cash option unavailable</span><small>You have $${this.cash} cash on hand, but cash rations cost $${cfg.rationCashCost}. Without $${cfg.rationCashCost} in cash, your family must eat on store credit.</small>`}
        </button>
        <button type="button" class="sc-opt" data-ration="credit">
          <b>Buy Rations on Store Credit — $${creditPrice}</b>
          <small>Adds $${creditPrice} to your autumn bill ($${cfg.rationCashCost} cash price + $${creditPrice - cfg.rationCashCost} markup). Keeps your $${this.cash} cash on hand for harvest debts.</small>
        </button>
      </div>
      <div style="margin-bottom:8px"><button type="button" class="btn btn-ghost btn-sm" id="scBackLoan">← Change supply advance</button></div>`;

    document.querySelectorAll('#scStage .sc-opt[data-ration]').forEach(btn => {
      btn.addEventListener('click', () => {
        this.runHarvest(this.pendingLoan, btn.dataset.ration);
      });
    });
    document.getElementById('scBackLoan').addEventListener('click', () => this.renderPick());
  },

  runHarvest(loanIdx, rationMode) {
    if (this.idx >= this.seasons.length) return;
    const row = this.computeSeason(this.debt, this.cash, this.idx, loanIdx, rationMode);
    if (!row) return;
    const s = this.seasons[this.idx];

    const markupOnLoan = row.newLoanCharge - this.loans[loanIdx].cost;
    this.totalMarkupInterest += markupOnLoan + row.rationCredit + row.oldInterest;
    this.peakDebt = Math.max(this.peakDebt, row.newDebt);
    this.cash = row.newCash;
    this.debt = row.newDebt;
    this.history.push(row);
    this.lastRow = row;
    this.idx++;

    SFX.talk();
    this.updateStats();

    const dd = row.debtDelta;
    const deltaText = dd > 0
      ? `Your store debt rose by $${dd} — from $${row.priorDebt} to $${row.newDebt}.`
      : dd < 0
        ? `Your store debt fell by $${-dd} — from $${row.priorDebt} to $${row.newDebt}.`
        : `Your store debt was unchanged — from $${row.priorDebt} to $${row.newDebt}.`;
    const cashChange = row.newCash - row.priorCash;
    const cashText = `Cash on hand moved from $${row.priorCash} to $${row.newCash} (${cashChange > 0 ? '+' : cashChange < 0 ? '−' : ''}$${Math.abs(cashChange)}).`;
    const cropSurplusKept = Math.max(0, row.afterCrop);
    const fmtSigned = v => (v > 0 ? `+$${v}` : v < 0 ? `−$${Math.abs(v)}` : `$0`);

    const done = this.idx >= this.seasons.length;
    document.getElementById('scStage').innerHTML = `
      <div class="sc-result-box">
        <b>Autumn ${s.year} Ledger — ${escHtml(row.loanName)} supplies · ${rationMode === 'cash' ? 'cash rations' : 'store-credit rations'}</b>
        <div class="sc-calc" id="scLedger">
          <div class="sc-calc-row"><span>Gross cotton value ($${this.loans[loanIdx].cropBase} base × season yield &amp; price)</span><strong>$${row.gross}</strong></div>
          <div class="sc-calc-row"><span>Landlord's 50% crop rent</span><strong>−$${row.rent}</strong></div>
          <div class="sc-calc-row total-line"><span>Your 50% crop share</span><strong>$${row.farmerShare}</strong></div>
          <div class="sc-calc-row"><span>Prior store debt carried in</span><strong>$${row.priorDebt}</strong></div>
          <div class="sc-calc-row"><span>Interest on prior debt (25% annual, rounded)</span><strong>$${row.oldInterest}</strong></div>
          <div class="sc-calc-row"><span>Supply loan charge ($${this.loans[loanIdx].cost} + 50% credit markup)</span><strong>$${row.newLoanCharge}</strong></div>
          <div class="sc-calc-row"><span>Rations on store credit (incl. 50% markup)</span><strong>$${row.rationCredit}</strong></div>
          <div class="sc-calc-row total-line"><span>Total due from your crop share</span><strong>$${row.totalDue}</strong></div>
          <div class="sc-calc-row"><span>Your share minus total due (crop surplus / shortfall)</span><strong>${fmtSigned(row.afterCrop)}</strong></div>
          <div class="sc-calc-row"><span>Cash on hand after spring rations ${row.cashSpent > 0 ? `($${row.priorCash} − $${row.cashSpent} paid in spring)` : '(no cash spent on rations)'}</span><strong>$${row.cashAfterRations}</strong></div>
          <div class="sc-calc-row"><span>Cash applied to debt shortfall</span><strong>$${row.usedCashToDebt}</strong></div>
          <div class="sc-calc-row"><span>Crop surplus added to cash</span><strong>$${cropSurplusKept}</strong></div>
          <div class="sc-calc-row result-line"><span>Ending store debt &nbsp;|&nbsp; Ending cash on hand</span><strong>$${row.newDebt} &nbsp;|&nbsp; $${row.newCash}</strong></div>
        </div>
        <p class="sc-delta-box" id="scDebtDelta" data-debt-delta="${dd}" style="color:${dd > 0 ? '#8f3617' : dd < 0 ? '#1d6b3f' : '#1a365d'}">
          <strong>Change vs. prior debt:</strong> ${escHtml(deltaText)}<br>${escHtml(cashText)}
        </p>
      </div>
      ${done ? this.closingHtml() : `
        <div style="display:flex;justify-content:flex-end">
          <button type="button" class="btn btn-navy btn-sm" id="scNext">Next Planting Season (${this.seasons[this.idx].year}) →</button>
        </div>`}`;

    if (done) {
      document.getElementById('scReplay').addEventListener('click', () => this.replayRun());
      document.getElementById('scFinish').addEventListener('click', () => {
        // XP is granted only here, on explicit finish click, and only once
        if (!Game.state.sharecropDone) {
          Game.state.sharecropDone = true;
          Game.addXP(120);
          SFX.fanfare();
          Game.updateHUD();
        }
        this.close();
      });
    } else {
      document.getElementById('scNext').addEventListener('click', () => this.renderPick());
    }
  },

  closingHtml() {
    const stats = this.enumerateAll();
    const fixed = stats.fixedLoanBestEndDebt;
    const isBest = this.debt === stats.bestEndDebt;
    const verdict = isBest
      ? `You matched the best achievable final debt in this model: <strong>$${stats.bestEndDebt}</strong> — and it still leaves you <strong>$${stats.bestEndDebt} in store debt</strong> with $${this.cash} cash on hand.`
      : `You finished with $${this.debt} of store debt, which is <strong>$${this.debt - stats.bestEndDebt}</strong> above the best achievable final debt of <strong>$${stats.bestEndDebt}</strong> in this model.`;

    return `
      <div class="sc-best-box" id="scPersonalResult">
        <strong>Your 3-season record:</strong> started with $${this.cfg.startCash} cash and $0 store debt → finished with
        <strong>$${this.debt} store debt</strong> and <strong>$${this.cash} cash on hand</strong>
        (peak end-of-season store debt: $${this.peakDebt}; total credit markups and interest billed over 3 years: $${this.totalMarkupInterest}).<br>
        ${verdict}
      </div>
      <div class="sc-best-box" id="scEnumBox">
        <strong>Does any strategy escape debt? Checked across all ${stats.count} reachable strategies:</strong>
        every single path through 1867–1869 in this model ends owing the store money (<strong>${stats.endInDebtCount} of ${stats.count}</strong>).
        Final store debt ranges from <strong>$${stats.minDebt}</strong> (best possible) to <strong>$${stats.maxDebt}</strong> (worst), with a median of <strong>$${stats.medianDebt}</strong>.
        <br><span style="font-size:11.6px">Strategy matters — but only at the margins: sticking to Minimal, Standard, or Full supplies every year gives a best-case final debt of $${fixed[0]}, $${fixed[1]}, and $${fixed[2]} respectively. Mixing loan sizes helps, yet even minimizing this year's bill at every turn lands at the same $${stats.minDebt} floor.</span>
      </div>
      <div class="paper-history-box">
        <strong>Why the trap is structural — debt peonage (HIST 1302 · Module 1)</strong>
        <p>Your numbers show the mechanism. Three rules compound each other: (1) the landlord's 50% share comes off the <em>gross</em> cotton value before any debt is paid; (2) store credit charges a 50% markup, so rations and supplies bought on account cost half again as much as their cash price; and (3) any unpaid balance rolls into next year at 25% annual interest while bad harvests drain your cash savings first. When your crop share cannot cover the bill, you leave harvest owing the store — and under crop-lien and contract systems, a family in debt to the landlord's store had to return to that land and sign again. Freedom without land ownership, fair credit, and enforceable rights became debt peonage.</p>
        <p style="margin-top:8px;font-size:11.5px;color:#5b5142">
          <strong>Interpretive background (paraphrased analysis, not a direct quotation):</strong> Eric Foner, <em>Reconstruction: America's Unfinished Revolution, 1863–1877</em> (New York: Harper &amp; Row, 1988).<br>
          <strong>Model transparency:</strong> 50% landlord share, 50% credit markup (store "time prices" vs. cash prices), and 25% carry-over interest are stylized representative rates chosen so every dollar reconciles; they model typical crop-lien incentives, not one specific farm's ledger. Weather and cotton prices varied by place and year.
        </p>
      </div>
      <div style="display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap">
        <button type="button" class="btn btn-ghost btn-sm" id="scReplay">Try Different Choices</button>
        <button type="button" class="btn btn-gold btn-sm" id="scFinish">${Game.state.sharecropDone ? 'Return to Investigation →' : 'Return to Investigation (+120 XP) →'}</button>
      </div>`;
  }
};


