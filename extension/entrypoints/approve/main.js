const id = location.hash.slice(1);
let answered = false;
let armedAt = 0;

function answer(value) {
  if (answered) return;
  if (value !== 'deny' && Date.now() < armedAt) return;
  answered = true;
  browser.runtime.sendMessage({ type: 'approval-answer', id, answer: value }).finally(() => window.close());
}

function show(request) {
  if (!request) {
    document.getElementById('heading').textContent = 'This request has ended';
    document.getElementById('note').textContent = 'The agent stopped waiting, or the script already ran. You can close this window.';
    return;
  }
  document.getElementById('tabTitle').textContent = request.title || '(untitled tab)';
  document.getElementById('tabUrl').textContent = request.url;
  document.getElementById('world').hidden = request.world !== 'MAIN';
  document.getElementById('script').textContent = request.script;
  const always = document.getElementById('always');
  if (request.site) {
    always.textContent = `Always run on ${new URL(request.site).host}`;
    always.hidden = false;
  }
  for (const el of ['request', 'script', 'actions']) document.getElementById(el).hidden = false;
  armedAt = Date.now() + 400;
  document.getElementById('deny').focus();
}

document.getElementById('once').addEventListener('click', () => answer('once'));
document.getElementById('always').addEventListener('click', () => answer('always'));
document.getElementById('deny').addEventListener('click', () => answer('deny'));
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') answer('deny'); });

browser.runtime.sendMessage({ type: 'approval-request', id }).then(show, () => show(null));
setInterval(() => browser.runtime.sendMessage({ type: 'approval-keepalive', id }).catch(() => {}), 20_000);
