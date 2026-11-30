import { Capacitor } from '@capacitor/core';
import { TextToSpeech } from '@capacitor-community/text-to-speech';
import { SpeechRecognition } from '@capacitor-community/speech-recognition';

const logEl = document.getElementById('log');
const t0 = Date.now();
function log(msg, cls = '') {
  const line = document.createElement('div');
  if (cls) line.className = cls;
  line.textContent = `[${((Date.now() - t0) / 1000).toFixed(1)}s] ${msg}`;
  logEl.prepend(line);
}
const err = e => (e && (e.message || e.errorMessage || e.code)) || String(e);
document.getElementById('info').textContent =
  `Plateforme : ${Capacitor.getPlatform()} · natif : ${Capacitor.isNativePlatform()} · ${navigator.userAgent}`;
window.addEventListener('error', e => log('ERREUR JS : ' + e.message, 'ko'));
window.addEventListener('unhandledrejection', e => log('PROMESSE REJETÉE : ' + err(e.reason), 'ko'));

// ---- 1. Fichiers ----
const audio = new Audio();
for (const ev of ['loadedmetadata', 'playing', 'ended', 'stalled', 'suspend']) audio.addEventListener(ev, () => log(`audio : ${ev}${ev === 'loadedmetadata' ? ` (durée ${audio.duration.toFixed(2)} s)` : ''}`, ev === 'playing' || ev === 'ended' ? 'ok' : ''));
audio.addEventListener('error', () => log(`audio : ERREUR code ${audio.error?.code} ${audio.error?.message || ''}`, 'ko'));
async function playFile(src) {
  log(`Fichier ${src} : vérification…`);
  try {
    const r = await fetch(src);
    const type = r.headers.get('content-type') || '?';
    const isAudio = r.ok && /audio|octet-stream|mpeg|wav/.test(type);
    log(`  fetch → HTTP ${r.status}, type ${type}, ${(await r.clone().blob()).size} octets`, isAudio ? 'ok' : 'ko');
    if (!isAudio) { log('  → fichier ABSENT de l\'APK (génération ratée à la compilation ?)', 'ko'); return; }
  } catch (e) { log('  fetch impossible : ' + err(e), 'ko'); return; }
  audio.pause(); audio.src = src; audio.volume = 1;
  try { await audio.play(); log('  play() accepté', 'ok'); }
  catch (e) { log('  play() refusé : ' + err(e), 'ko'); }
}

// ---- 2. Synthèse ----
function webTTS(lang) {
  if (!('speechSynthesis' in window)) { log('speechSynthesis : ABSENT dans ce WebView', 'ko'); return; }
  const voices = speechSynthesis.getVoices();
  log(`speechSynthesis présent, ${voices.length} voix (${voices.filter(v => v.lang.startsWith(lang.slice(0, 2))).length} en ${lang})`);
  const u = new SpeechSynthesisUtterance(lang === 'fr-FR' ? 'Bonjour, ceci est un test.' : '你好');
  u.lang = lang;
  u.onstart = () => log('speechSynthesis : début', 'ok');
  u.onend = () => log('speechSynthesis : fin', 'ok');
  u.onerror = e => log('speechSynthesis : erreur ' + e.error, 'ko');
  speechSynthesis.speak(u);
}
async function nativeTTS(lang) {
  if (!Capacitor.isNativePlatform()) { log('Synthèse Android : seulement dans l\'APK', 'ko'); return; }
  try {
    const { supported } = await TextToSpeech.isLanguageSupported({ lang });
    log(`Moteur Android, ${lang} supporté : ${supported}`, supported ? 'ok' : 'ko');
    await TextToSpeech.speak({ text: lang === 'fr-FR' ? 'Bonjour, ceci est un test.' : '你好，这是一个测试。', lang, rate: 1, volume: 1, category: 'playback' });
    log('Synthèse Android terminée', 'ok');
  } catch (e) { log('Synthèse Android : ' + err(e), 'ko'); }
}
async function langs() {
  if (!Capacitor.isNativePlatform()) { log('Seulement dans l\'APK', 'ko'); return; }
  try {
    const { languages } = await TextToSpeech.getSupportedLanguages();
    log(`Moteur : ${languages.length} langues. fr : ${languages.filter(l => l.startsWith('fr')).join(', ') || 'aucune'} · zh : ${languages.filter(l => l.startsWith('zh') || l.startsWith('cmn')).join(', ') || 'aucune'}`);
    const { voices } = await TextToSpeech.getSupportedVoices();
    log(`Voix installées : ${voices.length} (zh : ${voices.filter(v => (v.lang || '').startsWith('zh')).length})`);
  } catch (e) { log('Langues : ' + err(e), 'ko'); }
}

// ---- 3. Reconnaissance ----
let sttLang = 'fr-FR';
const heard = document.getElementById('heard');
async function stt() {
  heard.textContent = '…';
  try {
    if (Capacitor.isNativePlatform()) {
      const { available } = await SpeechRecognition.available();
      log(`Reconnaissance disponible : ${available}`, available ? 'ok' : 'ko');
      if (!available) return;
      let p = await SpeechRecognition.checkPermissions();
      log('Permission micro : ' + p.speechRecognition);
      if (p.speechRecognition !== 'granted') { p = await SpeechRecognition.requestPermissions(); log('Après demande : ' + p.speechRecognition); }
      if (p.speechRecognition !== 'granted') return;
      log(`Écoute (${sttLang})… parle !`);
      const r = await SpeechRecognition.start({ language: sttLang, maxResults: 5, popup: false, partialResults: false });
      const m = r?.matches || [];
      log(`Résultats : ${JSON.stringify(m)}`, m.length ? 'ok' : 'ko');
      heard.textContent = m[0] || '(rien)';
    } else {
      const R = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!R) { log('Reconnaissance absente de ce navigateur', 'ko'); return; }
      const rec = new R(); rec.lang = sttLang; rec.maxAlternatives = 5;
      rec.onresult = e => { const m = [...e.results[0]].map(a => a.transcript); log('Résultats : ' + JSON.stringify(m), 'ok'); heard.textContent = m[0]; };
      rec.onerror = e => log('Erreur : ' + e.error, 'ko');
      rec.start(); log(`Écoute (${sttLang})…`);
    }
  } catch (e) { log('Reconnaissance : ' + err(e), 'ko'); heard.textContent = ''; }
}

document.body.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.langStt) {
    sttLang = b.dataset.langStt;
    document.querySelectorAll('[data-lang-stt]').forEach(x => x.classList.toggle('on', x === b));
    return;
  }
  const t = b.dataset.t;
  if (t === 'file') playFile(b.dataset.src);
  else if (t === 'web') webTTS(b.dataset.lang);
  else if (t === 'native') nativeTTS(b.dataset.lang);
  else if (t === 'langs') langs();
  else if (t === 'stt') stt();
  else if (t === 'copy') navigator.clipboard?.writeText(logEl.innerText).then(() => log('Journal copié', 'ok'), () => log('Copie impossible', 'ko'));
});
log('Appli démarrée');
