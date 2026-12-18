// QRACON 證書查證：查詢與解密的共用核心。私有工具 repo 用同一套規則產生加密檔，兩邊必須逐字一致。
//
// 每份文件以「驗證編號＋本名」導出：
//   docId = SHA-256("qracon-verify:v2:id:" + 編號 + ":" + 本名) 的前 32 個十六進位字元
//   鑰匙  = PBKDF2-SHA-256(編號 + ":" + 本名, salt "qracon-verify:v2:key:" + docId, 120000 次) → AES-GCM 256
// 網站上只有加密檔，沒有任何對照表；編號或姓名不對，就找不到也解不開。

export const VERSION = 'v2';
export const ITERATIONS = 120000;
const enc = new TextEncoder();

// 編號：全形轉半形、轉大寫、只留 A–Z 與 0–9（O 與 0、I 與 1 都是不同字元，不互換）。
export function normalizeCode(raw) {
  return String(raw ?? '').normalize('NFKC').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

// 姓名：全形轉半形、去掉所有空白、英文不分大小寫；只取「・」或「·」前面的本名。
export function normalizeName(raw) {
  const name = String(raw ?? '').normalize('NFKC').split(/[・·•]/)[0];
  return name.replace(/\s+/g, '').toLowerCase();
}

export const isCode = (code) => /^[A-Z0-9]{6}$/.test(code);

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest('SHA-256', enc.encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function docId(code, name) {
  return (await sha256Hex(`qracon-verify:${VERSION}:id:${code}:${name}`)).slice(0, 32);
}

export async function pageId(id, docIndex, pageIndex) {
  return (await sha256Hex(`qracon-verify:${VERSION}:page:${id}:${docIndex}:${pageIndex}`)).slice(0, 32);
}

// 加密檔放在 data/前兩碼/完整 id.bin，避免單一資料夾檔案過多。
export const dataPath = (id) => `data/${id.slice(0, 2)}/${id}.bin`;

export async function deriveKey(code, name, id) {
  const material = await crypto.subtle.importKey('raw', enc.encode(`${code}:${name}`), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(`qracon-verify:${VERSION}:key:${id}`), iterations: ITERATIONS },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt'],
  );
}

// 檔案格式：前 12 bytes 是 IV，其後是 AES-GCM 密文（含驗證標籤）。
export async function decrypt(key, bytes) {
  const data = new Uint8Array(bytes);
  return crypto.subtle.decrypt({ name: 'AES-GCM', iv: data.slice(0, 12) }, key, data.slice(12));
}
