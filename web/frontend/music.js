// Background music for UNO Night, built with the Web Audio API (no audio files).
// Controlled by the saved settings (musicEnabled, musicVolume, masterVolume).

class UNOMusic {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.playing = false;
    this.loopTimer = null;
    this.settings = null;
  }

  refreshSettings() {
    try { this.settings = (typeof getSettings === 'function') ? getSettings() : null; } catch (e) { this.settings = null; }
  }

  volume() {
    this.refreshSettings();
    const s = this.settings || {};
    if (!s.musicEnabled) return 0;
    const master = (typeof effectiveVolume === 'function') ? effectiveVolume(s, 'music') : ((s.masterVolume || 80) / 100) * ((s.musicVolume || 40) / 100);
    return Math.max(0, Math.min(1, master));
  }

  ensureContext() {
    if (this.ctx) return this.ctx;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    try { this.ctx = new Ctx(); } catch (e) { return null; }
    this.master = this.ctx.createGain();
    this.master.gain.value = this.volume();
    this.master.connect(this.ctx.destination);
    return this.ctx;
  }

  unlock() {
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  // A gentle looping pad: play a soft chord progression.
  start() {
    const ctx = this.ensureContext();
    if (!ctx || this.playing) return;
    if (this.volume() <= 0) return;
    this.playing = true;
    this.scheduleLoop();
  }

  stop() {
    this.playing = false;
    if (this.loopTimer) { clearTimeout(this.loopTimer); this.loopTimer = null; }
  }

  setEnabled(enabled) {
    if (enabled) this.start();
    else this.stop();
  }

  applyVolume() {
    if (this.master) this.master.gain.value = this.volume();
    if (this.volume() <= 0) this.stop();
    else if (!this.playing && (this.settings || {}).musicEnabled) this.start();
  }

  scheduleLoop() {
    if (!this.playing) return;
    const ctx = this.ctx;
    if (!ctx) return;
    const v = this.volume();
    if (v <= 0) { this.stop(); return; }
    if (this.master) this.master.gain.value = v;

    // Chord progression (soft major chords).
    const chords = [
      [261.63, 329.63, 392.00], // C
      [349.23, 440.00, 523.25], // F
      [392.00, 493.88, 587.33], // G
      [261.63, 329.63, 392.00]  // C
    ];
    const step = 2.4; // seconds per chord
    const now = ctx.currentTime + 0.05;
    chords.forEach((chord, i) => {
      const t = now + i * step;
      chord.forEach((freq) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(0.05, t + 0.4);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + step - 0.1);
        osc.connect(gain);
        gain.connect(this.master);
        osc.start(t);
        osc.stop(t + step);
      });
    });

    this.loopTimer = setTimeout(() => this.scheduleLoop(), (chords.length * step * 1000) - 200);
  }
}

const unoMusic = new UNOMusic();

// Auto-start on first user interaction if enabled, mirroring sound unlock.
function unoMusicUnlock() {
  unoMusic.unlock();
  const s = (typeof getSettings === 'function') ? getSettings() : null;
  if (s && s.musicEnabled) unoMusic.start();
}
document.addEventListener('pointerdown', unoMusicUnlock, { once: true });
document.addEventListener('keydown', unoMusicUnlock, { once: true });