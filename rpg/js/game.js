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
    this.switchScene('school', true);
    this.updateHUD();
    requestAnimationFrame(t => this.loop(t));
  },

  loadGrids() {
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(GRID_STORE_KEY) || '{}'); } catch (e) {}
    Object.values(CHAPTER1.scenes).forEach(s => {
      const src = (saved[s.id] && saved[s.id].length === GRID_ROWS) ? saved[s.id] : s.grid;
      this.grids[s.id] = src.map(row => row.split(''));
    });
  },

  saveGrids() {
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

  toggleEditor(force) {
    if (!this.started) {
      this.started = true;
      document.getElementById('titleOverlay').classList.add('hidden');
    }
    const on = force !== undefined ? force : !this.state.editorMode;
    this.state.editorMode = on;
    this.state.target = null;
    document.getElementById('editorBar').classList.toggle('hidden', !on);
    document.getElementById('btnEditor').textContent = on ? 'Exit Grid (M)' : 'Edit Grid (M)';
    if (on && this.dialogue) {
      this.dialogue = null;
      document.getElementById('dialogueBox').classList.add('hidden');
    }
  },

  paintAtEvent(e) {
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
    this.state.docs.clear();
    this.state.witnesses.clear();
    this.state.seenDispatches.clear();
    this.state.seenVideos.clear();
    this.state.sharecropDone = false;
    this.state.xp = 0;
    this.state.level = 5;
    this.state.insights = 0;
    this.state.published = false;
    this.state.target = null;
    this.dialogue = null;
    this.modalOpen = false;
    document.getElementById('endingOverlay').classList.add('hidden');
    document.getElementById('dialogueBox').classList.add('hidden');
    this.switchScene('school', true);
    this.updateHUD();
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
    if (!d || this.state.seenDispatches.has(dispatchId)) return;
    this.state.seenDispatches.add(dispatchId);
    this.modalOpen = true;
    document.getElementById('trainYear').textContent = d.year;
    document.getElementById('trainKicker').textContent = d.kicker;
    document.getElementById('trainHeadline').textContent = d.headline;
    document.getElementById('trainBody').textContent = d.body;
    document.getElementById('trainNote').textContent = d.note;
    document.getElementById('btnTrainContinue').textContent = d.btn;
    document.getElementById('trainOverlay').classList.remove('hidden');
    SFX.travel();
  },

  findSafeSpawn(sceneId, preferred, entryFrom) {
    const grid = this.grids[sceneId];
    const walkableCenters = [];
    const portalChar = entryFrom === 'prev' ? '<' : entryFrom === 'next' ? '>' : null;
    const nearPortalCenters = [];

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

  switchScene(sceneId, silent = false, entryFrom = null) {
    const s = CHAPTER1.scenes[sceneId];
    if (!s) return;
    const rawSpawn = (entryFrom === 'prev' && s.spawnFromPrev) ? s.spawnFromPrev
      : (entryFrom === 'next' && s.spawnFromNext) ? s.spawnFromNext
      : s.spawn;
    const spawn = this.findSafeSpawn(sceneId, rawSpawn, entryFrom);
    this.state.scene = sceneId;
    this.state.player = { x: spawn.x, y: spawn.y, dir: 'down', moving: false };
    this.state.target = null;
    this.state.pendingInteract = false;
    this.portalCooldownUntil = performance.now() + 800;
    if (this.dialogue) {
      this.dialogue = null;
      document.getElementById('dialogueBox').classList.add('hidden');
    }
    document.querySelectorAll('.scene-tab').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.scene === sceneId);
    });
    const hero = HEROES[s.heroId];
    if (hero) this.updateStatusCard(hero);
    if (!silent) SFX.travel();
    if (!silent && s.dispatchId && !this.state.seenDispatches.has(s.dispatchId)) {
      this.showDispatch(s.dispatchId);
    }
  },

  travelThroughPortal(direction) {
    if (this.transitioning) return;
    const cur = CHAPTER1.scenes[this.state.scene];
    const targetId = direction === 'next' ? cur.nextScene : cur.prevScene;
    if (!targetId) return;
    this.transitioning = true;
    const fade = document.getElementById('sceneFade');
    fade.classList.add('on');
    SFX.travel();
    setTimeout(() => {
      this.switchScene(targetId, true, direction === 'next' ? 'prev' : 'next');
      fade.classList.remove('on');
      this.transitioning = false;
      const nextScene = CHAPTER1.scenes[targetId];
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
    document.getElementById('btnStart').addEventListener('click', () => {
      this.started = true;
      document.getElementById('titleOverlay').classList.add('hidden');
      this.showDispatch('intro1865');
    });

    document.getElementById('btnTrainContinue').addEventListener('click', () => {
      document.getElementById('trainOverlay').classList.add('hidden');
      this.modalOpen = false;
      SFX.pickup();
    });

    document.getElementById('btnVideoContinue').addEventListener('click', () => this.closeIntroVideo());
    document.getElementById('introVideo').addEventListener('ended', () => this.closeIntroVideo());

    document.getElementById('btnSharecrop').addEventListener('click', () => {
      if (!this.started) {
        this.started = true;
        document.getElementById('titleOverlay').classList.add('hidden');
      }
      SharecropGame.open();
    });
    document.getElementById('btnCloseSharecrop').addEventListener('click', () => SharecropGame.close());

    document.querySelectorAll('.scene-tab').forEach(btn => {
      btn.addEventListener('click', () => {
        if (!this.started || this.modalOpen) return;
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
      const id = this.state.scene;
      this.grids[id] = CHAPTER1.scenes[id].grid.map(r => r.split(''));
      this.saveGrids();
    });
    document.getElementById('btnCopyGrid').addEventListener('click', e => {
      const id = this.state.scene;
      const lines = this.grids[id].map(r => `        "${r.join('')}"`).join(',\n');
      const txt = `grid: [\n${lines}\n      ]`;
      if (navigator.clipboard) navigator.clipboard.writeText(txt).catch(() => {});
      e.target.textContent = '✓ Copied!';
      setTimeout(() => { e.target.textContent = 'Copy Grid JSON'; }, 1600);
    });

    // Grid Editor paint drag
    this.canvas.addEventListener('mousedown', e => {
      if (!this.state.editorMode) return;
      this.isPainting = true;
      this.paintAtEvent(e);
    });
    this.canvas.addEventListener('mousemove', e => {
      if (this.state.editorMode && this.isPainting) this.paintAtEvent(e);
    });
    window.addEventListener('mouseup', () => { this.isPainting = false; });
    document.getElementById('btnAudio').addEventListener('click', e => {
      SFX.enabled = !SFX.enabled;
      e.target.textContent = SFX.enabled ? 'Sound: On' : 'Sound: Off';
      e.target.setAttribute('aria-pressed', String(SFX.enabled));
    });

    document.getElementById('dlgNext').addEventListener('click', () => this.advanceDialogue());
    document.getElementById('btnReplay').addEventListener('click', () => this.reset());
    document.getElementById('btnKeepExploring').addEventListener('click', () => {
      document.getElementById('endingOverlay').classList.add('hidden');
      this.modalOpen = false;
    });

    // Click-to-walk & click-to-interact on the canvas
    this.canvas.addEventListener('click', e => {
      if (!this.started || this.modalOpen || this.state.editorMode) return;
      if (this.dialogue) {
        if (!this.dialogue.waitingChoice) this.advanceDialogue();
        return;
      }
      const rect = this.canvas.getBoundingClientRect();
      const cx = (e.clientX - rect.left) * (this.canvas.width / rect.width);
      const cy = (e.clientY - rect.top) * (this.canvas.height / rect.height);

      // Check if clicked directly on an NPC or scroll in this scene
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
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) {
        if (this.started) e.preventDefault();
      }
      if (!this.started) {
        if (k === 'enter' || k === ' ') document.getElementById('btnStart').click();
        return;
      }
      if (k === 'n') { this.toggleNotebook(); return; }
      if (k === 'm') { this.toggleEditor(); return; }
      if (k === 'escape') {
        if (!document.getElementById('videoOverlay').classList.contains('hidden')) { this.closeIntroVideo(); return; }
        if (this.state.editorMode) { this.toggleEditor(false); return; }
        if (!document.getElementById('notebookOverlay').classList.contains('hidden')) this.toggleNotebook(false);
        return;
      }
      if (!this.modalOpen && !this.dialogue) {
        if (k === '1') { this.switchScene('school'); return; }
        if (k === '2') { this.switchScene('courthouse'); return; }
        if (k === '3') { this.switchScene('assembly'); return; }
      }
      if (k === 'e' || k === ' ' || k === 'enter') {
        this.handleAction();
        return;
      }
      this.keys.add(k);
    });

    window.addEventListener('keyup', e => this.keys.delete(e.key.toLowerCase()));
  },

  handleAction() {
    if (!this.started || this.modalOpen) return;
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
        label: 'Play "The Sharecropping Ledger" Minigame (3 Harvests) →',
        onPick: () => SharecropGame.open()
      }, {
        label: 'Continue exploring the Schoolhouse',
        onPick: () => {}
      }] : null;
      this.openDialogue({
        speaker: doc.title.toUpperCase() + ':',
        role: 'Primary Source Collected (+80 XP)',
        portrait: null,
        lines: [
          `“${doc.quote}”`,
          `Historical Context: ${doc.summary}`
        ],
        choices: extraChoices
      });
    } else if (this.nearby.type === 'npc') {
      this.talkToNPC(this.nearby.data);
    }
  },

  playIntroVideo(hero, onDone) {
    this._afterVideo = onDone || null;
    this.modalOpen = true;
    document.getElementById('vidKicker').textContent = `CHARACTER INTRODUCTION · ${hero.role.toUpperCase()}`;
    document.getElementById('vidTitle').textContent = hero.name;
    const vid = document.getElementById('introVideo');
    vid.src = hero.video;
    vid.currentTime = 0;
    document.getElementById('videoOverlay').classList.remove('hidden');
    const p = vid.play();
    if (p && p.catch) p.catch(() => {});
  },

  closeIntroVideo() {
    const ov = document.getElementById('videoOverlay');
    if (ov.classList.contains('hidden')) return;
    const vid = document.getElementById('introVideo');
    vid.pause();
    vid.removeAttribute('src');
    vid.load();
    ov.classList.add('hidden');
    this.modalOpen = false;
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

  openNPCDialogue(npc) {
    const speakerHero = HEROES[npc.heroId];
    this.updateStatusCard(speakerHero);

    if (npc.isFinale) {
      this.state.witnesses.add(npc.id);
      this.updateHUD();

      if (!this.state.canFinish()) {
        this.openDialogue({
          speaker: speakerHero.name.toUpperCase() + ':',
          role: speakerHero.role,
          portrait: speakerHero.portrait,
          lines: [
            ...npc.intro,
            `Before we place our final resolution on the legislative record, complete the encounters at Freedmen's School (1) and Courthouse Square (2), and collect at least 2 primary sources (${this.state.docs.size}/3).`
          ]
        });
        return;
      }

      this.openDialogue({
        speaker: speakerHero.name.toUpperCase() + ':',
        role: speakerHero.role,
        portrait: speakerHero.portrait,
        lines: [
          ...npc.intro,
          `You have gathered ${this.state.docs.size}/3 primary sources and heard every side of Louisiana's struggle. Which argument will headline The Louisiana Chronicle?`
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
        lines: [`Remember for your chronicle: ${npc.note}`]
      });
      return;
    }

    this.openDialogue({
      speaker: speakerHero.name.toUpperCase() + ':',
      role: speakerHero.role,
      portrait: speakerHero.portrait,
      lines: [...npc.intro, npc.question],
      choices: npc.choices.map(c => ({
        label: c.label,
        onPick: () => {
          this.state.witnesses.add(npc.id);
          if (c.insight) this.state.insights++;
          SFX.pickup();
          this.updateHUD();
          this.openDialogue({
            speaker: speakerHero.name.toUpperCase() + ':',
            role: `${speakerHero.role}${c.insight ? ' · Sharp Insight!' : ''}`,
            portrait: speakerHero.portrait,
            lines: [c.reply]
          });
        }
      }))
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
    this.renderDialogueStep();
  },

  renderDialogueStep() {
    const d = this.dialogue;
    document.getElementById('dlgText').textContent = d.lines[d.index];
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
          this.dialogue = null;
          document.getElementById('dialogueBox').classList.add('hidden');
          ch.onPick();
        });
        choicesEl.appendChild(b);
      });
    } else {
      d.waitingChoice = false;
      nextBtn.classList.remove('hidden');
    }
  },

  advanceDialogue() {
    if (!this.dialogue) return;
    SFX.talk();
    this.dialogue.index++;
    if (this.dialogue.index >= this.dialogue.lines.length) {
      this.dialogue = null;
      document.getElementById('dialogueBox').classList.add('hidden');
      this.updateStatusCard(HEROES.elijah);
    } else {
      this.renderDialogueStep();
    }
  },

  showEnding(end) {
    this.state.published = true;
    this.modalOpen = true;
    SFX.fanfare();
    document.getElementById('endHeadline').textContent = end.headline;
    document.getElementById('endDek').textContent = end.dek;
    document.getElementById('endOutcome').textContent = end.outcome;
    document.getElementById('endHistory').textContent = end.history;

    const full = this.state.docs.size === 3 && this.state.witnesses.size === 3;
    const rank = full ? 'Master Historian' : 'Reconstruction Correspondent';
    document.getElementById('endStats').innerHTML = `
      <span>Rank: <strong>${rank}</strong></span> ·
      <span>Primary Sources: <strong>${this.state.docs.size}/3</strong></span> ·
      <span>Figures Met: <strong>${this.state.witnesses.size}/3</strong></span> ·
      <span>Sharp Insights: <strong>${this.state.insights}</strong></span>
    `;
    document.getElementById('endingOverlay').classList.remove('hidden');
    this.updateHUD();
  },

  toggleNotebook(force) {
    if (!this.started) return;
    const el = document.getElementById('notebookOverlay');
    const show = force !== undefined ? force : el.classList.contains('hidden');
    el.classList.toggle('hidden', !show);
    this.modalOpen = show;
    if (show) this.renderNotebook();
  },

  renderNotebook() {
    document.getElementById('nbDocs').innerHTML = CHAPTER1.docs.map(d => {
      const got = this.state.docs.has(d.id);
      return `<div class="nb-item ${got ? '' : 'locked'}">
        <b>${got ? '✓ ' + d.title : '🔒 Undiscovered Primary Source'}</b>
        ${got ? `<span>${d.summary}</span><div class="nb-quote">“${d.quote}”</div>` : `<span>Look for a golden scroll in ${CHAPTER1.scenes[d.scene].title}.</span>`}
      </div>`;
    }).join('');

    document.getElementById('nbWitnesses').innerHTML = CHAPTER1.npcs.map(n => {
      const got = this.state.witnesses.has(n.id);
      const h = HEROES[n.heroId];
      const replayBtn = h.video ? `<div><button type="button" class="nb-video-btn" data-vid="${h.id}">▶ Watch Intro Video</button></div>` : '';
      return `<div class="nb-item ${got ? '' : 'locked'}">
        <b>${got ? '✓ ' + h.name : '🔒 ' + h.name} (${h.role})</b>
        <span>${got ? n.note : `Visit ${CHAPTER1.scenes[n.scene].title} to speak with them.`}</span>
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
      qt.textContent = 'Chapter I published! Revisit P. B. S. Pinchback in Location 3 to try another headline.';
    } else if (this.state.canFinish()) {
      qt.textContent = 'Ready for the finale! Travel to 3 · Statehouse Assembly and speak with P. B. S. Pinchback.';
    } else {
      qt.textContent = `Meet Charlotte & Sheridan, collect primary sources (${this.state.docs.size}/3), then visit Pinchback (Location 3).`;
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

    // Anti-stuck safeguard: if player is currently overlapping a blocked tile (e.g. after editing grid), snap to nearest safe tile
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
    if (best && this.started && !this.dialogue && !this.modalOpen) {
      pill.innerHTML = `Press <kbd>E</kbd> · ${best.label}`;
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
   ============================================================ */
const SharecropGame = {
  seasons: [
    { year: 1867, event: "Heavy summer rain damages part of the cotton crop.", mult: 1.55 },
    { year: 1868, event: "A strong harvest — but postwar cotton prices drop 25% at market.", mult: 1.72 },
    { year: 1869, event: "Boll worms and high store charges squeeze every tenant farmer.", mult: 1.48 }
  ],
  loans: [
    { name: "Minimal Rations", cost: 40, yieldBase: 64, desc: "Borrow $40 for basic seed & flour (+40% store interest)." },
    { name: "Standard Seed & Mule", cost: 65, yieldBase: 102, desc: "Borrow $65 for tools & mule rental (+40% store interest)." },
    { name: "Full Acreage Supply", cost: 90, yieldBase: 136, desc: "Borrow $90 for maximum planting (+40% store interest)." }
  ],
  idx: 0,
  cash: 0,
  debt: 0,

  open() {
    this.idx = 0;
    this.cash = 0;
    this.debt = 0;
    Game.modalOpen = true;
    document.getElementById('sharecropOverlay').classList.remove('hidden');
    this.renderPick();
  },

  close() {
    document.getElementById('sharecropOverlay').classList.add('hidden');
    Game.modalOpen = false;
  },

  updateStats() {
    const yr = this.seasons[Math.min(this.idx, 2)].year;
    document.getElementById('scSeason').textContent = `${Math.min(this.idx + 1, 3)} / 3 (${yr})`;
    document.getElementById('scCash').textContent = `$${this.cash}`;
    document.getElementById('scDebt').textContent = `$${this.debt}`;
  },

  renderPick() {
    this.updateStats();
    const s = this.seasons[this.idx];
    document.getElementById('scStage').innerHTML = `
      <p style="font-weight:700;margin:0 0 8px;color:#1a365d">Spring ${s.year}: Choose your supply loan from the landlord's store:</p>
      <div class="sc-options">
        ${this.loans.map((l, i) => `
          <button type="button" class="sc-opt" data-loan="${i}">
            <b>${l.name} ($${l.cost})</b>
            <small>${l.desc}</small>
          </button>`).join('')}
      </div>`;
    document.querySelectorAll('.sc-opt').forEach(btn => {
      btn.addEventListener('click', () => this.runHarvest(this.loans[+btn.dataset.loan]));
    });
  },

  runHarvest(loan) {
    const s = this.seasons[this.idx];
    const gross = Math.round(loan.yieldBase * s.mult);
    const landlordShare = Math.round(gross * 0.5);
    const farmerShare = gross - landlordShare;
    const owedWithInterest = Math.round(loan.cost * 1.4) + this.debt;
    const net = farmerShare - owedWithInterest;

    if (net >= 0) {
      this.cash += net;
      this.debt = 0;
    } else {
      this.debt = Math.abs(net);
    }

    SFX.talk();
    this.idx++;
    this.updateStats();

    const done = this.idx >= this.seasons.length;
    document.getElementById('scStage').innerHTML = `
      <div class="sc-result-box">
        <b>Autumn ${s.year} Harvest:</b> ${s.event}
        <div class="sc-calc">
          <div>Total Cotton Value: <strong>$${gross}</strong></div>
          <div>Landlord's 50% Share: <strong>-$${landlordShare}</strong></div>
          <div>Your 50% Share: <strong>+$${farmerShare}</strong></div>
          <div>Store Loan + 40% Interest + Prior Debt: <strong>-$${owedWithInterest}</strong></div>
        </div>
        <p style="margin:8px 0 0"><strong>Season Result:</strong> ${net >= 0
          ? `You cleared $${net} — barely enough for winter.`
          : `You fell $${Math.abs(net)} deeper into debt to the landlord's store, binding you to work the same land next year.`}</p>
      </div>
      ${done ? `
        <div class="paper-history-box">
          <strong>Historical Takeaway (HIST 1302 · Module 1)</strong>
          <p>Without land redistribution ("40 acres and a mule" was revoked), high merchant interest and falling cotton prices trapped millions of Black and poor white sharecroppers in permanent debt peonage across the New South.</p>
        </div>
        <div style="display:flex;gap:10px;justify-content:flex-end">
          <button type="button" class="btn btn-ghost btn-sm" id="scReplay">Try Again</button>
          <button type="button" class="btn btn-gold btn-sm" id="scFinish">Return to Investigation (+120 XP) →</button>
        </div>`
      : `<div style="display:flex;justify-content:flex-end"><button type="button" class="btn btn-navy btn-sm" id="scNext">Next Planting Season (${this.seasons[this.idx].year}) →</button></div>`}`;

    if (done) {
      if (!Game.state.sharecropDone) {
        Game.state.sharecropDone = true;
        Game.addXP(120);
        SFX.fanfare();
      }
      document.getElementById('scReplay').addEventListener('click', () => this.open());
      document.getElementById('scFinish').addEventListener('click', () => this.close());
    } else {
      document.getElementById('scNext').addEventListener('click', () => this.renderPick());
    }
  }
};
