/*
 * AI Portfolio Chatbot — widget engine
 * --------------------------------------------------
 * You normally don't need to edit this file. Set `window.AI_WIDGET_CONFIG`
 * (see config.js) before this script runs to customize name, avatar,
 * colors, system prompt, and limits.
 */
(function () {
  const userConfig = window.AI_WIDGET_CONFIG || {};

  const config = Object.assign({
    botName: 'AI Assistant',
    subtitle: 'Usually instant',
    accentColor: '#1d4ed8',
    fontFamily: "'Inter',-apple-system,sans-serif",
    apiEndpoint: '/api/chat',
    maxChars: 1200,
    maxDailyMessages: 30,
    storageKey: 'ai_widget',
    position: 'bottom-right', // 'bottom-right' | 'bottom-left'
    welcomeMessage: "Hi! I'm your AI assistant. Ask me anything!",
    systemPrompt: 'You are a helpful, concise assistant. If you do not know something, say so honestly.',
    modelReadyReply: null // optional override for the canned "model" turn that primes the system prompt
  }, userConfig);

  const icons = {
    chat: '<svg width="25" height="25" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11.5a8 8 0 0 1-8 8 9 9 0 0 1-3.4-.7L4 20l1.2-4.2A8 8 0 1 1 20 11.5Z"/><path d="M8.5 11h7M8.5 14h4"/></svg>',
    close: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>',
    send: '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m22 2-7 20-4-9-9-4 20-7ZM22 2 11 13"/></svg>',
    thinking: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M20 12a8 8 0 1 1-8-8"/></svg>'
  };

  const MAX_CHARS = config.maxChars;
  const MAX_DAILY = config.maxDailyMessages;
  const LIMIT_KEY = config.storageKey + '_limit';
  const SESSION_KEY = config.storageKey + '_session';
  const SYSTEM = config.systemPrompt;
  const GEMINI_ENDPOINT = config.apiEndpoint;
  const isLeft = config.position === 'bottom-left';

  function today() { return new Date().toISOString().slice(0, 10); }
  function getLimit() {
    try { const r = localStorage.getItem(LIMIT_KEY); return r ? JSON.parse(r) : { count: 0, date: today() }; }
    catch { return { count: 0, date: today() }; }
  }
  function getRemaining() {
    const l = getLimit(); return l.date !== today() ? MAX_DAILY : Math.max(0, MAX_DAILY - l.count);
  }
  function incrementLimit() {
    const l = getLimit();
    try { localStorage.setItem(LIMIT_KEY, JSON.stringify({ count: l.date === today() ? l.count + 1 : 1, date: today() })); } catch {}
  }

  function refundLimit() {
    const l = getLimit();
    try { localStorage.setItem(LIMIT_KEY, JSON.stringify({ count: Math.max(0, l.count - 1), date: l.date })); } catch {}
  }

  function loadHistory() {
    try { const r = sessionStorage.getItem(SESSION_KEY); return r ? JSON.parse(r) : []; } catch { return []; }
  }
  function saveHistory(h) {
    try { sessionStorage.setItem(SESSION_KEY, JSON.stringify(h)); } catch {}
  }

  function escapeHtml(str) {
    return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }
  function renderMarkdown(text) {
    let s = escapeHtml(text);
    s = s.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/\[([^\]]+)\]\(((?:https?:|mailto:|tel:|)[^)]*)\)/g,
      '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    s = s.replace(/\n/g, '<br>');
    return s;
  }

  const style = document.createElement('style');
  style.textContent = `
    #ar-fab{position:fixed;bottom:24px;${isLeft ? 'left' : 'right'}:24px;z-index:9998;width:54px;height:54px;border-radius:50%;background:var(--accent,${config.accentColor});color:#fff;border:none;cursor:pointer;font-size:22px;box-shadow:0 4px 20px rgba(0,0,0,.2);display:flex;align-items:center;justify-content:center;transition:transform .2s,box-shadow .2s}
    #ar-fab:hover{transform:scale(1.08);box-shadow:0 6px 24px rgba(0,0,0,.28)}
    #ar-panel{position:fixed;bottom:88px;${isLeft ? 'left' : 'right'}:24px;z-index:9999;width:390px;max-width:calc(100vw - 32px);height:min(660px,calc(100vh - 112px));height:min(660px,calc(100dvh - 112px));background:var(--surface,#fff);border:1px solid var(--border,rgba(0,0,0,.09));border-radius:18px;box-shadow:0 8px 40px rgba(0,0,0,.15);display:flex;flex-direction:column;overflow:hidden;transform:translateY(16px) scale(.97);opacity:0;pointer-events:none;transition:transform .25s cubic-bezier(.4,0,.2,1),opacity .25s cubic-bezier(.4,0,.2,1);font-family:${config.fontFamily};max-height:660px}
    #ar-panel.open{transform:translateY(0) scale(1);opacity:1;pointer-events:all}
    #ar-header{flex-shrink:0;display:flex;align-items:center;justify-content:space-between;padding:14px 16px 12px;border-bottom:1px solid var(--border,rgba(0,0,0,.09));background:var(--surface,#fff)}
    #ar-header .ar-title-wrap{display:flex;align-items:center;gap:10px;min-width:0}
    #ar-header .ar-avatar{width:44px;height:44px;flex:0 0 44px;display:grid;place-items:center;background:transparent;overflow:hidden;border-radius:50%}
    #ar-header .ar-avatar img{width:44px;height:44px;display:block;object-fit:contain}
    #ar-header .ar-name{font-size:13.5px;line-height:1.2;font-weight:700;color:var(--text,#111)}
    #ar-header .ar-sub{font-size:11px;line-height:1.25;color:var(--muted,#706f6a);margin-top:0;overflow-wrap:anywhere}
    #ar-close{display:grid;place-items:center;flex-shrink:0;width:34px;height:34px;background:none;border:none;cursor:pointer;color:var(--muted,#706f6a);font-size:18px;padding:4px;border-radius:8px;line-height:1;transition:background .15s}
    #ar-close:hover{background:var(--surface2,#edecea)}
    #ar-messages{flex:1;min-height:0;overflow-y:auto;padding:14px 14px 8px;display:flex;flex-direction:column;gap:10px;scroll-behavior:smooth}
    .ar-msg{max-width:88%;font-size:13px;line-height:1.55;padding:9px 13px;border-radius:14px;word-break:break-word}
    .ar-msg.bot{background:var(--surface2,#edecea);color:var(--text,#111);align-self:flex-start;border-bottom-left-radius:4px}
    .ar-msg.user{background:var(--accent,${config.accentColor});color:#fff;align-self:flex-end;border-bottom-right-radius:4px}
    .ar-msg.bot a{color:var(--accent,${config.accentColor});text-decoration:underline}
    .ar-msg.user a{color:#fff;text-decoration:underline;opacity:.88}
    .ar-typing{display:flex;gap:4px;align-items:center;padding:10px 14px}
    .ar-typing span{width:7px;height:7px;border-radius:50%;background:var(--muted,#888);display:inline-block;animation:ar-bounce .9s infinite}
    .ar-typing span:nth-child(2){animation-delay:.15s}
    .ar-typing span:nth-child(3){animation-delay:.3s}
    @keyframes ar-bounce{0%,60%,100%{transform:translateY(0)}30%{transform:translateY(-5px)}}
    #ar-footer{flex-shrink:0;border-top:1px solid var(--border,rgba(0,0,0,.09));padding:10px 12px 12px;background:var(--surface,#fff)}
    #ar-limit-bar{font-size:10.5px;color:var(--muted,#706f6a);margin-bottom:7px;text-align:right}
    #ar-limit-bar span{font-weight:600;color:var(--text,#111)}
    #ar-input-row{display:flex;gap:8px;align-items:flex-end}
    #ar-input{flex:1;min-width:0;border:1px solid var(--border,rgba(0,0,0,.09));border-radius:12px;padding:9px 12px;font-size:13px;font-family:inherit;background:var(--bg,#f7f6f2);color:var(--text,#111);resize:none;outline:none;max-height:90px;transition:border-color .2s;line-height:1.45}
    #ar-input:focus{border-color:var(--accent,${config.accentColor})}
    #ar-input::placeholder{color:var(--muted,#706f6a)}
    #ar-input:disabled,#ar-send:disabled{opacity:.4;cursor:not-allowed}
    .ar-think{display:flex;align-items:center;gap:8px;font-size:13px}
    .ar-spark{color:var(--accent,${config.accentColor});display:inline-block;animation:ar-spin 2.4s linear infinite}
    .ar-think-text{background:linear-gradient(90deg,#8a8a85 0%,#8a8a85 35%,var(--accent,${config.accentColor}) 50%,#8a8a85 65%,#8a8a85 100%);background-size:250% 100%;-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;color:transparent;animation:ar-shimmer 1.6s linear infinite}
    @keyframes ar-spin{to{transform:rotate(360deg)}}
    @keyframes ar-shimmer{from{background-position:100% 0}to{background-position:-100% 0}}
    #ar-chips{display:flex;flex-wrap:wrap;gap:6px;padding:6px 12px 4px;max-height:96px;overflow-y:auto;border-top:1px solid var(--border,#e5e4e0)}
    #ar-chips button{font-size:11.5px;line-height:1.3;padding:5px 10px;border-radius:999px;border:1px solid var(--accent,${config.accentColor});background:transparent;color:var(--accent,${config.accentColor});cursor:pointer;text-align:left}
    #ar-chips button:hover{background:var(--accent,${config.accentColor});color:#fff}
    #ar-send{background:var(--accent,${config.accentColor});color:#fff;border:none;border-radius:10px;width:36px;height:36px;flex-shrink:0;cursor:pointer;font-size:16px;display:flex;align-items:center;justify-content:center;transition:opacity .2s,transform .15s}
    #ar-send:hover:not(:disabled){opacity:.88}
    #ar-send:active:not(:disabled){transform:scale(.93)}
    #ar-char-count{font-size:10px;color:var(--muted,#706f6a);text-align:right;margin-top:4px}
    #ar-char-count.warn{color:#ef4444}
    #ar-exhausted-msg{font-size:12px;color:var(--muted,#706f6a);text-align:center;padding:6px 0 2px}
    @media(max-width:420px){#ar-panel{width:calc(100vw - 24px);${isLeft ? 'left' : 'right'}:12px;bottom:80px;height:min(660px,calc(100vh - 96px));height:min(660px,calc(100dvh - 96px))}#ar-fab{bottom:16px;${isLeft ? 'left' : 'right'}:16px}}
  `;
  document.head.appendChild(style);

  const fab = document.createElement('button');
  fab.id = 'ar-fab';
  fab.setAttribute('aria-label', config.botName);
  fab.innerHTML = icons.chat;

  const panel = document.createElement('div');
  panel.id = 'ar-panel';
  panel.innerHTML = `
    <div id="ar-header">
      <div class="ar-title-wrap">
        <div class="ar-avatar"><img src="${escapeHtml(config.avatarUrl || "")}" alt="DILG seal" width="44" height="44" /></div>
        <div><div class="ar-name">${escapeHtml(config.botName)}</div><div class="ar-sub">${escapeHtml(config.subtitle)}</div></div>
      </div>
      <button id="ar-close" type="button" aria-label="Close chatbot">${icons.close}</button>
    </div>
    <div id="ar-messages"></div>
    <div id="ar-footer">
      <div id="ar-limit-bar">Messages today: <span id="ar-used">0</span> / ${MAX_DAILY}</div>
      <div id="ar-input-row">
        <textarea id="ar-input" rows="1" placeholder="Ask me anything…" maxlength="${MAX_CHARS}"></textarea>
        <button id="ar-send" type="button" aria-label="Send message">${icons.send}</button>
      </div>
      <div id="ar-char-count">0 / ${MAX_CHARS}</div>
    </div>`;

  document.body.appendChild(fab);
  document.body.appendChild(panel);

  const messagesEl = panel.querySelector('#ar-messages');
  const inputEl    = panel.querySelector('#ar-input');
  const sendEl     = panel.querySelector('#ar-send');
  const charCount  = panel.querySelector('#ar-char-count');
  const usedEl     = panel.querySelector('#ar-used');

  const FAQ = Array.isArray(window.SUBAYBAY_FAQ) ? window.SUBAYBAY_FAQ : [];
  const chipsEl = document.createElement('div');
  chipsEl.id = 'ar-chips';
  panel.querySelector('#ar-footer').before(chipsEl);

  function renderChips(list) {
    chipsEl.innerHTML = '';
    list.forEach(item => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = item.q;
      b.addEventListener('click', () => answerFaq(item));
      chipsEl.appendChild(b);
    });
    chipsEl.style.display = list.length ? 'flex' : 'none';
  }

  function bestFaq(text) {
    const t = text.toLowerCase();
    let best = null, bestScore = 0;
    FAQ.forEach(item => {
      const score = item.k.reduce((n, word) => n + (t.includes(word) ? 1 : 0), 0);
      if (score > bestScore) { best = item; bestScore = score; }
    });
    return best;
  }

  function answerFaq(item) {
    if (isTyping) return;
    addMessage('user', item.q);
    addMessage('bot', item.a);
    history.push({ role: 'user', parts: [{ text: item.q }] }, { role: 'model', parts: [{ text: item.a }] });
    if (history.length > 40) history = history.slice(-40);
    saveHistory(history);
  }

  let history  = loadHistory();
  let isOpen   = false;
  let isTyping = false;

  function updateLimitUI() {
    const used = MAX_DAILY - getRemaining();
    usedEl.textContent = used;
    if (getRemaining() <= 0) {
      inputEl.disabled = true;
      sendEl.disabled  = true;
      if (!panel.querySelector('#ar-exhausted-msg')) {
        const ex = document.createElement('div');
        ex.id = 'ar-exhausted-msg';
        ex.textContent = 'Daily limit reached. Come back tomorrow!';
        panel.querySelector('#ar-footer').appendChild(ex);
      }
    }
  }

  function addMessage(role, text) {
    const div = document.createElement('div');
    div.className = 'ar-msg ' + role;
    div.innerHTML = renderMarkdown(text);
    messagesEl.appendChild(div);
    messagesEl.scrollTop = messagesEl.scrollHeight;
    return div;
  }

  function showTyping() {
    const words = config.thinkingWords || ['Thinking', 'Analyzing', 'Searching the guide', 'Crystallizing', 'Almost there'];
    let step = 0;
    const div = document.createElement('div');
    div.className = 'ar-msg bot';
    div.innerHTML = '<div class="ar-think"><span class="ar-spark">' + icons.thinking + '</span><span class="ar-think-text"></span></div>';
    const label = div.querySelector('.ar-think-text');
    const show = () => { label.textContent = words[Math.min(step, words.length - 1)] + '…'; };
    show();
    const timer = setInterval(() => {
      if (!div.isConnected) return clearInterval(timer);
      step = step + 1 >= words.length ? words.length - 1 : step + 1;
      show();
    }, 1600);
    messagesEl.appendChild(div);
    messagesEl.scrollTop = messagesEl.scrollHeight;
    return div;
  }

  function renderHistory() {
    messagesEl.innerHTML = '';
    if (history.length === 0) {
      addMessage('bot', config.welcomeMessage);
    } else {
      history.forEach(m => addMessage(m.role === 'model' ? 'bot' : 'user', m.parts[0].text));
    }
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  async function sendToGemini(userText) {
    let recent = history.slice(-10);
    while (recent.length && recent[0].role !== 'user') recent = recent.slice(1);
    const contents = [...recent, { role: 'user', parts: [{ text: userText }] }];

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 28000);
    let res;
    try {
      res = await fetch(GEMINI_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents }),
        signal: controller.signal
      });
    } finally {
      clearTimeout(timer);
    }

    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody?.error || 'HTTP ' + res.status);
    }

    const data = await res.json();
    if (!data.candidates?.length) throw new Error('no_candidates');
    return data.candidates[0].content.parts[0].text;
  }

  async function handleSend() {
    const text = inputEl.value.trim();
    if (!text || isTyping || getRemaining() <= 0 || text.length > MAX_CHARS) return;

    inputEl.value = '';
    charCount.textContent = '0 / ' + MAX_CHARS;
    charCount.classList.remove('warn');
    inputEl.style.height = 'auto';
    isTyping = true;
    sendEl.disabled = true;

    addMessage('user', text);
    const typingEl = showTyping();
    incrementLimit();
    updateLimitUI();

    try {
      const reply = await sendToGemini(text);
      history.push({ role: 'user',  parts: [{ text }] });
      history.push({ role: 'model', parts: [{ text: reply }] });
      if (history.length > 40) history = history.slice(-40);
      saveHistory(history);
      typingEl.remove();
      addMessage('bot', reply);
    } catch (err) {
      typingEl.remove();
      console.warn('[chatbot]', err.message);
      refundLimit();
      updateLimitUI();
      const match = bestFaq(text);
      if (match) {
        addMessage('bot', match.a + '\n\n_The AI is busy right now, so this is a saved answer._');
      } else {
        addMessage('bot', "The AI is busy right now, so I can only answer common questions. Tap one below, or try again in a moment.");
      }
      renderChips(FAQ);
    }

    isTyping = false;
    if (getRemaining() > 0) sendEl.disabled = false;
    inputEl.focus();
  }

  inputEl.addEventListener('input', function () {
    const len = this.value.length;
    charCount.textContent = len + ' / ' + MAX_CHARS;
    charCount.classList.toggle('warn', len >= MAX_CHARS - 50);
    this.style.height = 'auto';
    this.style.height = Math.min(this.scrollHeight, 90) + 'px';
  });

  inputEl.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); }
  });

  sendEl.addEventListener('click', handleSend);

  function openPanel() {
    isOpen = true; panel.classList.add('open');
    renderHistory(); renderChips(FAQ); updateLimitUI();
    setTimeout(() => inputEl.focus(), 250);
  }
  function closePanel() { isOpen = false; panel.classList.remove('open'); }

  fab.addEventListener('click', () => isOpen ? closePanel() : openPanel());
  panel.querySelector('#ar-close').addEventListener('click', closePanel);
  document.addEventListener('click', e => { if (isOpen && !panel.contains(e.target) && !fab.contains(e.target)) closePanel(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && isOpen) closePanel(); });

  updateLimitUI();
})();