class PlayerSetup {
  constructor() {
    this.nameInputs = document.getElementById('nameInputs');
    this.countButtons = document.querySelectorAll('.count-btn');
    this.btnStartGame = document.getElementById('btnStartGame');
    this.btnSetupBack = document.getElementById('btnSetupBack');
    this.playerCount = 0;
    this.init();
  }

  init() {
    this.countButtons.forEach((btn) => {
      btn.addEventListener('click', () => this.selectPlayerCount(Number(btn.dataset.count)));
    });
    this.btnStartGame.addEventListener('click', () => this.start());
    this.btnSetupBack.addEventListener('click', () => {
      window.location.href = '/index.html';
    });
  }

  selectPlayerCount(count) {
    // Keep names that were already typed.
    const oldNames = Array.from(this.nameInputs.querySelectorAll('input')).map((input) => input.value);
    this.playerCount = count;
    this.countButtons.forEach((btn) => {
      btn.classList.toggle('selected', Number(btn.dataset.count) === count);
    });
    this.nameInputs.innerHTML = '';
    for (let i = 0; i < count; i++) {
      const input = document.createElement('input');
      input.type = 'text';
      input.placeholder = `Player ${i + 1} name`;
      input.value = oldNames[i] || '';
      input.addEventListener('input', () => this.updateStartButton());
      this.nameInputs.appendChild(input);
    }
    this.updateStartButton();
  }

  updateStartButton() {
    const inputs = Array.from(this.nameInputs.querySelectorAll('input'));
    const allFilled = this.playerCount >= 2 && inputs.length === this.playerCount &&
      inputs.every((input) => input.value.trim().length > 0);
    this.btnStartGame.disabled = !allFilled;
  }

  start() {
    const inputs = Array.from(this.nameInputs.querySelectorAll('input'));
    if (this.playerCount < 2 || inputs.length !== this.playerCount) return;
    const names = inputs.map((input) => input.value.trim());
    if (names.some((name) => !name)) {
      alert('Please enter a name for every player.');
      return;
    }
    sessionStorage.setItem('unoPlayerNames', JSON.stringify(names));
    window.location.href = '/index.html?start=1';
  }
}

new PlayerSetup();
