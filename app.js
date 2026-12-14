const $ = id => document.getElementById(id);
let messages = [];
let pending = null;

async function models() {
  try {
    const response = await fetch('/api/models');
    const data = await response.json();
    if (!response.ok) throw Error(data.error);
    const previous = $('model').value;
    $('model').replaceChildren(...data.models.map(model => new Option(model.name, model.name)));
    if (data.models.some(model => model.name === previous)) $('model').value = previous;
    $('status').textContent = data.models.length ? 'Local model server connected.' : 'No models installed. Pull a model using Ollama.';
  } catch (error) {
    $('status').textContent = error.message;
  }
}

function draw() {
  $('conversation').replaceChildren(...messages.map(message => {
    const box = document.createElement('div');
    box.className = 'panel';
    const role = document.createElement('strong');
    role.textContent = message.role;
    const content = document.createElement('p');
    content.textContent = message.content;
    box.append(role, content);
    return box;
  }));
}

function updateControls() {
  const waiting = pending !== null;
  $('send').disabled = waiting;
  $('model').disabled = waiting;
  $('refresh').disabled = waiting;
  $('stop').hidden = !waiting;
}

async function send() {
  if (pending) return;
  const content = $('prompt').value.trim();
  const model = $('model').value;
  if (!content || !model) {
    $('status').textContent = 'Connect a model and enter a message first.';
    return;
  }
  const message = {role: 'user', content};
  const controller = new AbortController();
  pending = {controller, message};
  messages.push(message);
  draw();
  $('prompt').value = '';
  updateControls();
  $('status').textContent = 'Waiting for the local model…';
  try {
    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({model, messages}),
      signal: controller.signal,
    });
    const data = await response.json();
    if (pending?.controller !== controller) return;
    if (!response.ok) throw Error(data.error);
    if (typeof data.message?.content !== 'string') throw Error('The local model returned no message.');
    messages.push({role: 'assistant', content: data.message.content});
    draw();
    $('status').textContent = 'Local response received.';
  } catch (error) {
    if (pending?.controller !== controller) return;
    messages.pop();
    if (!$('prompt').value) $('prompt').value = content;
    draw();
    $('status').textContent = error.message;
  } finally {
    if (pending?.controller === controller) {
      pending = null;
      updateControls();
    }
  }
}

function stop() {
  const request = pending;
  if (!request) return null;
  pending = null;
  request.controller.abort();
  updateControls();
  return request.message;
}

$('send').onclick = send;
$('refresh').onclick = models;
$('stop').onclick = () => {
  const message = stop();
  if (!message) return;
  messages.pop();
  if (!$('prompt').value) $('prompt').value = message.content;
  draw();
  $('status').textContent = 'Stopped waiting for the response.';
};
$('clear').onclick = () => {
  stop();
  messages = [];
  draw();
  $('status').textContent = 'Conversation cleared.';
};
$('export').onclick = () => {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([JSON.stringify(messages, null, 2)], {type: 'application/json'}));
  link.download = 'conversation.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
};
models();
