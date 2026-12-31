// Shared guest profile and settings storage for UNO Night.
// All data lives in localStorage; no accounts are used.

const UNO_PROFILE_KEY = 'uno_profile_v1';
const UNO_SETTINGS_KEY = 'uno_settings_v1';

const UNO_AVATARS = ['🦊', '🐼', '🐯', '🐸', '🦁', '🐺', '🐙', '🦄', '🐲', '🐨', '🦉', '🐻', '🐱', '🐶', '🐹', '🐰', '🦊', '🦊'];
const UNO_AVATAR_TONES = ['tone-red', 'tone-yellow', 'tone-green', 'tone-blue', 'tone-purple', 'tone-cyan'];

const UNO_DEFAULT_SETTINGS = {
  musicEnabled: true,
  musicVolume: 40,
  sfxEnabled: true,
  sfxVolume: 70,
  masterVolume: 80,
  theme: 'dark', // 'dark' | 'bright'
  animations: true,
  cardAnimations: true,
  notificationSounds: true
};

function unoSafeParse(raw, fallback) {
  try {
    const v = JSON.parse(raw);
    return (v && typeof v === 'object') ? v : fallback;
  } catch (e) {
    return fallback;
  }
}

function getProfile() {
  const raw = (function () { try { return localStorage.getItem(UNO_PROFILE_KEY); } catch (e) { return null; } })();
  const base = {
    name: '',
    avatar: '',
    gamesPlayed: 0,
    gamesWon: 0,
    gamesLost: 0,
    updatedAt: 0
  };
  const stored = unoSafeParse(raw, {});
  const p = Object.assign({}, base, stored || {});
  if (typeof p.gamesPlayed !== 'number' || !isFinite(p.gamesPlayed)) p.gamesPlayed = 0;
  if (typeof p.gamesWon !== 'number' || !isFinite(p.gamesWon)) p.gamesWon = 0;
  if (typeof p.gamesLost !== 'number' || !isFinite(p.gamesLost)) p.gamesLost = 0;
  p.gamesPlayed = Math.max(0, Math.floor(p.gamesPlayed));
  p.gamesWon = Math.max(0, Math.floor(p.gamesWon));
  p.gamesLost = Math.max(0, Math.floor(p.gamesLost));
  return p;
}

function saveProfile(profile) {
  const p = Object.assign({}, getProfile(), profile || {});
  p.updatedAt = Date.now();
  try { localStorage.setItem(UNO_PROFILE_KEY, JSON.stringify(p)); } catch (e) { /* ignore */ }
  return p;
}

function getSettings() {
  const raw = (function () { try { return localStorage.getItem(UNO_SETTINGS_KEY); } catch (e) { return null; } })();
  const stored = unoSafeParse(raw, {});
  const s = Object.assign({}, UNO_DEFAULT_SETTINGS, stored || {});
  // Validate ranges
  ['musicVolume', 'sfxVolume', 'masterVolume'].forEach((k) => {
    let v = Number(s[k]);
    if (!isFinite(v)) v = UNO_DEFAULT_SETTINGS[k];
    v = Math.max(0, Math.min(100, Math.round(v)));
    s[k] = v;
  });
  if (s.theme !== 'bright') s.theme = 'dark';
  s.musicEnabled = !!s.musicEnabled;
  s.sfxEnabled = !!s.sfxEnabled;
  s.animations = !!s.animations;
  s.cardAnimations = !!s.cardAnimations;
  s.notificationSounds = !!s.notificationSounds;
  return s;
}

function saveSettings(settings) {
  const s = Object.assign({}, getSettings(), settings || {});
  try { localStorage.setItem(UNO_SETTINGS_KEY, JSON.stringify(s)); } catch (e) { /* ignore */ }
  return s;
}

function resetSettings() {
  try { localStorage.removeItem(UNO_SETTINGS_KEY); } catch (e) { /* ignore */ }
  return getSettings();
}

