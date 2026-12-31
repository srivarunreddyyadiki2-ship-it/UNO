class SettingsPage {
  constructor() {
    this.musicEnabled = document.getElementById('musicEnabled');
    this.musicVolume = document.getElementById('musicVolume');
    this.musicVolumeVal = document.getElementById('musicVolumeVal');
    this.sfxEnabled = document.getElementById('sfxEnabled');
    this.sfxVolume = document.getElementById('sfxVolume');
    this.sfxVolumeVal = document.getElementById('sfxVolumeVal');
    this.masterVolume = document.getElementById('masterVolume');
    this.masterVolumeVal = document.getElementById('masterVolumeVal');
    this.themeDark = document.getElementById('themeDark');
    this.themeBright = document.getElementById('themeBright');
    this.animations = document.getElementById('animations');
    this.cardAnimations = document.getElementById('cardAnimations');
    this.notificationSounds = document.getElementById('notificationSounds');
    this.btnReset = document.getElementById('btnReset');
    this.btnSave = document.getElementById('btnSave');
    this.btnTestSound = document.getElementById('btnTestSound');
    this.btnBack = document.getElementById('btnBackHome');
    this.status = document.getElementById('settingsStatus');
    this.init();
  }

  init() {
    const s = getSettings();
    this.applyToControls(s);
    this.bindEvents();
    this.applyThemeUI(s.theme);
    try { applyTheme(s); applyAnimations(s); } catch (e) {}
    if (this.btnBack) this.btnBack.addEventListener('click', () => { window.location.href = '/index.html'; });
  }

  applyToControls(s) {
    if (this.musicEnabled) this.musicEnabled.checked = !!s.musicEnabled;
    if (this.musicVolume) { this.musicVolume.value = s.musicVolume; this.updateVal(this.musicVolumeVal, s.musicVolume); }
    if (this.sfxEnabled) this.sfxEnabled.checked = !!s.sfxEnabled;
    if (this.sfxVolume) { this.sfxVolume.value = s.sfxVolume; this.updateVal(this.sfxVolumeVal, s.sfxVolume); }
    if (this.masterVolume) { this.masterVolume.value = s.masterVolume; this.updateVal(this.masterVolumeVal, s.masterVolume); }
    if (this.animations) this.animations.checked = !!s.animations;
    if (this.cardAnimations) this.cardAnimations.checked = !!s.cardAnimations;
    if (this.notificationSounds) this.notificationSounds.checked = !!s.notificationSounds;
  }

  bindEvents() {
    const liveApply = () => this.collectAndApply();
    if (this.musicEnabled) this.musicEnabled.addEventListener('change', liveApply);
    if (this.musicVolume) this.musicVolume.addEventListener('input', () => { this.updateVal(this.musicVolumeVal, this.musicVolume.value); liveApply(); });
    if (this.sfxEnabled) this.sfxEnabled.addEventListener('change', liveApply);
    if (this.sfxVolume) this.sfxVolume.addEventListener('input', () => { this.updateVal(this.sfxVolumeVal, this.sfxVolume.value); liveApply(); });
    if (this.masterVolume) this.masterVolume.addEventListener('input', () => { this.updateVal(this.masterVolumeVal, this.masterVolume.value); liveApply(); });
    if (this.animations) this.animations.addEventListener('change', liveApply);
    if (this.cardAnimations) this.cardAnimations.addEventListener('change', liveApply);
    if (this.notificationSounds) this.notificationSounds.addEventListener('change', liveApply);

    if (this.themeDark) this.themeDark.addEventListener('click', () => { this.setTheme('dark'); });
    if (this.themeBright) this.themeBright.addEventListener('click', () => { this.setTheme('bright'); });

    if (this.btnReset) this.btnReset.addEventListener('click', () => {
      const s = resetSettings();
      this.applyToControls(s);
      this.applyThemeUI(s.theme);
      try { applyTheme(s); applyAnimations(s); } catch (e) {}
      if (typeof unoMusic !== 'undefined') { unoMusic.refreshSettings(); unoMusic.applyVolume(); }
      this.setStatus('Settings reset to default.');
    });
    if (this.btnSave) this.btnSave.addEventListener('click', () => {
      this.collectAndApply(true);
      this.setStatus('Settings saved.');
    });
    if (this.btnTestSound) this.btnTestSound.addEventListener('click', () => this.testSound());
  }

  collect() {
    return {
      musicEnabled: !!(this.musicEnabled && this.musicEnabled.checked),
      musicVolume: this.musicVolume ? Number(this.musicVolume.value) : 40,
      sfxEnabled: !!(this.sfxEnabled && this.sfxEnabled.checked),
      sfxVolume: this.sfxVolume ? Number(this.sfxVolume.value) : 70,
      masterVolume: this.masterVolume ? Number(this.masterVolume.value) : 80,
      theme: (this.themeBright && this.themeBright.classList.contains('selected')) ? 'bright' : 'dark',
      animations: !!(this.animations && this.animations.checked),
      cardAnimations: !!(this.cardAnimations && this.cardAnimations.checked),
      notificationSounds: !!(this.notificationSounds && this.notificationSounds.checked)
    };
  }

  collectAndApply(showMsg) {
    const s = saveSettings(this.collect());
    try { applyTheme(s); applyAnimations(s); } catch (e) {}
    this.applyThemeUI(s.theme);
    if (typeof unoMusic !== 'undefined') { unoMusic.refreshSettings(); unoMusic.applyVolume(); }
    if (showMsg) this.setStatus('Settings applied and saved.');
  }

  setTheme(theme) {
    const s = getSettings();
    s.theme = theme;
    saveSettings(s);
    this.applyThemeUI(theme);
    try { applyTheme(s); applyAnimations(s); } catch (e) {}
    if (typeof unoMusic !== 'undefined') { unoMusic.refreshSettings(); unoMusic.applyVolume(); }
  }

  applyThemeUI(theme) {
    if (this.themeDark) this.themeDark.classList.toggle('selected', theme === 'dark');
    if (this.themeBright) this.themeBright.classList.toggle('selected', theme === 'bright');
  }

  updateVal(el, v) {
    if (el) el.textContent = String(v);
  }

  setStatus(msg) {
    if (this.status) {
      this.status.textContent = msg;
      clearTimeout(this._st);
      this._st = setTimeout(() => { if (this.status) this.status.textContent = ''; }, 2500);
    }
  }

  testSound() {
    // Play a quick test tone respecting current settings.
    const s = this.collect();
    saveSettings(s);
    try { applyTheme(s); applyAnimations(s); } catch (e) {}
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) { this.setStatus('Audio not supported.'); return; }
    const ctx = new Ctx();
    const vol = (typeof effectiveVolume === 'function') ? effectiveVolume(s, 'sfx') : 0.5;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.value = 660;
    gain.gain.value = Math.max(0.01, vol * 0.3);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.25);
    this.setStatus('Test sound played.');
  }
}

new SettingsPage();