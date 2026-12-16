/* ============================================================
   HD-2D WORLD RENDERER — Illustrated Scenes + 4x4 Sprite Sheets
   ============================================================ */

const DIR_ROW = { down: 0, up: 1, left: 2, right: 3 };
const WALK_CYCLE = [1, 2, 3, 2];

const World = {
  sceneImgs: {},
  spriteImgs: {},
  overlayImgs: {},

  preload() {
    Object.values(CHAPTER1.scenes).forEach(s => {
      const img = new Image();
      img.src = s.bg;
      this.sceneImgs[s.id] = img;
      (s.overlays || []).forEach(ov => {
        if (!this.overlayImgs[ov.src]) {
          const oimg = new Image();
          oimg.src = ov.src;
          this.overlayImgs[ov.src] = oimg;
        }
      });
    });
    Object.values(HEROES).forEach(h => {
      const img = new Image();
      img.src = h.sprite;
      this.spriteImgs[h.id] = img;
    });
  },

  draw(ctx, time, state) {
    const bg = this.sceneImgs[state.scene];

    // 1. Illustrated HD-2D Scene Background
    if (bg && bg.complete && bg.naturalWidth > 0) {
      ctx.drawImage(bg, 0, 0, ctx.canvas.width, ctx.canvas.height);
    } else {
      ctx.fillStyle = '#1d2d44';
      ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    }

    // 2. Glowing entrance / exit floor portals
    this.drawPortals(ctx, time, state);

    // 3. Click-to-walk ground marker
    if (state.target && !state.editorMode) {
      const pulse = 9 + Math.sin(time * 0.01) * 3;
      ctx.strokeStyle = 'rgba(241, 204, 122, 0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(state.target.x, state.target.y, pulse, pulse * 0.52, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 4. Collectible Primary Source scrolls in this scene
    CHAPTER1.docs.filter(d => d.scene === state.scene && !state.docs.has(d.id)).forEach(doc => {
      this.drawScroll(ctx, doc.x, doc.y, time);
    });

    // 5. Depth-sorted characters & foreground Y-sorted overlays (flags, lamps, canopies)
    const scene = CHAPTER1.scenes[state.scene];
    const sceneHeroId = scene.heroId;
    const entities = [
      ...CHAPTER1.npcs.filter(n => n.scene === state.scene).map(n => ({ type: 'npc', data: n, x: n.x, y: n.y })),
      { type: 'player', heroId: sceneHeroId, x: state.player.x, y: state.player.y },
      ...(scene.overlays || []).map(ov => ({ type: 'overlay', data: ov, y: ov.sortY }))
    ].sort((a, b) => a.y - b.y);

    entities.forEach(ent => {
      if (ent.type === 'npc') this.drawNPC(ctx, ent.data, time, state);
      else if (ent.type === 'overlay') this.drawOverlay(ctx, ent.data);
      else this.drawPlayer(ctx, ent.heroId, state.player, time);
    });

    // 6. Visual Tile Grid Editor Overlay (when Edit Grid mode is active)
    if (state.editorMode) {
      this.drawEditorGrid(ctx, state);
    }
  },

  drawPortals(ctx, time, state) {
    const grid = Game.getGrid(state.scene);
    const scene = CHAPTER1.scenes[state.scene];
    const pulse = 0.45 + Math.sin(time * 0.006) * 0.22;
    let nextCenter = null, nextCount = 0;
    let prevCenter = null, prevCount = 0;

    for (let r = 0; r < GRID_ROWS; r++) {
      for (let c = 0; c < GRID_COLS; c++) {
        const ch = grid[r][c];
        if (ch !== '>' && ch !== '<') continue;
        const x = c * GRID_TILE, y = r * GRID_TILE;
        const isNext = ch === '>';
        ctx.fillStyle = isNext ? `rgba(241, 204, 122, ${pulse})` : `rgba(105, 192, 255, ${pulse})`;
        ctx.fillRect(x + 2, y + 2, GRID_TILE - 4, GRID_TILE - 4);
        ctx.strokeStyle = isNext ? '#f1cc7a' : '#69c0ff';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x + 2, y + 2, GRID_TILE - 4, GRID_TILE - 4);
        ctx.fillStyle = '#fffdf8';
        ctx.font = 'bold 14px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(isNext ? '→' : '←', x + GRID_TILE / 2, y + 21);
        ctx.textAlign = 'left';

        if (isNext) {
          nextCenter = nextCenter ? [nextCenter[0] + x + 16, nextCenter[1] + y] : [x + 16, y];
          nextCount++;
        } else {
          prevCenter = prevCenter ? [prevCenter[0] + x + 16, prevCenter[1] + y] : [x + 16, y];
          prevCount++;
        }
      }
    }

    const drawLabel = (cx, cy, text, border) => {
      if (!text) return;
      ctx.font = 'bold 11px Inter, sans-serif';
      const w = ctx.measureText(text).width + 14;
      const x = Math.max(8, Math.min(ctx.canvas.width - w - 8, cx - w / 2));
      const y = Math.max(8, cy - 22);
      ctx.fillStyle = 'rgba(13, 27, 48, 0.88)';
      ctx.fillRect(x, y, w, 19);
      ctx.strokeStyle = border;
      ctx.lineWidth = 1.2;
      ctx.strokeRect(x, y, w, 19);
      ctx.fillStyle = '#fffdf8';
      ctx.textAlign = 'center';
      ctx.fillText(text, x + w / 2, y + 13);
      ctx.textAlign = 'left';
    };

    if (nextCount && scene.nextLabel) drawLabel(nextCenter[0] / nextCount, nextCenter[1] / nextCount, scene.nextLabel, '#f1cc7a');
    if (prevCount && scene.prevLabel) drawLabel(prevCenter[0] / prevCount, prevCenter[1] / prevCount, scene.prevLabel, '#69c0ff');
  },

  drawEditorGrid(ctx, state) {
    const grid = Game.getGrid(state.scene);
    for (let r = 0; r < GRID_ROWS; r++) {
      for (let c = 0; c < GRID_COLS; c++) {
        const ch = grid[r][c];
        const x = c * GRID_TILE, y = r * GRID_TILE;
        if (ch === '.') ctx.fillStyle = 'rgba(68, 199, 123, 0.24)';
        else if (ch === '#') ctx.fillStyle = 'rgba(210, 62, 52, 0.30)';
        else if (ch === '>') ctx.fillStyle = 'rgba(241, 204, 122, 0.55)';
        else if (ch === '<') ctx.fillStyle = 'rgba(105, 192, 255, 0.55)';
        ctx.fillRect(x, y, GRID_TILE, GRID_TILE);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
        ctx.lineWidth = 1;
        ctx.strokeRect(x, y, GRID_TILE, GRID_TILE);
      }
    }
  },

  drawOverlay(ctx, ov) {
    const img = this.overlayImgs[ov.src];
    if (!img || !img.complete || img.naturalWidth === 0) return;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(img, ov.x, ov.y, ov.w, ov.h);
  },

  drawSprite(ctx, heroId, cx, cy, dir, frameCol, scale = 0.62) {
    const img = this.spriteImgs[heroId];
    // Soft ground contact shadow
    ctx.fillStyle = 'rgba(15, 20, 30, 0.34)';
    ctx.beginPath();
    ctx.ellipse(cx, cy, 17, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    if (!img || !img.complete || img.naturalWidth === 0) return;

    const fw = 128, fh = 128;
    const row = DIR_ROW[dir] ?? 0;
    const sx = frameCol * fw;
    const sy = row * fh;
    const dw = Math.round(fw * scale);
    const dh = Math.round(fh * scale);

    // Bottom-align sprite feet right at (cx, cy)
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(img, sx, sy, fw, fh, Math.round(cx - dw / 2), Math.round(cy - dh + 6), dw, dh);
  },

  drawPlayer(ctx, heroId, p, time) {
    const frame = p.moving ? WALK_CYCLE[Math.floor(time / 140) % WALK_CYCLE.length] : 0;
    this.drawSprite(ctx, heroId, Math.round(p.x), Math.round(p.y), p.dir, frame, 0.64);
  },

  drawNPC(ctx, npc, time, state) {
    const met = state.witnesses.has(npc.id);
    const readyFinale = npc.isFinale && state.canFinish();

    // Face toward the player when nearby
    const dx = state.player.x - npc.x;
    const dy = state.player.y - npc.y;
    let dir = 'down';
    if (Math.hypot(dx, dy) < 120) {
      if (Math.abs(dx) > Math.abs(dy)) dir = dx < 0 ? 'left' : 'right';
      else dir = dy < 0 ? 'up' : 'down';
    }

    this.drawSprite(ctx, npc.heroId, npc.x, npc.y, dir, 0, 0.64);

    // Classic JRPG pixel speech bubble (! / ★ / ✓)
    const bob = Math.sin(time * 0.005 + npc.x) * 2.5;
    if (npc.isFinale) {
      this.drawSpeechBubble(ctx, npc.x, npc.y - 82 + bob, readyFinale ? '★' : '!', readyFinale ? '#d9a441' : '#1a365d');
    } else if (!met) {
      this.drawSpeechBubble(ctx, npc.x, npc.y - 82 + bob, '!', '#b4451f');
    } else {
      this.drawSpeechBubble(ctx, npc.x, npc.y - 82 + bob, '✓', '#2f7d4f');
    }
  },

  drawScroll(ctx, cx, cy, time) {
    const bob = Math.sin(time * 0.005) * 3.5;

    ctx.fillStyle = 'rgba(241, 204, 122, 0.36)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 4, 17 + Math.sin(time * 0.005) * 2.5, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    const x = cx - 10, y = cy - 18 + bob;
    ctx.fillStyle = '#fff5d6';
    ctx.fillRect(x, y, 20, 22);
    ctx.strokeStyle = '#3b2414';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, 20, 22);

    ctx.fillStyle = '#d9a441';
    ctx.fillRect(x - 3, y - 2, 26, 4);
    ctx.fillRect(x - 3, y + 20, 26, 4);
    ctx.strokeStyle = '#3b2414';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(x - 3, y - 2, 26, 4);
    ctx.strokeRect(x - 3, y + 20, 26, 4);

    ctx.fillStyle = '#5c4632';
    ctx.fillRect(x + 4, y + 7, 12, 2);
    ctx.fillRect(x + 4, y + 12, 9, 2);
    ctx.fillRect(x + 4, y + 16, 11, 2);
  },

  drawSpeechBubble(ctx, cx, cy, symbol, color) {
    const w = 24, h = 21;
    const x = cx - w / 2, y = cy - h / 2;
    ctx.fillStyle = '#fffdf8';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#231c17';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, h);

    ctx.fillStyle = '#fffdf8';
    ctx.beginPath();
    ctx.moveTo(cx - 4, y + h);
    ctx.lineTo(cx + 4, y + h);
    ctx.lineTo(cx, y + h + 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = color;
    ctx.font = 'bold 13px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(symbol, cx, y + 15);
    ctx.textAlign = 'left';
  }
};