// Rank system based on actual performance (wins + win rate).
function rankFor(profile) {
  const wins = (profile && profile.gamesWon) || 0;
  const played = (profile && profile.gamesPlayed) || 0;
  const winRate = played > 0 ? (wins / played) : 0;
  // Require a minimum win rate for the higher ranks.
  if (wins >= 100 && winRate >= 0.55) return { name: 'Master', color: '#ff3b4e', icon: '👑' };
  if (wins >= 50 && winRate >= 0.5) return { name: 'Diamond', color: '#44e6ff', icon: '💎' };
  if (wins >= 30 && winRate >= 0.45) return { name: 'Platinum', color: '#cfd6ff', icon: '🏆' };
  if (wins >= 15) return { name: 'Gold', color: '#ffd76a', icon: '🥇' };
  if (wins >= 5) return { name: 'Silver', color: '#c0c8d8', icon: '🥈' };
  return { name: 'Bronze', color: '#cd7f32', icon: '🥉' };
}

function levelFor(profile) {
  const played = (profile && profile.gamesPlayed) || 0;
  return Math.min(99, Math.floor(played / 3) + 1);
}

function winPercentage(profile) {
  const played = (profile && profile.gamesPlayed) || 0;
  if (played <= 0) return 0;
  return Math.round(((profile.gamesWon || 0) / played) * 100);
}

function avatarToneFor(name) {
  let hash = 0;
  const text = String(name || 'Player');
  for (let i = 0; i < text.length; i++) hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  return UNO_AVATAR_TONES[(hash >>> 3) % UNO_AVATAR_TONES.length];
}

// Resolve avatar emoji for a player name, honoring the saved profile for the local user.
function avatarForName(name) {
  const profile = getProfile();
  if (profile.name && profile.avatar && profile.name === String(name || '').trim()) {
    return profile.avatar;
  }
  // Deterministic fallback (same as game.js avatarInfo).
  const AVATARS = ['🦊', '🐼', '🐯', '🐸', '🦁', '🐺', '🐙', '🦄', '🐲', '🐨', '🦉', '🐻'];
  let hash = 0;
  const text = String(name || 'Player');
  for (let i = 0; i < text.length; i++) hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  return AVATARS[hash % AVATARS.length];
}

function toneForName(name) {
  const profile = getProfile();
  if (profile.name && profile.name === String(name || '').trim()) {
    // keep tone deterministic from name for consistency
  }
  return avatarToneFor(name);
}

// Apply theme to the document based on settings.
function applyTheme(settings) {
  const s = settings || getSettings();
  const isLight = s.theme === 'bright';
  document.documentElement.classList.toggle('theme-light', isLight);
  if (document.body) document.body.classList.toggle('theme-light', isLight);
}

// Apply animation preferences.
function applyAnimations(settings) {
  const s = settings || getSettings();
  const disable = !s.animations;
  document.documentElement.classList.toggle('no-animations', disable);
  if (document.body) document.body.classList.toggle('no-animations', disable);
  if (!s.cardAnimations) {
    document.documentElement.classList.add('no-card-animations');
    if (document.body) document.body.classList.add('no-card-animations');
  } else {
    document.documentElement.classList.remove('no-card-animations');
    if (document.body) document.body.classList.remove('no-card-animations');
  }
}

// Master effective volume multiplier (0..1) combining master + category + enabled.
function effectiveVolume(settings, category) {
  const s = settings || getSettings();
  if (category === 'music') {
    if (!s.musicEnabled) return 0;
    return (s.masterVolume / 100) * (s.musicVolume / 100);
  }
  if (category === 'sfx') {
    if (!s.sfxEnabled) return 0;
    return (s.masterVolume / 100) * (s.sfxVolume / 100);
  }
  return s.masterVolume / 100;
}

// Record a finished game into the profile stats.
function recordGameResult(winnerName, myName, playerNames) {
  const profile = getProfile();
  const me = (myName || profile.name || '').trim();
  if (!me) return;
  const participated = Array.isArray(playerNames) ? playerNames.some((n) => String(n).trim() === me) : true;
  if (!participated) return;
  profile.gamesPlayed = (profile.gamesPlayed || 0) + 1;
  if (winnerName && String(winnerName).trim() === me) {
    profile.gamesWon = (profile.gamesWon || 0) + 1;
  } else {
    profile.gamesLost = (profile.gamesLost || 0) + 1;
  }
  saveProfile(profile);
}