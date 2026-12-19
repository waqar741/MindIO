export function isSupportedPage(value) {
  try {
    const u = new URL(value);
    return ['http:', 'https:'].includes(u.protocol)
      && !['chromewebstore.google.com', 'chrome.google.com'].includes(u.hostname);
  } catch {
    return false;
  }
}

// Executed in the tab's isolated world. Must not use imported variables.
export function inspectPage(mode) {
  if (!['inspect', 'highlight', 'clear'].includes(mode)) {
    return {ok: false, error: 'Unsupported action.'};
  }
  const slot = Symbol.for('mind-io-private-highlight');
  const old = globalThis[slot];
  if (typeof old === 'function') old();
  if (mode === 'clear') return {ok: true, cleared: true};
  const root = document.documentElement;
  if (!root) return {ok: false, error: 'The page is still loading.'};
  const counts = {links: 0, buttons: 0, inputs: 0, other: 0};
  const markers = [];
  const candidates = document.querySelectorAll(
    'button,a[href],input:not([type="hidden"]):not([type="password"]),select,textarea,[role="button"],[role="link"]'
  );
  const limit = 3000;
  for (let i = 0; i < Math.min(candidates.length, limit); i++) {
    const el = candidates[i];
    if (el.closest('[inert],[aria-hidden="true"]') || el.matches('input[type="password" i]')) continue;
    const style = getComputedStyle(el);
    if (style.visibility !== 'visible' || style.display === 'none' || style.opacity === '0') continue;
    const r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4 || r.right <= 0 || r.bottom <= 0 || r.left >= innerWidth || r.top >= innerHeight) continue;
    let kind = 'other';
    const tag = el.tagName.toLowerCase();
    if (tag === 'a' || el.getAttribute('role') === 'link') kind = 'links';
    else if (tag === 'button' || el.getAttribute('role') === 'button' || el.matches('input[type="submit" i],input[type="button" i],input[type="reset" i]')) kind = 'buttons';
    else if (['input', 'select', 'textarea'].includes(tag)) kind = 'inputs';
    counts[kind]++;
    if (mode === 'highlight' && markers.length < 30) {
      markers.push({left: Math.max(0,r.left), top: Math.max(0,r.top), right: Math.min(innerWidth,r.right), bottom: Math.min(innerHeight,r.bottom)});
    }
  }
  if (markers.length) {
    const host = document.createElement('div');
    host.setAttribute('aria-hidden', 'true');
    Object.assign(host.style,{all:'initial',position:'fixed',inset:'0',zIndex:'2147483647',pointerEvents:'none'});
    const shadow = host.attachShadow({mode:'closed'});
    for (const [index, r] of markers.entries()) {
      const marker = document.createElement('div');
      Object.assign(marker.style,{
        position:'absolute',left:r.left+'px',top:r.top+'px',width:(r.right-r.left)+'px',height:(r.bottom-r.top)+'px',
        border:'2px solid #38bdf8',borderRadius:'4px',boxSizing:'border-box',pointerEvents:'none'
      });
      const badge = document.createElement('span');
      badge.textContent = String(index+1);
      Object.assign(badge.style,{display:'inline-block',background:'#0c4a6e',color:'#fff',font:'bold 11px system-ui',padding:'1px 4px',borderRadius:'3px'});
      marker.append(badge);
      shadow.append(marker);
    }
    root.append(host);
    const escape = e => { if (e.key === 'Escape') cleanup(); };
    const timer = setTimeout(cleanup,10000);
    function cleanup() {
      clearTimeout(timer);
      host.remove();
      window.removeEventListener('scroll',cleanup,true);
      window.removeEventListener('resize',cleanup);
      window.removeEventListener('keydown',escape);
      delete globalThis[slot];
    }
    globalThis[slot] = cleanup;
    window.addEventListener('scroll',cleanup,{capture:true,passive:true,once:true});
    window.addEventListener('resize',cleanup,{once:true});
    window.addEventListener('keydown',escape);
  }
  return {ok:true,counts,highlighted:markers.length,truncated:candidates.length>limit};
}

