import { normalizeCode, normalizeName, isCode, docId, pageId, dataPath, deriveKey, decrypt } from './core.js';

const form = document.querySelector('#form');
const codeInput = document.querySelector('#code');
const nameInput = document.querySelector('#name');
const serial = document.querySelector('#serial');
const errorBox = document.querySelector('#form-error');
const submit = document.querySelector('#submit');
const result = document.querySelector('#result');
const template = document.querySelector('#doc-template');
let objectUrls = [];
let busy = false;

// 輸入時把編號同步印到票券右上角的 No.，未輸入的位數用橫線補滿。
function paintSerial() {
  const code = normalizeCode(codeInput.value).slice(0, 6);
  serial.textContent = code.padEnd(6, '–');
}
codeInput.addEventListener('input', paintSerial);

// 網址可帶 ?code=，方便寄信時附上連結；姓名一律由查詢者自己輸入。
const preset = normalizeCode(new URLSearchParams(location.search).get('code'));
if (preset) { codeInput.value = preset; paintSerial(); }

function clearResult() {
  objectUrls.forEach((url) => URL.revokeObjectURL(url));
  objectUrls = [];
  result.replaceChildren();
}

function showMessage(kind, title, lines) {
  clearResult();
  const box = document.createElement('div');
  box.className = `notice notice--${kind}`;
  const h = document.createElement('h2');
  h.textContent = title;
  box.append(h);
  if (lines.length) {
    const list = document.createElement('ul');
    for (const line of lines) {
      const li = document.createElement('li');
      li.textContent = line;
      list.append(li);
    }
    box.append(list);
  }
  result.append(box);
  result.hidden = false;
}

async function fetchBytes(path) {
  const response = await fetch(path, { cache: 'no-cache' });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.arrayBuffer();
}

function renderDoc(doc, code, index) {
  const node = template.content.firstElementChild.cloneNode(true);
  node.querySelector('.doc__issuer').textContent = `QRACON ${doc.year} 學生量子電腦年會`;
  node.querySelector('.doc__code').textContent = code;
  node.querySelector('.doc__title').textContent = doc.label;
  node.querySelector('.doc__holder').textContent = doc.holder;
  node.querySelector('.doc__year').textContent = doc.year;
  node.querySelector('.doc__date').textContent = doc.issued;
  node.querySelector('.doc__pages').textContent = `${doc.pages} 頁`;
  node.dataset.index = String(index);
  const list = node.querySelector('.pages');
  for (let p = 0; p < doc.pages; p += 1) {
    const item = document.createElement('li');
    item.className = 'page is-loading';
    const frame = document.createElement('div');
    frame.className = 'page__paper';
    const caption = document.createElement('p');
    caption.className = 'page__no tnum';
    caption.textContent = `${String(p + 1).padStart(2, '0')} / ${String(doc.pages).padStart(2, '0')}`;
    item.append(frame, caption);
    list.append(item);
  }
  return node;
}

// 頁面依序解密：第一頁最快出現，後面的頁面接著補上。
async function loadPages(node, id, key, docIndex, doc) {
  const items = node.querySelectorAll('.page');
  for (let p = 0; p < doc.pages; p += 1) {
    const item = items[p];
    try {
      const bytes = await fetchBytes(dataPath(await pageId(id, docIndex, p)));
      if (!bytes) throw new Error('missing page');
      const plain = await decrypt(key, bytes);
      const url = URL.createObjectURL(new Blob([plain], { type: doc.mime || 'image/webp' }));
      objectUrls.push(url);
      const img = new Image();
      img.alt = `${doc.label} 第 ${p + 1} 頁`;
      img.decoding = 'async';
      img.src = url;
      const link = document.createElement('a');
      link.href = url;
      link.target = '_blank';
      link.rel = 'noopener';
      link.title = '在新分頁開啟原尺寸';
      link.append(img);
      item.querySelector('.page__paper').append(link);
    } catch {
      item.querySelector('.page__paper').textContent = '這一頁暫時無法載入，請重新查詢。';
    } finally {
      item.classList.remove('is-loading');
    }
  }
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (busy) return;
  const code = normalizeCode(codeInput.value);
  const name = normalizeName(nameInput.value);
  errorBox.textContent = '';
  if (!isCode(code)) { errorBox.textContent = '驗證編號是 6 碼英文字母與數字，請再確認。'; codeInput.focus(); return; }
  if (!name) { errorBox.textContent = '請填入文件上的本名。'; nameInput.focus(); return; }

  busy = true;
  submit.disabled = true;
  submit.firstElementChild.textContent = '查證中…';
  try {
    const id = await docId(code, name);
    const bytes = await fetchBytes(dataPath(id));
    if (!bytes) {
      showMessage('miss', '查無符合的文件', [
        `編號 ${code} 與這個姓名的組合，不在主辦單位的發出紀錄中。`,
        '請確認編號的每一個字元，特別是 0 與 O、1 與 I 與 L。',
        '姓名請填文件上的本名，不要加暱稱或空格。',
        '仍然查不到，請來信 sqcs12345@gmail.com，附上編號與本名。',
      ]);
      return;
    }
    const key = await deriveKey(code, name, id);
    let manifest;
    try {
      manifest = JSON.parse(new TextDecoder().decode(await decrypt(key, bytes)));
    } catch {
      showMessage('miss', '查無符合的文件', ['編號或姓名不符，請再確認一次。']);
      return;
    }
    clearResult();
    const heading = document.createElement('p');
    heading.className = 'result__lead';
    heading.textContent = manifest.docs.length > 1 ? `找到 ${manifest.docs.length} 份文件` : '找到 1 份文件';
    result.append(heading);
    const nodes = manifest.docs.map((doc, i) => renderDoc(doc, code, i));
    result.append(...nodes);
    result.hidden = false;
    result.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    for (let i = 0; i < nodes.length; i += 1) await loadPages(nodes[i], id, key, i, manifest.docs[i]);
  } catch {
    showMessage('error', '暫時無法查詢', ['網路連線或網站暫時有問題，請稍後再試一次。']);
  } finally {
    busy = false;
    submit.disabled = false;
    submit.firstElementChild.textContent = '查證';
  }
});
