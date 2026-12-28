/* 비밀번호 잠금: 비밀번호 → PBKDF2(SHA-256, 25만 번) → AES-GCM 256으로 잠그고 푼다.
   잠근 결과 {s: 소금, i: 초기값, c: 암호문}은 모두 base64 글자라 공개 파일에 둬도 된다.
   비밀번호가 틀리면 decrypt가 실패(throw)한다. */
window.LogLock = (() => {
  const ITER = 250000;
  const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]); return btoa(s); };
  const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const cache = new Map();   // 같은 비밀번호·소금 조합은 한 번만 계산
  async function keyOf(pw, salt) {
    const id = pw + '\u0000' + b64(salt);
    if (cache.has(id)) return cache.get(id);
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']);
    const key = await crypto.subtle.deriveKey({name: 'PBKDF2', salt, iterations: ITER, hash: 'SHA-256'}, base, {name: 'AES-GCM', length: 256}, false, ['encrypt', 'decrypt']);
    cache.set(id, key);
    return key;
  }
  async function encrypt(obj, pw) {
    const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({name: 'AES-GCM', iv}, await keyOf(pw, salt), new TextEncoder().encode(JSON.stringify(obj)));
    return {s: b64(salt), i: b64(iv), c: b64(new Uint8Array(ct))};
  }
  async function decrypt(box, pw) {
    const pt = await crypto.subtle.decrypt({name: 'AES-GCM', iv: unb64(box.i)}, await keyOf(pw, unb64(box.s)), unb64(box.c));
    return JSON.parse(new TextDecoder().decode(pt));
  }
  async function check(box, pw) { try { await decrypt(box, pw); return true; } catch (e) { return false; } }
  return {encrypt, decrypt, check};
})();