/**
 * Observes visible interactive controls and stores opaque snapshot references in memory.
 * Never reads input/password values. Executed in the tab's isolated world.
 */
export function observeControls(snapshotId, highlight = false) {
  const root = document.documentElement;
  if (!root) return {ok: false, error: 'The page is still loading.'};
  const snapSlot = Symbol.for('mind-io-snapshot');
  const hlSlot = Symbol.for('mind-io-private-highlight');
  const oldHl = globalThis[hlSlot];
  if (typeof oldHl === 'function') oldHl();

  const blockedTypes = new Set(['password', 'hidden', 'file', 'submit', 'button', 'reset', 'image']);
  const sensitivePattern = /(passw|otp|one[-_ ]?time|secret|cvv|cvc|card|iban|ssn|token)/i;
  const candidates = document.querySelectorAll(
    'input:not([type="hidden"]),select,textarea,button,a[href],[role="button"],[role="link"]'
  );
  const elements = new Map();
  const controls = [];
  const markers = [];

  for (let i = 0; i < Math.min(candidates.length, 3000) && controls.length < 30; i++) {
    const el = candidates[i];
    if (el.closest('[inert],[aria-hidden="true"]')) continue;
    const style = getComputedStyle(el);
    if (style.visibility !== 'visible' || style.display === 'none' || style.opacity === '0') continue;
    const r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4 || r.right <= 0 || r.bottom <= 0 || r.left >= innerWidth || r.top >= innerHeight) continue;

    const tag = el.tagName.toLowerCase();
    const type = tag === 'input' ? (el.getAttribute('type') || 'text').toLowerCase() : '';
    let kind = 'other';
    if (tag === 'input' || tag === 'textarea' || tag === 'select') kind = tag;
    else if (tag === 'button' || el.getAttribute('role') === 'button') kind = 'button';
    else if (tag === 'a' || el.getAttribute('role') === 'link') kind = 'link';

    const labelEl = el.id ? document.querySelector(`label[for="${CSS.escape(el.id)}"]`) : null;
    const rawLabel = (
      el.getAttribute('aria-label') ||
      labelEl?.textContent ||
      el.getAttribute('placeholder') ||
      el.getAttribute('name') ||
      (kind === 'button' || kind === 'link' ? el.textContent : '') ||
      ''
    ).replace(/\s+/g, ' ').trim().slice(0, 80);

    const autoComplete = (el.getAttribute('autocomplete') || '').toLowerCase();
    const sensitive = blockedTypes.has(type) ||
      sensitivePattern.test(rawLabel) ||
      sensitivePattern.test(el.getAttribute('name') || '') ||
      sensitivePattern.test(autoComplete);

    const id = controls.length + 1;
    const entry = {id, kind, type, label: rawLabel, sensitive};
    if (kind === 'select' && !sensitive && el.options) {
      entry.options = Array.from(el.options).slice(0, 20).map(o => String(o.text || o.value || '').trim().slice(0, 60));
    }
    elements.set(id, {el, kind, type, sensitive});
    controls.push(entry);
    if (highlight) {
      markers.push({id, left: Math.max(0,r.left), top: Math.max(0,r.top), right: Math.min(innerWidth,r.right), bottom: Math.min(innerHeight,r.bottom)});
    }
  }

  globalThis[snapSlot] = {snapshotId, origin: location.origin, elements};

  if (highlight && markers.length) {
    const host = document.createElement('div');
    host.setAttribute('aria-hidden', 'true');
    Object.assign(host.style,{all:'initial',position:'fixed',inset:'0',zIndex:'2147483647',pointerEvents:'none'});
    const shadow = host.attachShadow({mode:'closed'});
    for (const r of markers) {
      const marker = document.createElement('div');
      Object.assign(marker.style,{
        position:'absolute',left:r.left+'px',top:r.top+'px',width:(r.right-r.left)+'px',height:(r.bottom-r.top)+'px',
        border:'2px solid #38bdf8',borderRadius:'4px',boxSizing:'border-box',pointerEvents:'none'
      });
      const badge = document.createElement('span');
      badge.textContent = String(r.id);
      Object.assign(badge.style,{display:'inline-block',background:'#0c4a6e',color:'#fff',font:'bold 11px system-ui',padding:'1px 4px',borderRadius:'3px'});
      marker.append(badge);
      shadow.append(marker);
    }
    root.append(host);
    const escape = e => { if (e.key === 'Escape') cleanup(); };
    const timer = setTimeout(cleanup,10000);
    function cleanup() {
      clearTimeout(timer);
      host.remove();
      window.removeEventListener('scroll',cleanup,true);
      window.removeEventListener('resize',cleanup);
      window.removeEventListener('keydown',escape);
      delete globalThis[hlSlot];
    }
    globalThis[hlSlot] = cleanup;
    window.addEventListener('scroll',cleanup,{capture:true,passive:true,once:true});
    window.addEventListener('resize',cleanup,{once:true});
    window.addEventListener('keydown',escape);
  }

  return {ok: true, snapshotId, origin: location.origin, controls, truncated: candidates.length > 3000};
}

