/*
 * Site chatbot widget: a floating "Ask" button that opens a small chat panel.
 * It talks to the chatbot server (see chatbot-server/), which runs an
 * open-source model with Ollama and answers using only this website's content.
 *
 * Reusable: drop this one file into any site and add
 *   <script src="chatbot.js" data-endpoint="https://your-worker.workers.dev" defer></script>
 * Optional attributes: data-title, data-intro, data-suggestions ("A|B|C").
 * Colours and fonts come from the CSS variables below, so each site can
 * restyle it by setting --chat-* on :root.
 *
 * If no endpoint is set, the widget does not appear at all.
 */
(function () {
  'use strict';

  // The chatbot server's public URL (e.g. your Cloudflare Tunnel or
  // https://chat.jamesquantai.com). Or pass data-endpoint on the <script> tag.
  var DEFAULT_ENDPOINT = '';

  var script = document.currentScript;
  var cfg = {
    endpoint: (script && script.dataset.endpoint) || DEFAULT_ENDPOINT,
    title: (script && script.dataset.title) || 'Ask about this site',
    intro: (script && script.dataset.intro) ||
      'Hi! I answer questions about this website only. What would you like to know?',
    suggestions: ((script && script.dataset.suggestions) || '').split('|').filter(Boolean),
    badge: (script && script.dataset.badge) || 'Open-source AI, self-hosted',
    maxChars: 300,     // must match MAX_QUESTION_CHARS in the Worker
    maxHistory: 4      // only the last few messages are sent back
  };
  // For testing on your own computer: open the site at
  // http://localhost:8080/?chatbot=http://localhost:8001 to use a local server.
  var testEndpoint = new URLSearchParams(location.search).get('chatbot');
  if (testEndpoint && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) cfg.endpoint = testEndpoint;
  if (!cfg.endpoint) return;

  var history = [];   // [{ role: 'user' | 'assistant', content }]
  var busy = false;

  /* ---------- styles (scoped with the .scb- prefix) ---------- */
  var css = [
    ':root{--chat-bg:var(--paper,#f2f2f5);--chat-ink:var(--ink,#1d1d1f);--chat-muted:var(--muted,#5f5f69);',
    '--chat-line:var(--line,#d3d3db);--chat-accent:var(--blue,#2b6cff);--chat-white:#fff;',
    '--chat-display:var(--display,system-ui,sans-serif);--chat-body:var(--body,system-ui,sans-serif)}',
    '.scb-launch{position:fixed;right:20px;bottom:20px;z-index:1000;display:flex;align-items:center;gap:.5rem;',
    'padding:.75rem 1.15rem;border:0;border-radius:999px;background:var(--chat-ink);color:var(--chat-bg);',
    'font:500 1rem/1.2 var(--chat-body);cursor:pointer;box-shadow:0 6px 24px rgba(29,29,31,.18)}',
    '.scb-launch:hover{background:var(--chat-accent);color:var(--chat-white)}',
    '.scb-launch svg{width:18px;height:18px}',
    '.scb-panel{position:fixed;right:20px;bottom:20px;z-index:1001;width:min(380px,calc(100vw - 24px));',
    'height:min(560px,calc(100dvh - 40px));display:flex;flex-direction:column;background:var(--chat-bg);',
    'color:var(--chat-ink);border:1px solid var(--chat-line);border-radius:18px;overflow:hidden;',
    'box-shadow:0 12px 48px rgba(29,29,31,.22);font:400 .98rem/1.5 var(--chat-body)}',
    '.scb-panel[hidden],.scb-launch[hidden]{display:none}',
    '.scb-head{display:flex;align-items:center;justify-content:space-between;padding:.9rem 1rem;',
    'border-bottom:1px solid var(--chat-line);background:var(--chat-white)}',
    '.scb-head h2{margin:0;font:600 1.15rem/1.1 var(--chat-display);letter-spacing:-.01em}',
    '.scb-badge{display:block;margin-top:.2rem;font:500 .75rem/1.2 var(--chat-body);color:var(--chat-muted);letter-spacing:0}',
    '.scb-badge::before{content:"";display:inline-block;width:.5rem;height:.5rem;margin-right:.35rem;border-radius:50%;background:#1a8f4c}',
    '.scb-close{border:0;background:none;font-size:1.5rem;line-height:1;cursor:pointer;color:var(--chat-muted);padding:.2rem .4rem}',
    '.scb-close:hover{color:var(--chat-accent)}',
    '.scb-log{flex:1;overflow-y:auto;padding:1rem;display:flex;flex-direction:column;gap:.7rem}',
    '.scb-msg{max-width:88%;padding:.6rem .85rem;border-radius:14px;white-space:pre-wrap;word-wrap:break-word}',
    '.scb-bot{align-self:flex-start;background:var(--chat-white);border:1px solid var(--chat-line);border-bottom-left-radius:4px}',
    '.scb-user{align-self:flex-end;background:var(--chat-ink);color:var(--chat-bg);border-bottom-right-radius:4px}',
    '.scb-error{align-self:flex-start;color:var(--chat-muted);font-size:.9rem;padding:0 .2rem}',
    '.scb-sources{display:block;margin-top:.45rem;font-size:.85rem;color:var(--chat-muted)}',
    '.scb-sources a{color:var(--chat-accent)}',
    '.scb-typing span{display:inline-block;width:6px;height:6px;margin-right:4px;border-radius:50%;',
    'background:var(--chat-muted);animation:scb-b 1s infinite}',
    '.scb-typing span:nth-child(2){animation-delay:.15s}.scb-typing span:nth-child(3){animation-delay:.3s}',
    '@keyframes scb-b{0%,80%,100%{opacity:.25}40%{opacity:1}}',
    '.scb-chips{display:flex;flex-wrap:wrap;gap:.4rem}',
    '.scb-chip{border:1px solid var(--chat-ink);background:none;border-radius:999px;padding:.35rem .75rem;',
    'font:500 .88rem/1.2 var(--chat-body);color:var(--chat-ink);cursor:pointer}',
    '.scb-chip:hover{border-color:var(--chat-accent);color:var(--chat-accent)}',
    '.scb-form{display:flex;gap:.5rem;padding:.75rem;border-top:1px solid var(--chat-line);background:var(--chat-white)}',
    '.scb-input{flex:1;min-width:0;border:1px solid var(--chat-line);border-radius:999px;padding:.6rem .9rem;',
    'font:400 1rem/1.3 var(--chat-body);color:var(--chat-ink);background:var(--chat-bg)}',
    '.scb-input:focus{outline:2px solid var(--chat-accent);outline-offset:1px}',
    '.scb-send{border:0;border-radius:999px;padding:.6rem 1rem;background:var(--chat-ink);color:var(--chat-bg);',
    'font:500 .95rem/1.2 var(--chat-body);cursor:pointer}',
    '.scb-send:hover{background:var(--chat-accent);color:var(--chat-white)}',
    '.scb-send:disabled{opacity:.5;cursor:default}',
    '.scb-foot{padding:0 .9rem .6rem;background:var(--chat-white);font-size:.75rem;color:var(--chat-muted);text-align:right}',
    '@media (max-width:480px){.scb-panel{right:12px;bottom:12px}.scb-launch{right:14px;bottom:14px}}',
    '@media (prefers-reduced-motion:reduce){.scb-typing span{animation:none}}'
  ].join('');
  var style = document.createElement('style');
  style.textContent = css;
  document.head.appendChild(style);

  /* ---------- markup ---------- */
  var ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" ' +
    'stroke-linejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/></svg>';

  var launch = el('button', 'scb-launch', { type: 'button', 'aria-label': cfg.title });
  launch.innerHTML = ICON + '<span>Ask</span>';

  var panel = el('section', 'scb-panel', { role: 'dialog', 'aria-label': cfg.title, hidden: '' });
  var head = el('div', 'scb-head');
  var h = el('h2'); h.textContent = cfg.title;
  var badge = el('span', 'scb-badge'); badge.textContent = cfg.badge; h.append(badge);
  var close = el('button', 'scb-close', { type: 'button', 'aria-label': 'Close chat' });
  close.textContent = '×';
  head.append(h, close);

  var log = el('div', 'scb-log', { 'aria-live': 'polite' });
  var form = el('form', 'scb-form');
  var input = el('input', 'scb-input', {
    type: 'text', maxlength: String(cfg.maxChars), placeholder: 'Ask a question…',
    'aria-label': 'Your question', autocomplete: 'off'
  });
  var send = el('button', 'scb-send', { type: 'submit' }); send.textContent = 'Send';
  form.append(input, send);
  var foot = el('div', 'scb-foot');
  foot.textContent = 'Answers come from this site only and may be imperfect.';
  panel.append(head, log, form, foot);
  document.body.append(launch, panel);

  addBot(cfg.intro);
  if (cfg.suggestions.length) {
    var chips = el('div', 'scb-chips');
    cfg.suggestions.forEach(function (s) {
      var c = el('button', 'scb-chip', { type: 'button' });
      c.textContent = s;
      c.addEventListener('click', function () { chips.remove(); ask(s); });
      chips.append(c);
    });
    log.append(chips);
  }

  /* ---------- behaviour ---------- */
  launch.addEventListener('click', function () {
    panel.hidden = false; launch.hidden = true; input.focus();
  });
  close.addEventListener('click', closePanel);
  panel.addEventListener('keydown', function (e) { if (e.key === 'Escape') closePanel(); });
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var q = input.value.trim();
    if (q) ask(q);
  });

  function closePanel() { panel.hidden = true; launch.hidden = false; launch.focus(); }

  function ask(question) {
    if (busy) return;
    busy = true; send.disabled = true; input.value = '';
    var chipRow = log.querySelector('.scb-chips'); if (chipRow) chipRow.remove();
    addUser(question);
    var typing = el('div', 'scb-msg scb-bot scb-typing', { 'aria-label': 'Typing' });
    typing.innerHTML = '<span></span><span></span><span></span>';
    log.append(typing); scrollDown();

    var answer = '', sources = [], bubble = null, failed = false;

    // The server streams one JSON object per line (NDJSON):
    //   {"type":"sources",...}  {"type":"token","text":"..."}  {"type":"done"}
    // Each token is added to the bubble as it arrives, so the answer
    // appears word by word, like ChatGPT.
    function handle(msg) {
      if (msg.type === 'sources') sources = msg.sources || [];
      else if (msg.type === 'token') {
        if (!bubble) { typing.remove(); bubble = addBot(''); }
        answer += msg.text;
        bubble.firstChild.textContent = answer;
        scrollDown();
      } else if (msg.type === 'error') { failed = true; typing.remove(); addError(msg.message); }
    }

    fetch(cfg.endpoint.replace(/\/$/, '') + '/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: question, history: history.slice(-cfg.maxHistory) })
    })
      .then(function (res) {
        if (!res.ok) {
          // Limits and input errors come back as plain JSON: {"error": "..."}
          return res.json().catch(function () { return {}; }).then(function (data) {
            failed = true; typing.remove();
            addError(data.error || 'Something went wrong. Please try again.');
          });
        }
        var reader = res.body.getReader(), decoder = new TextDecoder(), buffer = '';
        function read() {
          return reader.read().then(function (r) {
            if (r.done) return;
            buffer += decoder.decode(r.value, { stream: true });
            var lines = buffer.split('\n');
            buffer = lines.pop();            // keep any half-received line
            lines.forEach(function (line) { if (line.trim()) handle(JSON.parse(line)); });
            return read();
          });
        }
        return read();
      })
      .then(function () {
        if (failed) return;
        if (!bubble) { typing.remove(); addError('No answer came back. Please try again.'); return; }
        addSources(bubble, sources);
        history.push({ role: 'user', content: question }, { role: 'assistant', content: answer });
      })
      .catch(function () {
        typing.remove();
        addError('Could not reach the assistant. Check your connection and try again.');
      })
      .finally(function () { busy = false; send.disabled = false; input.focus(); });
  }

  // Text is always set with textContent, never innerHTML, so nothing in an
  // answer can inject HTML into the page.
  function addUser(text) {
    var m = el('div', 'scb-msg scb-user'); m.textContent = text; log.append(m); scrollDown();
  }
  function addBot(text, sources) {
    var m = el('div', 'scb-msg scb-bot');
    m.append(document.createTextNode(text));
    addSources(m, sources);
    log.append(m); scrollDown();
    return m;
  }
  function addSources(m, sources) {
    var links = (sources || []).filter(function (s) { return /^https?:\/\//.test(s.url); });
    if (!links.length) return;
    var src = el('span', 'scb-sources'); src.append('From: ');
    links.forEach(function (s, i) {
      if (i) src.append(', ');
      var a = el('a', '', { href: s.url }); a.textContent = s.title; src.append(a);
    });
    m.append(src); scrollDown();
  }
  function addError(text) {
    var m = el('div', 'scb-error'); m.textContent = text; log.append(m); scrollDown();
  }
  function scrollDown() { log.scrollTop = log.scrollHeight; }

  function el(tag, cls, attrs) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    for (var k in attrs || {}) n.setAttribute(k, attrs[k]);
    return n;
  }
})();
