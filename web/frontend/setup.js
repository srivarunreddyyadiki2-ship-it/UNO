function showNotification(message) {
  const existing = document.getElementById('uno-notification');
  if (existing) existing.remove();

  const div = document.createElement('div');
  div.id = 'uno-notification';
  div.textContent = message;
  div.style.position = 'fixed';
  div.style.top = '50%';
  div.style.left = '50%';
  div.style.transform = 'translate(-50%, -50%)';
  div.style.background = 'rgba(0, 0, 0, 0.8)';
  div.style.color = 'white';
  div.style.padding = '12px 24px';
  div.style.borderRadius = '8px';
  div.style.fontFamily = 'SansSerif';
  div.style.fontSize = '14px';
  div.style.zIndex = '1000';
  div.style.boxShadow = '0 4px 12px rgba(0,0,0,0.5)';
  div.style.maxWidth = '80%';
  div.style.textAlign = 'center';
  document.body.appendChild(div);

  setTimeout(() => {
    div.style.opacity = '0';
    div.style.transition = 'opacity 0.5s';
    setTimeout(() => div.remove(), 500);
  }, 3000);
}

class PlayerSetup {
  constructor() {
    this.nameInput = document.getElementById('playerNameInput');
    this.roomCodeInput = document.getElementById('roomCodeInput');
    this.btnCreateRoom = document.getElementById('btnCreateRoom');
    this.btnJoinRoom = document.getElementById('btnJoinRoom');
    this.btnPlayAI = document.getElementById('btnPlayAI');
    this.btnSetupBack = document.getElementById('btnSetupBack');
    this.init();
  }

  init() {
    this.nameInput.addEventListener('input', () => this.updateButtons());
    this.roomCodeInput.addEventListener('input', () => {
      this.roomCodeInput.value = this.roomCodeInput.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
      this.updateButtons();
    });
    this.btnCreateRoom.addEventListener('click', () => this.createRoom());
    this.btnJoinRoom.addEventListener('click', () => this.joinRoom());
    this.btnPlayAI.addEventListener('click', () => this.playAI());
    this.btnSetupBack.addEventListener('click', () => {
      window.location.href = '/index.html';
    });
    this.nameInput.focus();
  }

  getName() {
    return this.nameInput.value.trim().slice(0, 20);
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
    window.location.href = `/index.html?mode=create&name=${encodeURIComponent(name)}`;
  }

  playAI() {
    const name = this.getName();
    if (!name) {
      showNotification('Enter your name first.');
      return;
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
    window.location.href = `/index.html?mode=join&name=${encodeURIComponent(name)}&room=${encodeURIComponent(code)}`;
  }
}

new PlayerSetup();
