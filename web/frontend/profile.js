let selectedAvatar = '';

class ProfilePage {
  constructor() {
    this.avatarEl = document.getElementById('profileAvatar');
    this.nameEl = document.getElementById('profileName');
    this.rankEl = document.getElementById('profileRank');
    this.levelEl = document.getElementById('profileLevel');
    this.statPlayed = document.getElementById('statPlayed');
    this.statWon = document.getElementById('statWon');
    this.statLost = document.getElementById('statLost');
    this.statWinPct = document.getElementById('statWinPct');
    this.nameInput = document.getElementById('nameInput');
    this.nameError = document.getElementById('nameError');
    this.avatarGrid = document.getElementById('avatarGrid');
    this.btnSaveName = document.getElementById('btnSaveName');
    this.btnSaveAvatar = document.getElementById('btnSaveAvatar');
    this.btnBack = document.getElementById('btnBackHome');
    this.init();
  }

  init() {
    const profile = getProfile();
    selectedAvatar = profile.avatar || (profile.name ? avatarForName(profile.name) : '🦊');
    this.render(profile);
    this.buildAvatarGrid(selectedAvatar);
    if (this.nameInput) this.nameInput.value = profile.name || '';
    if (this.btnSaveName) this.btnSaveName.addEventListener('click', () => this.saveName());
    if (this.btnSaveAvatar) this.btnSaveAvatar.addEventListener('click', () => this.saveAvatar());
    if (this.btnBack) this.btnBack.addEventListener('click', () => { window.location.href = '/index.html'; });
    try { applyTheme(getSettings()); applyAnimations(getSettings()); } catch (e) {}
  }

  render(profile) {
    const p = profile || getProfile();
    const av = p.avatar || avatarForName(p.name || 'Player');
    if (this.avatarEl) this.avatarEl.textContent = av;
    if (this.nameEl) this.nameEl.textContent = p.name || 'Player';
    const rank = rankFor(p);
    if (this.rankEl) {
      this.rankEl.textContent = `${rank.icon} ${rank.name}`;
      this.rankEl.style.color = rank.color;
    }
    if (this.levelEl) this.levelEl.textContent = `Level ${levelFor(p)}`;
    if (this.statPlayed) this.statPlayed.textContent = String(p.gamesPlayed || 0);
    if (this.statWon) this.statWon.textContent = String(p.gamesWon || 0);
    if (this.statLost) this.statLost.textContent = String(p.gamesLost || 0);
    if (this.statWinPct) this.statWinPct.textContent = `${winPercentage(p)}%`;
  }

  buildAvatarGrid(current) {
    if (!this.avatarGrid) return;
    this.avatarGrid.innerHTML = '';
    const tones = UNO_AVATAR_TONES;
    UNO_AVATARS.forEach((emoji, i) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'avatar-choice' + (emoji === current ? ' selected' : '');
      btn.textContent = emoji;
      btn.dataset.avatar = emoji;
      btn.style.background = 'linear-gradient(135deg, var(--red), var(--blue))';
      btn.addEventListener('click', () => {
        selectedAvatar = emoji;
        this.avatarGrid.querySelectorAll('.avatar-choice').forEach((b) => b.classList.toggle('selected', b === btn));
      });
      this.avatarGrid.appendChild(btn);
    });
  }

  saveName() {
    const name = (this.nameInput ? this.nameInput.value : '').trim().slice(0, 20);
    if (!name) {
      this.showError('Name cannot be empty.');
      return;
    }
    if (name.length < 2) {
      this.showError('Name must be at least 2 characters.');
      return;
    }
    const profile = getProfile();
    profile.name = name;
    if (!profile.avatar) profile.avatar = selectedAvatar || avatarForName(name);
    saveProfile(profile);
    this.hideError();
    this.render(profile);
    this.showNotice('Name saved.');
  }

  saveAvatar() {
    const profile = getProfile();
    profile.avatar = selectedAvatar;
    if (!profile.name && this.nameInput) {
      const n = this.nameInput.value.trim().slice(0, 20);
      if (n) profile.name = n;
    }
    saveProfile(profile);
    this.render(profile);
    this.showNotice('Avatar saved.');
  }

  showError(msg) {
    if (!this.nameError) return;
    this.nameError.textContent = msg;
    this.nameError.hidden = false;
  }

  hideError() {
    if (!this.nameError) return;
    this.nameError.hidden = true;
    this.nameError.textContent = '';
  }

  showNotice(msg) {
    const existing = document.getElementById('uno-notification');
    if (existing) existing.remove();
    const div = document.createElement('div');
    div.id = 'uno-notification';
    div.className = 'toast';
    div.textContent = msg;
    document.body.appendChild(div);
    setTimeout(() => { div.style.opacity = '0'; div.style.transition = 'opacity 0.5s'; setTimeout(() => div.remove(), 500); }, 2000);
  }
}

new ProfilePage();