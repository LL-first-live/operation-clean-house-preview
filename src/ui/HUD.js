export class HUD {
  constructor() {
    this.elHud = document.getElementById('hud');
    this.elMenu = document.getElementById('menu-screen');
    this.elPause = document.getElementById('pause-screen');
    this.elGameOver = document.getElementById('gameover-screen');

    this.elDmgVignette = document.getElementById('fx-damage-vignette');
    this.elBtVignette = document.getElementById('fx-bullettime-vignette');
    this.elKillFlash = document.getElementById('fx-kill-flash');
    this.elDmgIndicator = document.getElementById('fx-damage-indicator');
    this.elFlashbang = document.getElementById('fx-flashbang');

    this.elZoneLabel = document.getElementById('hud-zone-label');
    this.elHostilesStat = document.getElementById('hud-hostiles-stat');
    this.elCompass = document.getElementById('hud-compass');

    this.elBannerBox = document.getElementById('banner-box');
    this.elBannerSub = document.getElementById('banner-sub');
    this.elBannerTitle = document.getElementById('banner-title');

    this.elCrosshair = document.getElementById('crosshair');
    this.elHitmarker = document.getElementById('hitmarker');
    this.elReloadRing = document.getElementById('reload-ring');
    this.elReloadText = document.getElementById('reload-text');
    this.elReloadFill = document.getElementById('reload-fill');
    this.elScoreFeed = document.getElementById('cod-score-feed');

    this.elPlateSegs = [
      document.getElementById('plate-seg-1'),
      document.getElementById('plate-seg-2'),
      document.getElementById('plate-seg-3'),
    ];
    this.elValPlates = document.getElementById('val-plates');
    this.elBarHp = document.getElementById('bar-hp');
    this.elValHp = document.getElementById('val-hp');
    this.elStance = document.getElementById('hud-stance');

    this.elWpnName = document.getElementById('hud-weapon-name');
    this.elWpnType = document.getElementById('hud-weapon-type');
    this.elFireMode = document.getElementById('hud-firemode');
    this.elMag = document.getElementById('hud-mag');
    this.elReserve = document.getElementById('hud-reserve');
    this.elGrenades = document.getElementById('hud-grenades');
    this.elPillLight = document.getElementById('pill-light');
    this.elPillNvg = document.getElementById('pill-nvg');
    this.elSlots = Array.from(document.querySelectorAll('#hud-weapon-slots .slot'));

    this.elKillfeed = document.getElementById('killfeed');
    this.elRadioComms = document.getElementById('radio-comms');
    this.elRcCaller = document.getElementById('rc-caller');
    this.elRcMsg = document.getElementById('rc-msg');
    this.elObjPanel = document.getElementById('cqb-objectives');
    this.elObjWhisper = document.getElementById('obj-whisper');
    this.elObjWhisperText = document.getElementById('obj-whisper-text');
    this.elObjIedTimer = document.getElementById('obj-ied-timer');
    this.elEpilogue = document.getElementById('epilogue-overlay');
    this.elEpilogueLine = document.getElementById('epilogue-line');
    this.briefingOpen = false;
    this.elNvgOverlay = document.getElementById('nvg-overlay');
    this.elInteract = document.getElementById('interact-prompt');
    this.elFps = document.getElementById('fps-counter');
    this._lastFpsText = '';

    this.radioTimer = 0;
    this.flashbangAlpha = 0;
    this.hitmarkerTimer = 0;
    this.dmgFlashTimer = 0;
    this.dmgIndTimer = 0;
    this.killFlashTimer = 0;
    this.bannerTimer = 0;
  }

  updateFps(fps, drsScale = 1.0) {
    if (!this.elFps) return;
    const tag = drsScale < 0.99 ? ` DRS ${Math.round(drsScale * 100)}%` : '';
    const txt = `${fps} FPS${tag}`;
    if (txt !== this._lastFpsText) {
      this._lastFpsText = txt;
      this.elFps.textContent = txt;
      this.elFps.classList.toggle('fps-warn', fps < 50);
    }
  }

  setInteractPrompt(text) {
    if (!text) {
      this.elInteract.classList.add('hidden');
    } else {
      this.elInteract.textContent = text;
      this.elInteract.classList.remove('hidden');
    }
  }

  triggerFlashbangScreen(strength = 0.72) {
    this.flashbangAlpha = Math.max(this.flashbangAlpha, strength);
  }

  toggleBriefing(forceState = null) {
    this.briefingOpen = forceState !== null ? forceState : !this.briefingOpen;
    if (this.elObjPanel) this.elObjPanel.classList.toggle('open', this.briefingOpen);
  }

  setActiveObjectiveWhisper(text, warn = false) {
    if (this.elObjWhisperText && this.elObjWhisperText.textContent !== text) {
      this.elObjWhisperText.textContent = text;
    }
    if (this.elObjWhisper) this.elObjWhisper.classList.toggle('warn', !!warn);
  }

  setIedCountdown(secondsLeft) {
    if (!this.elObjIedTimer) return;
    if (secondsLeft === null || secondsLeft <= 0) {
      this.elObjIedTimer.classList.add('hidden');
      return;
    }
    const s = Math.ceil(secondsLeft);
    const mm = String(Math.floor(s / 60)).padStart(2, '0');
    const ss = String(s % 60).padStart(2, '0');
    this.elObjIedTimer.textContent = `IED ${mm}:${ss}`;
    this.elObjIedTimer.classList.remove('hidden');
  }

  updateCqbObjectives(powerCut, f1, f2, f3, intelDone, iedDone = false, b1 = 0, extras = {}) {
    const { clue1Found = false, hostageRescued = false, hostageLost = false, iedExploded = false } = extras;
    const sp = document.getElementById('obj-power');
    const sc1 = document.getElementById('obj-clue1');
    const sb1 = document.getElementById('obj-b1');
    const s1 = document.getElementById('obj-f1');
    const s2 = document.getElementById('obj-f2');
    const s3 = document.getElementById('obj-f3');
    const sh = document.getElementById('obj-hostage');
    const si = document.getElementById('obj-intel');
    const sied = document.getElementById('obj-ied');
    const b1Cnt = document.getElementById('obj-b1-cnt');
    if (b1Cnt) b1Cnt.textContent = `${b1}`;
    document.getElementById('obj-f1-cnt').textContent = `${f1}`;
    document.getElementById('obj-f2-cnt').textContent = `${f2}`;
    document.getElementById('obj-f3-cnt').textContent = `${f3}`;
    if (sp) sp.classList.toggle('done', powerCut);
    if (sc1) sc1.classList.toggle('done', clue1Found);
    if (sb1) sb1.classList.toggle('done', b1 === 0);
    if (sied) {
      sied.classList.toggle('done', iedDone);
      sied.classList.toggle('failed', iedExploded && !iedDone);
    }
    if (sh) {
      sh.classList.toggle('done', hostageRescued);
      sh.classList.toggle('failed', hostageLost);
    }
    s1.classList.toggle('done', f1 === 0);
    s2.classList.toggle('done', f2 === 0);
    s3.classList.toggle('done', f3 === 0);
    si.classList.toggle('done', intelDone);
  }

  showRadioComms(caller, msg, duration = 4.0) {
    this.elRcCaller.textContent = caller;
    this.elRcMsg.textContent = msg;
    this.elRadioComms.classList.remove('hidden');
    this.radioTimer = duration;
  }

  setNvgOverlay(active) {
    this.elNvgOverlay.classList.toggle('hidden', !active);
  }

  showEpilogue(line, visible = true) {
    if (!this.elEpilogue) return;
    this.elEpilogue.classList.toggle('hidden', !visible);
    if (this.elEpilogueLine && line !== null) this.elEpilogueLine.textContent = line;
  }

  showScreen(state) {
    this.elMenu.classList.toggle('hidden', state !== 'MENU');
    this.elPause.classList.toggle('hidden', state !== 'PAUSED');
    this.elGameOver.classList.toggle('hidden', state !== 'GAMEOVER');
    this.elHud.classList.toggle('hidden', state !== 'PLAYING');
    if (state !== 'EPILOGUE' && this.elEpilogue) {
      this.elEpilogue.classList.add('hidden');
    }
    if (state !== 'PLAYING') {
      this.elNvgOverlay.classList.add('hidden');
    }
  }

  showHitmarker(isCrit = false, isKill = false) {
    this.elHitmarker.classList.remove('crit', 'kill', 'show');
    void this.elHitmarker.offsetWidth;
    if (isKill) {
      this.elHitmarker.classList.add('kill');
      this.killFlashTimer = 0.14;
    } else if (isCrit) {
      this.elHitmarker.classList.add('crit');
    }
    this.elHitmarker.classList.add('show');
    this.hitmarkerTimer = isKill ? 0.22 : 0.12;
  }

  // Subtle diegetic tactical confirmation tag (NO yellow arcade score popups!)
  pushTacticalNote(text, isHighlight = false) {
    const el = document.createElement('div');
    el.className = `score-pop${isHighlight ? ' crit' : ''}`;
    el.textContent = text;
    this.elScoreFeed.prepend(el);
    while (this.elScoreFeed.children.length > 3) this.elScoreFeed.lastChild.remove();
    setTimeout(() => {
      if (el.parentNode) el.remove();
    }, 1350);
  }

  showDamageFlash(angleDeg) {
    this.dmgFlashTimer = 0.36;
    this.dmgIndTimer = 0.72;
    this.elDmgIndicator.style.transform = `rotate(${angleDeg}deg)`;
    this.elDmgIndicator.style.opacity = '1';
  }

  showBanner(title, sub = 'TACTICAL UPDATE', duration = 2.6) {
    this.elBannerTitle.textContent = title;
    this.elBannerSub.textContent = sub;
    this.elBannerBox.classList.remove('hidden');
    this.bannerTimer = duration;
  }

  pushKillfeed(sourceLabel, enemyName, isHeadshot, isWallbang = false) {
    const item = document.createElement('div');
    item.className = `kf-item${isHeadshot ? ' headshot' : ''}`;
    const tag = isWallbang ? '穿门击毙' : isHeadshot ? '⊕ 精准爆头' : '确认击毙';
    item.innerHTML = `
      <span class="kf-wpn">${sourceLabel}</span>
      <span class="kf-tag">${tag}</span>
      <span>${enemyName}</span>
    `;
    this.elKillfeed.prepend(item);
    while (this.elKillfeed.children.length > 4) this.elKillfeed.lastChild.remove();
    setTimeout(() => {
      if (item.parentNode) item.remove();
    }, 4200);
  }

  clearKillfeed() {
    this.elKillfeed.innerHTML = '';
    this.elScoreFeed.innerHTML = '';
  }

  showAfterActionReport({ title, subtitle, grade, narrative = '', badges = [], elapsedSec, kills, totalHostiles, hsRate, accRate, wallbangs, darkText }) {
    const mm = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
    const ss = String(Math.floor(elapsedSec % 60)).padStart(2, '0');
    document.getElementById('aar-title').textContent = title;
    document.getElementById('aar-subtitle').textContent = subtitle;
    document.getElementById('aar-grade').textContent = grade;
    const narEl = document.getElementById('aar-narrative');
    if (narEl) narEl.textContent = narrative;
    const badgeEl = document.getElementById('aar-badges');
    if (badgeEl) {
      badgeEl.innerHTML = badges
        .map((b) => `<span class="aar-badge ${b.status}">${b.label}</span>`)
        .join('');
    }
    document.getElementById('stat-time').textContent = `${mm}:${ss}`;
    document.getElementById('stat-kills').textContent = `${kills} / ${totalHostiles}`;
    document.getElementById('stat-hs').textContent = `${hsRate}%`;
    document.getElementById('stat-acc').textContent = `${accRate}%`;
    document.getElementById('stat-wallbang').textContent = `${wallbangs}`;
    document.getElementById('stat-dark').textContent = darkText;
    this.showScreen('GAMEOVER');
  }

  update(dt, {
    remainingEnemies,
    player,
    weapon,
    weaponState,
    weaponIndex,
    grenades,
    flashlightOn,
    nvgActive,
    isReloading,
    reloadFrac,
    activeTask = null,
    isADS,
    crosshairSpread,
  }) {
    if (this.hitmarkerTimer > 0) {
      this.hitmarkerTimer -= dt;
      if (this.hitmarkerTimer <= 0) this.elHitmarker.classList.remove('show');
    }
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.elBannerBox.classList.add('hidden');
    }
    if (this.radioTimer > 0) {
      this.radioTimer -= dt;
      if (this.radioTimer <= 0) this.elRadioComms.classList.add('hidden');
    }
    if (this.flashbangAlpha > 0) {
      this.flashbangAlpha = Math.max(0, this.flashbangAlpha - dt * 0.9);
      this.elFlashbang.style.opacity = `${this.flashbangAlpha}`;
    } else {
      this.elFlashbang.style.opacity = '0';
    }
    if (this.dmgFlashTimer > 0) this.dmgFlashTimer = Math.max(0, this.dmgFlashTimer - dt);
    if (this.killFlashTimer > 0) {
      this.killFlashTimer = Math.max(0, this.killFlashTimer - dt);
      this.elKillFlash.style.opacity = `${this.killFlashTimer * 3.5}`;
    } else {
      this.elKillFlash.style.opacity = '0';
    }
    if (this.dmgIndTimer > 0) {
      this.dmgIndTimer = Math.max(0, this.dmgIndTimer - dt);
      this.elDmgIndicator.style.opacity = `${Math.min(1, this.dmgIndTimer * 1.6)}`;
    }

    const lowHpFactor = player.health < 35 ? (35 - player.health) / 35 : 0;
    const pulse = lowHpFactor > 0 ? 0.25 + Math.sin(performance.now() * 0.009) * 0.14 : 0;
    this.elDmgVignette.style.opacity = `${Math.min(0.88, Math.max(this.dmgFlashTimer * 2.0, lowHpFactor * 0.62 + pulse))}`;
    this.elBtVignette.style.opacity = player.bulletTimeActive || player.breachSlowMoTimer > 0 ? '1' : '0';

    // Hide hipfire crosshair smoothly when aiming down holographic sight!
    this.elCrosshair.style.opacity = isADS ? '0' : '0.88';
    this.elCrosshair.style.setProperty('--gap', `${Math.round(5 + crosshairSpread * 22)}px`);

    // Explicit Task Progress Bar (no ambiguous overloaded progress values!)
    const plating = player.plateTimer > 0;
    const task = activeTask || (
      plating
        ? { id: 'PLATING', label: '插入陶瓷防弹板 // PLATING', progress: 1 - player.plateTimer / 0.95 }
        : isReloading
        ? { id: 'RELOAD', label: '战术换弹 // RELOADING', progress: reloadFrac }
        : null
    );
    this.elReloadRing.classList.toggle('hidden', !task);
    if (task) {
      this.elReloadText.textContent = task.label;
      this.elReloadFill.style.width = `${Math.min(100, Math.max(0, Math.round(task.progress * 100)))}%`;
    }

    // Current Floor / Zone Telemetry (compact single-line labels)
    const zoneLabel =
      player.position.y < -1.2
        ? 'B1 地下酒窖'
        : player.position.y > 5.5 && player.position.z < -12.8
        ? '3F 暴雨天台'
        : player.position.y > 5.5
        ? '3F 指挥室'
        : player.position.y > 2.2
        ? '2F 卧室与工坊'
        : player.position.z > 4.1
        ? '卡姆登雨巷'
        : '1F 客厅与厨房';
    this.elZoneLabel.textContent = zoneLabel;
    this.elHostilesStat.textContent = remainingEnemies > 0 ? `残余 ${String(remainingEnemies).padStart(2, '0')}` : '全楼净空';

    // Compass
    let deg = ((-player.yaw * 180) / Math.PI) % 360;
    if (deg < 0) deg += 360;
    const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    this.elCompass.textContent = `${dirs[Math.round(deg / 45) % 8]} ${String(Math.round(deg)).padStart(3, '0')}°`;

    // 3-Segment Ceramic Armor Bar mapped smoothly across lethal maxArmor = 100
    for (let i = 0; i < 3; i++) {
      const segVal = Math.max(0, Math.min(33.34, player.armor - i * 33.34));
      this.elPlateSegs[i].style.width = `${(segVal / 33.34) * 100}%`;
    }
    this.elValPlates.textContent = `×${player.armorPlates}`;

    const hpPct = Math.max(0, Math.round((player.health / player.maxHealth) * 100));
    this.elBarHp.style.width = `${hpPct}%`;
    this.elBarHp.classList.toggle('low', player.health < 35);
    this.elValHp.textContent = `${Math.ceil(player.health)}`;

    const stanceLabel = player.plateTimer > 0
      ? '插入防弹甲板'
      : player.steadyAim
      ? '屏息稳枪'
      : player.quietStep
      ? '低姿缓步'
      : player.isMounted
      ? '倚墙架枪'
      : player.wallProximity > 0.55
      ? '压缩持枪'
      : player.isSliding
      ? '战术滑铲'
      : player.isSprinting
      ? '战术突进'
      : Math.abs(player.leanAmount) > 0.3
      ? player.leanAmount < 0
        ? '左侧探头架枪'
        : '右侧探头架枪'
      : player.isCrouching
      ? '静步低姿潜行'
      : '战术持枪';
    this.elStance.textContent = `姿态: ${stanceLabel}`;

    // Weapon & Active Gear Pills
    this.elWpnName.textContent = weapon.name;
    this.elWpnType.textContent = weapon.type;
    this.elFireMode.textContent = weapon.fireMode;
    this.elMag.textContent = `${weaponState.mag}`;
    this.elMag.classList.toggle('low', weaponState.mag <= Math.ceil(weapon.magSize * 0.25));
    this.elReserve.textContent = `${weaponState.reserve}`;
    this.elGrenades.textContent = `${grenades}`;
    this.elPillLight.classList.toggle('gear-on', flashlightOn);
    this.elPillNvg.classList.toggle('gear-on', nvgActive);
    this.elSlots.forEach((slotEl, idx) => slotEl.classList.toggle('active', idx === weaponIndex));
  }
}
