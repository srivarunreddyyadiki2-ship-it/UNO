function showNotification(message) {
  const existing = document.getElementById('uno-notification');
  if (existing) existing.remove();

  const div = document.createElement('div');
  div.id = 'uno-notification';
  div.className = 'toast';
  div.textContent = message;
  document.body.appendChild(div);

  setTimeout(() => {
    div.style.opacity = '0';
    div.style.transition = 'opacity 0.5s';
    setTimeout(() => div.remove(), 500);
  }, 3000);
}

const AVATARS = ['🦊', '🐼', '🐯', '🐸', '🦁', '🐺', '🐙', '🦄', '🐲', '🐨', '🦉', '🐻'];

function avatarFor(name) {
  let hash = 0;
  const text = String(name || '');
  for (let i = 0; i < text.length; i++) hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  return AVATARS[hash % AVATARS.length];
}

class PlayerSetup {
  constructor() {
    this.nameInput = document.getElementById('playerNameInput');
    this.roomCodeInput = document.getElementById('roomCodeInput');
    this.btnCreateRoom = document.getElementById('btnCreateRoom');
    this.btnJoinRoom = document.getElementById('btnJoinRoom');
    this.btnPlayAI = document.getElementById('btnPlayAI');
    this.btnSetupBack = document.getElementById('btnSetupBack');
    this.avatarPreview = document.getElementById('avatarPreview');
    this.countButtons = document.querySelectorAll('.count-btn');
    this.maxPlayers = 4;
    this.init();
  }

  init() {
    this.nameInput.addEventListener('input', () => {
      this.updatePreview();
      this.updateButtons();
    });
    this.roomCodeInput.addEventListener('input', () => {
      this.roomCodeInput.value = this.roomCodeInput.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
      this.updateButtons();
    });
    this.countButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.maxPlayers = Number(btn.dataset.count) || 4;
        this.countButtons.forEach((b) => b.classList.toggle('selected', b === btn));
      });
    });
    this.btnCreateRoom.addEventListener('click', () => this.createRoom());
    this.btnJoinRoom.addEventListener('click', () => this.joinRoom());
    this.btnPlayAI.addEventListener('click', () => this.playAI());
    this.btnSetupBack.addEventListener('click', () => {
      window.location.href = '/index.html';
    });
    this.nameInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !this.btnCreateRoom.disabled) this.createRoom();
    });
    // Prefill name from saved profile if available
    if (typeof getProfile === 'function') {
      try {
        const profile = getProfile();
        if (profile && profile.name && !this.nameInput.value) {
          this.nameInput.value = profile.name;
        }
        if (profile && profile.avatar) {
          // update preview avatar to saved avatar
          if (this.avatarPreview) this.avatarPreview.textContent = profile.avatar;
        }
      } catch (e) { /* ignore */ }
    }
    this.updatePreview();
    this.updateButtons();
    this.nameInput.focus();
  }

  getName() {
    return this.nameInput.value.trim().slice(0, 20);
  }

  updatePreview() {
    if (this.avatarPreview) this.avatarPreview.textContent = avatarFor(this.getName() || 'Player');
  }

  updateButtons() {
    const hasName = this.getName().length > 0;
    const hasCode = this.roomCodeInput.value.trim().length >= 4;
    this.btnCreateRoom.disabled = !hasName;
    this.btnJoinRoom.disabled = !(hasName && hasCode);
    this.btnPlayAI.disabled = !hasName;
  }

  createRoom() {
    const name = this.getName();
    if (!name) {
      showNotification('Enter your name first.');
      return;
    }
    if (typeof saveProfile === 'function') {
      try { const p = getProfile(); p.name = name; saveProfile(p); } catch (e) { /* ignore */ }
    }
    window.location.href = `/index.html?mode=create&name=${encodeURIComponent(name)}&players=${this.maxPlayers}`;
  }

  playAI() {
    const name = this.getName();
    if (!name) {
      showNotification('Enter your name first.');
      return;
    }
    if (typeof saveProfile === 'function') {
      try { const p = getProfile(); p.name = name; saveProfile(p); } catch (e) { /* ignore */ }
    }
    window.location.href = `/index.html?mode=ai&name=${encodeURIComponent(name)}`;
  }

  joinRoom() {
    const name = this.getName();
    const code = this.roomCodeInput.value.trim().toUpperCase();
    if (!name) {
      showNotification('Enter your name first.');
      return;
    }
    if (code.length < 4) {
      showNotification('Enter the room code.');
      return;
    }
    if (typeof saveProfile === 'function') {
      try { const p = getProfile(); p.name = name; saveProfile(p); } catch (e) { /* ignore */ }
    }
    window.location.href = `/index.html?mode=join&name=${encodeURIComponent(name)}&room=${encodeURIComponent(code)}`;
  }
}

new PlayerSetup();