/**
 * Extracts bounded visible text from main document on explicit user click.
 * Excludes form field values, scripts, styles, and hidden elements.
 */
export function readPageText(maxChars = 3500) {
  const clone = document.body?.cloneNode(true);
  if (!clone) return {ok: false, error: 'Page body unavailable.'};
  for (const el of clone.querySelectorAll('script,style,noscript,input,textarea,select,[aria-hidden="true"]')) {
    el.remove();
  }
  const text = (clone.innerText || clone.textContent || '').replace(/\s+/g, ' ').trim().slice(0, maxChars);
  return {ok: true, origin: location.origin, text, truncated: text.length >= maxChars};
}

/**
 * Applies user-approved draft fills strictly matching snapshotId and origin.
 * Never fills sensitive/password/hidden fields and never clicks submit.
 */
export function applyDraftFill({snapshotId, origin, fills}) {
  if (!Array.isArray(fills) || !fills.length) return {ok: false, error: 'No fields to fill.'};
  const snapSlot = Symbol.for('mind-io-snapshot');
  const snap = globalThis[snapSlot];
  if (!snap || snap.snapshotId !== snapshotId || snap.origin !== location.origin || origin !== location.origin) {
    return {ok: false, error: 'Page changed since observation. Click Observe/Read again.'};
  }
  const filled = [];
  const skipped = [];

  for (const item of fills) {
    const rec = snap.elements.get(Number(item?.elementId));
    if (!rec || !rec.el?.isConnected) {
      skipped.push({elementId: item?.elementId, reason: 'stale-element'});
      continue;
    }
    if (rec.sensitive || !['input', 'textarea', 'select'].includes(rec.kind)) {
      skipped.push({elementId: item?.elementId, reason: 'sensitive-or-blocked'});
      continue;
    }
    const el = rec.el;
    const value = String(item.value ?? '').slice(0, 500);
    if (rec.kind === 'select') {
      const target = value.trim().toLowerCase();
      const match = Array.from(el.options).find(o =>
        o.value.toLowerCase() === target || o.text.trim().toLowerCase() === target
      );
      if (!match) {
        skipped.push({elementId: item.elementId, reason: 'option-not-found'});
        continue;
      }
      el.value = match.value;
    } else if (rec.type === 'checkbox') {
      el.checked = ['true', 'yes', '1', 'checked'].includes(value.trim().toLowerCase());
    } else {
      const proto = rec.kind === 'textarea' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
      if (setter) setter.call(el, value);
      else el.value = value;
    }
    el.dispatchEvent(new Event('input', {bubbles: true}));
    el.dispatchEvent(new Event('change', {bubbles: true}));
    const prevOutline = el.style.outline;
    el.style.outline = '2px solid #22c55e';
    setTimeout(() => { el.style.outline = prevOutline; }, 2500);
    filled.push(Number(item.elementId));
  }

  return {ok: filled.length > 0, filled, skipped};
}
