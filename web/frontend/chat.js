// In-game room chat for UNO Night.
// Text, emoji reactions and voice messages travel over the existing game WebSocket.
// Chat state is kept separate from the game state.

const CHAT_EMOJIS = ['😂', '😎', '❤️', '🔥', '👏', '🎉', '👍', '😭', '🤣', '😁'];
const CHAT_MAX_TEXT = 500;
const VOICE_MAX_MS = 30000;
const VOICE_MAX_BYTES = 2 * 1024 * 1024;
const VOICE_MIME_CANDIDATES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/ogg;codecs=opus',
  'audio/mp4',
  'audio/mpeg'
];

class UNOChat {
  constructor(game) {
    this.game = game;
    this.isOpen = false;
    this.unread = 0;
    this.seenIds = new Set();
    this.audioControllers = new Map();
    this.activeAudio = null;
    this.toastTimer = null;
    this.errorTimer = null;

    // Recording state
    this.recorder = null;
    this.stream = null;
    this.chunks = [];
    this.recording = false;
    this.recBusy = false;
    this.recCancelled = false;
    this.recStart = 0;
    this.recDuration = 0;
    this.recTimer = null;
    this.chosenMime = '';

    // Preview state for a finished recording
    this.pendingBlob = null;
    this.pendingUrl = '';
    this.pendingDuration = 0;

    // DOM
    this.widget = document.getElementById('chatWidget');
    this.toggleBtn = document.getElementById('chatToggle');
    this.badge = document.getElementById('chatBadge');
    this.toast = document.getElementById('chatToast');
    this.panel = document.getElementById('chatPanel');
    this.closeBtn = document.getElementById('chatClose');
    this.roomEl = document.getElementById('chatRoom');
    this.onlineEl = document.getElementById('chatOnline');
    this.messagesEl = document.getElementById('chatMessages');
    this.emojiPicker = document.getElementById('chatEmojiPicker');
    this.emojiGrid = document.getElementById('chatEmojiGrid');
    this.quickReactions = document.getElementById('chatQuickReactions');
    this.recordBar = document.getElementById('chatRecordBar');
    this.recTimeEl = document.getElementById('chatRecTime');
    this.recLabelEl = document.getElementById('chatRecLabel');
    this.recStopBtn = document.getElementById('chatRecStop');
    this.recCancelBtn = document.getElementById('chatRecCancel');
    this.previewBar = document.getElementById('chatPreviewBar');
    this.previewAudio = document.getElementById('chatPreviewAudio');
    this.voiceSendBtn = document.getElementById('chatVoiceSend');
    this.voiceCancelBtn = document.getElementById('chatVoiceCancel');
    this.emojiBtn = document.getElementById('chatEmojiBtn');
    this.input = document.getElementById('chatInput');
    this.micBtn = document.getElementById('chatMicBtn');
    this.sendBtn = document.getElementById('chatSendBtn');
    this.errorEl = document.getElementById('chatError');

    if (!this.widget || !this.panel || !this.input) return;

    this.buildEmojiUI();
    this.bindEvents();
    this.updateHeader();
    this.updateSendState();
  }

  /* ============================== UI SETUP ============================== */

  buildEmojiUI() {
    if (this.emojiGrid) {
      CHAT_EMOJIS.forEach((emoji) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'chat-emoji-btn';
        btn.textContent = emoji;
        btn.setAttribute('aria-label', `Insert ${emoji}`);
        btn.addEventListener('click', () => this.insertEmoji(emoji));
        this.emojiGrid.appendChild(btn);
      });
    }
    if (this.quickReactions) {
      CHAT_EMOJIS.forEach((emoji) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'chat-quick-emoji';
        btn.textContent = emoji;
        btn.setAttribute('aria-label', `Send ${emoji}`);
        btn.addEventListener('click', () => this.sendQuickReaction(emoji));
        this.quickReactions.appendChild(btn);
      });
    }
  }

  bindEvents() {
    this.toggleBtn.addEventListener('click', () => this.toggle());
    this.closeBtn.addEventListener('click', () => this.close());
    this.toast.addEventListener('click', () => this.open());
    this.sendBtn.addEventListener('click', () => this.sendFromInput());
    this.input.addEventListener('input', () => {
      this.autoGrow();
      this.updateSendState();
    });
    this.input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        this.sendFromInput();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        this.close();
      }
    });
    this.emojiBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.toggleEmojiPicker();
    });
    document.addEventListener('click', (e) => {
      if (!this.emojiPicker || this.emojiPicker.hidden) return;
      if (this.emojiPicker.contains(e.target) || this.emojiBtn.contains(e.target)) return;
      this.hideEmojiPicker();
    });

    this.micBtn.addEventListener('click', () => {
      if (this.recording) this.stopRecording();
      else if (this.recBusy) return;
      else this.startRecording();
    });
    this.recStopBtn.addEventListener('click', () => this.stopRecording());
    this.recCancelBtn.addEventListener('click', () => this.cancelRecording());
    this.voiceSendBtn.addEventListener('click', () => this.sendPendingVoice());
    this.voiceCancelBtn.addEventListener('click', () => this.discardPending());

    window.addEventListener('resize', () => this.onResize());
  }

  /* ============================== OPEN / CLOSE ============================== */

  toggle() {
    if (this.isOpen) this.close();
    else this.open();
  }

  open() {
    if (this.isOpen) return;
    this.isOpen = true;
    this.panel.classList.add('open');
    this.panel.setAttribute('aria-hidden', 'false');
    this.toggleBtn.setAttribute('aria-expanded', 'true');
    this.toggleBtn.setAttribute('aria-label', 'Close chat');
    this.toggleBtn.classList.add('open');
    this.clearUnread();
    if (this.toast) this.toast.hidden = true;
    this.updateHeader();
    this.positionPanel();
    this.hideError();
    this.scrollToBottom();
    requestAnimationFrame(() => {
      if (this.isOpen) {
        try { this.input.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
      }
    });
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.panel.classList.remove('open');
    this.panel.setAttribute('aria-hidden', 'true');
    this.toggleBtn.setAttribute('aria-expanded', 'false');
    this.toggleBtn.setAttribute('aria-label', 'Open chat');
    this.toggleBtn.classList.remove('open');
    this.hideEmojiPicker();
    // Clean up microphone and any pending recording when the chat closes.
    if (this.recording) this.cancelRecording();
    this.discardPending();
    if (this.activeAudio && !this.activeAudio.paused) {
      try { this.activeAudio.pause(); } catch (e) { /* ignore */ }
    }
  }

  shutdown() {
    this.cancelRecording();
    this.discardPending();
    if (this.activeAudio) {
      try { this.activeAudio.pause(); } catch (e) { /* ignore */ }
      this.activeAudio = null;
    }
    this.audioControllers.forEach((ctrl) => {
      if (ctrl.audio) {
        try { ctrl.audio.pause(); } catch (e) { /* ignore */ }
      }
    });
  }

  onResize() {
    if (this.isOpen) this.positionPanel();
  }

  positionPanel() {
    if (!this.panel) return;
    const dock = document.querySelector('.hand-dock');
    if (!dock) return;
    const rect = dock.getBoundingClientRect();
    const viewportH = window.innerHeight || document.documentElement.clientHeight;
    const viewportW = window.innerWidth || document.documentElement.clientWidth;
    if (!rect.height) {
      this.panel.style.bottom = '86px';
      this.panel.style.maxHeight = '';
      return;
    }
    // Keep the panel above the hand dock so it never covers my cards.
    const bottomOffset = Math.max(84, Math.round(viewportH - rect.top + 8));
    const available = Math.max(170, Math.round(rect.top - 64));
    this.panel.style.bottom = `${bottomOffset}px`;
    this.panel.style.maxHeight = `${Math.min(520, available)}px`;
    // On wide screens, keep the panel to the right of the draw/discard piles.
    let width = '';
    const piles = document.querySelector('.piles');
    if (piles) {
      const pr = piles.getBoundingClientRect();
      if (pr.width) {
        const spaceRight = Math.floor(viewportW - pr.right - 24);
        if (spaceRight >= 250) width = `${Math.min(340, spaceRight)}px`;
      }
    }
    this.panel.style.width = width;
  }

  /* ============================== HEADER ============================== */

  updateHeader(players = null) {
    if (this.roomEl) {
      const code = this.game.roomCode || '------';
      this.roomEl.textContent = `Room ${code}`;
    }
    if (!this.onlineEl) return;
    const list = Array.isArray(players)
      ? players
      : (this.game.state && Array.isArray(this.game.state.players)
        ? this.game.state.players
        : []);
    const online = list.filter((p) => p && p.connected !== false);
    this.onlineEl.innerHTML = '';
    if (!online.length) {
      const count = document.createElement('span');
      count.className = 'chat-online-count';
      count.textContent = '1 online';
      this.onlineEl.appendChild(count);
      return;
    }
    online.forEach((p) => {
      const info = avatarInfo(p.name);
      const el = document.createElement('span');
      el.className = `chat-online-avatar ${info.tone}`;
      el.title = p.name || 'Player';
      el.textContent = info.emoji;
      this.onlineEl.appendChild(el);
    });
    const count = document.createElement('span');
    count.className = 'chat-online-count';
    count.textContent = `${online.length} online`;
    this.onlineEl.appendChild(count);
  }

  /* ============================== MESSAGES ============================== */

  yourIndex() {
    if (this.game.state && typeof this.game.state.yourIndex === 'number') return this.game.state.yourIndex;
    return this.game.playerIndex;
  }

  onMessage(message) {
    if (!this || !message || typeof message !== 'object') return;
    if (!message.id || this.seenIds.has(message.id)) return;
    this.seenIds.add(message.id);
    this.appendMessage(message);
    if (this.isOpen) {
      this.scrollToBottom();
    }
    const own = message.from === this.yourIndex();
    if (!this.isOpen && !own) {
      this.unread += 1;
      this.updateBadge();
      this.showToast(message);
    }
  }

  onPlayerLeft(playerName) {
    if (!playerName) return;
    this.appendSystem(`${playerName} left the game.`);
    if (this.isOpen) this.scrollToBottom();
  }

  appendMessage(message) {
    const empty = this.messagesEl.querySelector('.chat-empty');
    if (empty) empty.remove();
    const own = message.from === this.yourIndex();
    const row = document.createElement('div');
    row.className = `chat-msg ${own ? 'own' : 'other'}`;
    row.dataset.messageId = message.id;

    const info = avatarInfo(message.name);
    const avatar = document.createElement('div');
    avatar.className = `chat-avatar ${info.tone}`;
    avatar.textContent = info.emoji;
    avatar.title = message.name || 'Player';

    const content = document.createElement('div');
    content.className = 'chat-content';

    const meta = document.createElement('div');
    meta.className = 'chat-meta';
    const nameEl = document.createElement('span');
    nameEl.className = 'chat-meta-name';
    nameEl.textContent = own ? 'You' : (message.name || 'Player');
    const timeEl = document.createElement('span');
    timeEl.className = 'chat-meta-time';
    timeEl.textContent = this.timeString(message.ts);
    meta.appendChild(nameEl);
    meta.appendChild(timeEl);
    content.appendChild(meta);

    const bubble = document.createElement('div');
    bubble.className = 'chat-bubble';
    if (message.kind === 'voice') {
      bubble.classList.add('chat-bubble-voice');
      this.buildVoiceBubble(bubble, message);
    } else {
      bubble.textContent = message.text || '';
    }
    content.appendChild(bubble);
    row.appendChild(avatar);
    row.appendChild(content);
    this.messagesEl.appendChild(row);
  }

  appendSystem(text) {
    if (!this.messagesEl) return;
    const el = document.createElement('div');
    el.className = 'chat-system';
    el.textContent = text;
    this.messagesEl.appendChild(el);
  }

  scrollToBottom() {
    if (!this.messagesEl) return;
    const scroll = () => {
      if (this.messagesEl) this.messagesEl.scrollTop = this.messagesEl.scrollHeight;
    };
    scroll();
    requestAnimationFrame(scroll);
  }

  timeString(ts) {
    const date = new Date(ts || Date.now());
    try {
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch (e) {
      return '';
    }
  }

  updateBadge() {
    if (!this.badge) return;
    if (this.unread > 0) {
      this.badge.textContent = this.unread > 9 ? '9+' : String(this.unread);
      this.badge.hidden = false;
    } else {
      this.badge.hidden = true;
    }
  }

  clearUnread() {
    this.unread = 0;
    this.updateBadge();
  }

  showToast(message) {
    if (!this.toast) return;
    const preview = message.kind === 'voice'
      ? '🎤 Voice message'
      : String(message.text || '').replace(/\s+/g, ' ').slice(0, 80);
    this.toast.textContent = `${message.name || 'Player'}: ${preview}`;
    this.toast.hidden = false;
    this.toast.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      if (this.toast) {
        this.toast.classList.remove('show');
        this.toast.hidden = true;
      }
    }, 3200);
  }

  /* ============================== SENDING TEXT / EMOJI ============================== */

  updateSendState() {
    if (!this.sendBtn) return;
    const hasText = this.input.value.trim().length > 0;
    this.sendBtn.disabled = !hasText;
  }

  autoGrow() {
    this.input.style.height = 'auto';
    const next = Math.min(this.input.scrollHeight, 92);
    this.input.style.height = `${Math.max(34, next)}px`;
  }

  sendFromInput() {
    const text = this.input.value.trim();
    if (!text) return;
    if (text.length > CHAT_MAX_TEXT) {
      this.showError(`Message is too long (max ${CHAT_MAX_TEXT} characters).`);
      return;
    }
    if (!this.sendRaw({ type: 'chat_message', text })) return;
    this.input.value = '';
    this.autoGrow();
    this.updateSendState();
    this.hideError();
    this.hideEmojiPicker();
    this.scrollToBottom();
  }

  sendQuickReaction(emoji) {
    this.sendRaw({ type: 'chat_message', text: emoji });
  }

  sendRaw(payload) {
    const socket = this.game.socket;
    if (!socket || socket.readyState !== WebSocket.OPEN) {
      this.showError('Not connected. Your message was not sent.');
      return false;
    }
    try {
      this.game.send(payload);
      return true;
    } catch (e) {
      this.showError('Could not send. Please try again.');
      return false;
    }
  }

  hideEmojiPicker() {
    if (!this.emojiPicker) return;
    this.emojiPicker.hidden = true;
    if (this.emojiBtn) this.emojiBtn.classList.remove('active');
  }

  toggleEmojiPicker() {
    if (!this.emojiPicker) return;
    const willShow = this.emojiPicker.hidden;
    this.emojiPicker.hidden = !willShow;
    if (this.emojiBtn) this.emojiBtn.classList.toggle('active', willShow);
    if (willShow) this.scrollToBottom();
  }

  insertEmoji(emoji) {
    const input = this.input;
    const start = typeof input.selectionStart === 'number' ? input.selectionStart : input.value.length;
    const end = typeof input.selectionEnd === 'number' ? input.selectionEnd : input.value.length;
    let next = input.value.slice(0, start) + emoji + input.value.slice(end);
    if (next.length > CHAT_MAX_TEXT) next = next.slice(0, CHAT_MAX_TEXT);
    input.value = next;
    const caret = Math.min(next.length, start + emoji.length);
    try { input.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    try { input.setSelectionRange(caret, caret); } catch (e) { /* ignore */ }
    this.autoGrow();
    this.updateSendState();
  }

  /* ============================== VOICE RECORDING ============================== */

  async startRecording() {
    if (this.recording || this.recBusy) return;
    this.hideEmojiPicker();
    this.hideError();
    if (this.pendingBlob) this.discardPending();
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function' || typeof MediaRecorder === 'undefined') {
      this.showError('Voice messages are not supported in this browser.');
      return;
    }
    this.recBusy = true;
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch (err) {
      this.recBusy = false;
      if (err && (err.name === 'NotAllowedError' || err.name === 'SecurityError')) {
        this.showError('Microphone permission was denied. Allow the microphone to send voice messages.');
      } else if (err && err.name === 'NotFoundError') {
        this.showError('No microphone was found.');
      } else {
        this.showError('Could not access the microphone.');
      }
      return;
    }
    if (!this.isOpen) {
      this.recBusy = false;
      try { stream.getTracks().forEach((track) => track.stop()); } catch (e) { /* ignore */ }
      return;
    }
    this.stream = stream;

    let mime = '';
    for (const candidate of VOICE_MIME_CANDIDATES) {
      try {
        if (MediaRecorder.isTypeSupported(candidate)) { mime = candidate; break; }
      } catch (e) { /* try next */ }
    }
    this.chosenMime = mime;
    let recorder;
    try {
      recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
    } catch (e) {
      try {
        recorder = new MediaRecorder(stream);
      } catch (err) {
        this.recBusy = false;
        this.stopStream();
        this.showError('Could not start the recorder.');
        return;
      }
    }

    this.recorder = recorder;
    this.chunks = [];
    this.recCancelled = false;
    this.recDuration = 0;
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size) this.chunks.push(e.data);
    };
    recorder.onstop = () => this.finishRecording();
    recorder.onerror = () => {
      this.showError('Recording failed.');
      this.cancelRecording();
    };

    try {
      recorder.start(250);
    } catch (e) {
      this.recBusy = false;
      this.stopStream();
      this.recorder = null;
      this.showError('Could not start the recorder.');
      return;
    }

    this.recBusy = false;
    this.recording = true;
    this.recStart = Date.now();
    this.recordBar.hidden = false;
    this.previewBar.hidden = true;
    this.recLabelEl.textContent = 'Recording…';
    this.recTimeEl.textContent = '0:00';
    this.micBtn.classList.add('recording');
    this.micBtn.setAttribute('aria-label', 'Stop recording');
    this.micBtn.title = 'Stop recording';
    clearInterval(this.recTimer);
    this.recTimer = setInterval(() => {
      if (!this.recording) return;
      const elapsed = Date.now() - this.recStart;
      this.recTimeEl.textContent = this.formatDuration(elapsed);
      if (elapsed >= VOICE_MAX_MS) this.stopRecording();
    }, 200);
  }

  stopRecording() {
    if (!this.recording) return;
    this.recDuration = Math.min(VOICE_MAX_MS, Date.now() - this.recStart);
    clearInterval(this.recTimer);
    this.recTimer = null;
    this.recording = false;
    this.micBtn.classList.remove('recording');
    this.micBtn.setAttribute('aria-label', 'Record voice message');
    this.micBtn.title = 'Record voice message';
    const recorder = this.recorder;
    if (recorder && recorder.state !== 'inactive') {
      try { recorder.stop(); } catch (e) { this.finishRecording(); }
    } else {
      this.finishRecording();
    }
  }

  finishRecording() {
    this.stopStream();
    clearInterval(this.recTimer);
    this.recTimer = null;
    this.recording = false;
    this.recordBar.hidden = true;
    if (this.micBtn) {
      this.micBtn.classList.remove('recording');
      this.micBtn.setAttribute('aria-label', 'Record voice message');
      this.micBtn.title = 'Record voice message';
    }
    const recorder = this.recorder;
    this.recorder = null;
    if (this.recCancelled) {
      this.recCancelled = false;
      this.chunks = [];
      return;
    }
    const mime = (recorder && recorder.mimeType) || this.chosenMime || 'audio/webm';
    const blob = new Blob(this.chunks, { type: mime });
    const duration = Math.min(VOICE_MAX_MS, Math.max(200, this.recDuration || (Date.now() - this.recStart)));
    this.chunks = [];
    if (!blob.size) {
      this.showError('The recording was empty. Try again.');
      return;
    }
    if (blob.size > VOICE_MAX_BYTES) {
      this.showError('The recording is too large. Keep voice messages under 30 seconds.');
      return;
    }
    this.pendingBlob = blob;
    this.pendingDuration = duration;
    this.pendingUrl = URL.createObjectURL(blob);
    this.previewAudio.src = this.pendingUrl;
    try { this.previewAudio.load(); } catch (e) { /* ignore */ }
    this.previewBar.hidden = false;
    this.hideError();
  }

  stopStream() {
    if (this.stream) {
      try { this.stream.getTracks().forEach((track) => track.stop()); } catch (e) { /* ignore */ }
      this.stream = null;
    }
  }

  cancelRecording() {
    clearInterval(this.recTimer);
    this.recTimer = null;
    this.recording = false;
    this.recBusy = false;
    this.recCancelled = true;
    const recorder = this.recorder;
    if (recorder && recorder.state !== 'inactive') {
      try { recorder.stop(); } catch (e) { this.recCancelled = false; this.recorder = null; this.chunks = []; }
    } else {
      this.recCancelled = false;
      this.recorder = null;
      this.chunks = [];
    }
    this.stopStream();
    if (this.recordBar) this.recordBar.hidden = true;
    if (this.micBtn) {
      this.micBtn.classList.remove('recording');
      this.micBtn.setAttribute('aria-label', 'Record voice message');
      this.micBtn.title = 'Record voice message';
    }
  }

  discardPending() {
    if (this.pendingUrl) {
      try { URL.revokeObjectURL(this.pendingUrl); } catch (e) { /* ignore */ }
    }
    this.pendingUrl = '';
    this.pendingBlob = null;
    this.pendingDuration = 0;
    if (this.previewAudio) {
      try { this.previewAudio.pause(); } catch (e) { /* ignore */ }
      this.previewAudio.removeAttribute('src');
      try { this.previewAudio.load(); } catch (e) { /* ignore */ }
    }
    if (this.previewBar) this.previewBar.hidden = true;
  }

  sendPendingVoice() {
    if (!this.pendingBlob) return;
    const blob = this.pendingBlob;
    const duration = this.pendingDuration;
    if (blob.size > VOICE_MAX_BYTES) {
      this.showError('The recording is too large.');
      this.discardPending();
      return;
    }
    const socket = this.game.socket;
    if (!socket || socket.readyState !== WebSocket.OPEN) {
      this.showError('Not connected. Your voice message was not sent.');
      return;
    }
    let bufferPromise;
    try {
      bufferPromise = blob.arrayBuffer();
    } catch (e) {
      this.showError('Could not prepare the voice message.');
      return;
    }
    const meta = {
      type: 'chat_voice_meta',
      roomCode: this.game.roomCode,
      mime: blob.type || this.chosenMime || 'audio/webm',
      duration,
      size: blob.size
    };
    try {
      this.game.send(meta);
    } catch (e) {
      this.showError('Could not send the voice message.');
      return;
    }
    this.discardPending();
    this.hideError();
    bufferPromise.then((buffer) => {
      if (!socket || socket.readyState !== WebSocket.OPEN) {
        this.showError('Connection lost. Voice message was not sent.');
        return;
      }
      try {
        socket.send(buffer);
      } catch (e) {
        this.showError('Could not send the voice message.');
      }
    }).catch(() => {
      this.showError('Could not read the voice message.');
    });
  }

  /* ============================== VOICE PLAYBACK ============================== */

  buildVoiceBubble(bubble, message) {
    const playBtn = document.createElement('button');
    playBtn.type = 'button';
    playBtn.className = 'chat-voice-play';
    playBtn.setAttribute('aria-label', 'Play voice message');
    playBtn.textContent = '▶';

    const seek = document.createElement('input');
    seek.type = 'range';
    seek.className = 'chat-voice-seek';
    seek.min = '0';
    seek.max = '100';
    seek.step = '0.1';
    seek.value = '0';
    seek.setAttribute('aria-label', 'Voice message progress');

    const timeEl = document.createElement('span');
    timeEl.className = 'chat-voice-time';
    timeEl.textContent = this.formatDuration(message.duration);

    bubble.appendChild(playBtn);
    bubble.appendChild(seek);
    bubble.appendChild(timeEl);

    const ctrl = {
      msg: message,
      audio: null,
      btn: playBtn,
      seek,
      timeEl,
      durationMs: Number(message.duration) || 0
    };
    this.audioControllers.set(message.id, ctrl);

    playBtn.addEventListener('click', () => this.toggleVoice(ctrl));
    seek.addEventListener('input', () => {
      if (!ctrl.audio) return;
      const total = this.voiceTotalSeconds(ctrl);
      if (!total) return;
      ctrl.audio.currentTime = (Number(seek.value) / 100) * total;
      ctrl.timeEl.textContent = `${this.formatDuration(ctrl.audio.currentTime * 1000)} / ${this.formatDuration(total * 1000)}`;
    });
  }

  voiceTotalSeconds(ctrl) {
    if (ctrl.audio && Number.isFinite(ctrl.audio.duration) && ctrl.audio.duration > 0) return ctrl.audio.duration;
    return (ctrl.durationMs || 0) / 1000;
  }

  toggleVoice(ctrl) {
    if (!ctrl || !ctrl.msg.url) return;
    if (!ctrl.audio) {
      const audio = new Audio(ctrl.msg.url);
      audio.preload = 'metadata';
      ctrl.audio = audio;
      audio.addEventListener('play', () => {
        if (this.activeAudio && this.activeAudio !== audio) {
          try { this.activeAudio.pause(); } catch (e) { /* ignore */ }
        }
        this.activeAudio = audio;
        ctrl.btn.textContent = '⏸';
        ctrl.btn.setAttribute('aria-label', 'Pause voice message');
      });
      audio.addEventListener('pause', () => {
        ctrl.btn.textContent = '▶';
        ctrl.btn.setAttribute('aria-label', 'Play voice message');
      });
      audio.addEventListener('ended', () => {
        ctrl.btn.textContent = '▶';
        ctrl.btn.setAttribute('aria-label', 'Play voice message');
        ctrl.seek.value = '0';
        ctrl.timeEl.textContent = this.formatDuration(ctrl.durationMs);
      });
      audio.addEventListener('timeupdate', () => {
        const total = this.voiceTotalSeconds(ctrl);
        if (!total) return;
        const pct = Math.max(0, Math.min(100, (audio.currentTime / total) * 100));
        ctrl.seek.value = String(pct);
        ctrl.timeEl.textContent = `${this.formatDuration(audio.currentTime * 1000)} / ${this.formatDuration(total * 1000)}`;
      });
      audio.addEventListener('error', () => {
        ctrl.btn.textContent = '▶';
        this.showError('Could not play this voice message.');
      });
    }
    const audio = ctrl.audio;
    if (audio.paused) {
      if (this.activeAudio && this.activeAudio !== audio) {
        try { this.activeAudio.pause(); } catch (e) { /* ignore */ }
      }
      const promise = audio.play();
      if (promise && typeof promise.catch === 'function') {
        promise.catch(() => {
          ctrl.btn.textContent = '▶';
          this.showError('Could not play this voice message.');
        });
      }
    } else {
      audio.pause();
    }
  }

  /* ============================== HELPERS ============================== */

  formatDuration(ms) {
    const total = Math.max(0, Math.round((Number(ms) || 0) / 1000));
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  showError(text) {
    if (!this.errorEl) return;
    this.errorEl.textContent = text;
    this.errorEl.hidden = false;
    clearTimeout(this.errorTimer);
    this.errorTimer = setTimeout(() => this.hideError(), 5000);
  }

  hideError() {
    if (!this.errorEl) return;
    this.errorEl.hidden = true;
    this.errorEl.textContent = '';
  }
}
