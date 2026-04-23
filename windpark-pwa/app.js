// SONABim WindPark Field — PWA JS
'use strict';

// ── Données mockées turbine E06 ──────────────────────────────────────────────
const TURBINE_DATA = {
  'E06': {
    ref: 'E06', status: 'warn',
    serial: 'GEH150-SN-2254-E06',
    install: '14/03/2022',
    hours: '32 418 h',
    alert: 'ALT-047 · Vibration anormale détectée sur roulement principal',
    lastIntervention: {
      date: '3 avr. 2026',
      label: 'Inspection rotor — vibration détectée sur roulement',
      tech: 'L. Moreau'
    },
    model: 'GE Haliade 150-6MW',
    operator: 'Eolien Maritime France',
  }
};

// ── État global ──────────────────────────────────────────────────────────────
let currentTurbine  = null;
let currentComponent = null;
let currentIntType  = null;
let currentResult   = null;
let pendingSync     = JSON.parse(localStorage.getItem('windpark-pending') || '[]');

// ── Navigation ───────────────────────────────────────────────────────────────
function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s => {
    s.classList.remove('active', 'slide-left');
  });
  document.getElementById(id).classList.add('active');
}

// ── Lecture des paramètres URL ────────────────────────────────────────────────
function parseURLParams() {
  const p = new URLSearchParams(window.location.search);
  return {
    turbine:   p.get('turbine'),
    component: p.get('component'),
    guid:      p.get('guid'),
    status:    p.get('status'),
  };
}

// ── Afficher la fiche composant ───────────────────────────────────────────────
function showComponentScreen(params) {
  const turbineId = params.turbine || 'E06';
  const td = TURBINE_DATA[turbineId] || TURBINE_DATA['E06'];
  currentTurbine   = td;
  currentComponent = params.component || 'Nacelle';

  // Header
  document.getElementById('header-turbine-id').textContent = turbineId;
  const badge = document.getElementById('header-status-badge');
  badge.textContent = td.status === 'warn' ? '⚠ ALERTE' : td.status === 'stop' ? '🔴 ARRÊT' : '✅ OK';
  badge.className   = 'status-badge ' + td.status;

  // Fiche composant
  document.getElementById('comp-name').textContent    = decodeURIComponent(currentComponent);
  document.getElementById('comp-turbine').textContent = turbineId + ' — ' + td.model;
  document.getElementById('comp-guid').textContent    = params.guid ? params.guid.slice(0,20) + '…' : '—';
  document.getElementById('comp-status').textContent  = td.status === 'warn' ? 'Alerte active' : td.status === 'stop' ? 'Arrêt' : 'En production';
  document.getElementById('comp-status').style.color  = td.status === 'warn' ? 'var(--yellow)' : td.status === 'stop' ? 'var(--red)' : 'var(--green)';
  document.getElementById('comp-serial').textContent  = td.serial;
  document.getElementById('comp-install').textContent = td.install;
  document.getElementById('comp-hours').textContent   = td.hours;

  // Alerte
  const alertCard = document.getElementById('card-alert');
  if (td.alert) {
    alertCard.style.display = 'flex';
    document.getElementById('alert-text').textContent = td.alert;
  } else {
    alertCard.style.display = 'none';
  }

  // Dernière intervention
  document.getElementById('last-int-date').textContent  = td.lastIntervention.date;
  document.getElementById('last-int-label').textContent = td.lastIntervention.label;
  document.getElementById('last-int-tech').textContent  = 'Tech : ' + td.lastIntervention.tech;

  showScreen('screen-component');
}

// ── Scanner QR ────────────────────────────────────────────────────────────────
async function startScanner() {
  showScreen('screen-scan');
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'environment' }
    });
    const video = document.getElementById('scan-video');
    video.srcObject = stream;

    // Utiliser BarcodeDetector si dispo, sinon message
    if ('BarcodeDetector' in window) {
      const detector = new BarcodeDetector({ formats: ['qr_code'] });
      const scan = async () => {
        try {
          const codes = await detector.detect(video);
          if (codes.length > 0) {
            stream.getTracks().forEach(t => t.stop());
            const url = new URL(codes[0].rawValue);
            const params = Object.fromEntries(url.searchParams);
            showComponentScreen(params);
            return;
          }
        } catch {}
        requestAnimationFrame(scan);
      };
      video.addEventListener('loadedmetadata', scan);
    } else {
      // Fallback : message + démo après 3s
      setTimeout(() => {
        stream.getTracks().forEach(t => t.stop());
        showComponentScreen({ turbine:'E06', component:'Nacelle%3ANacelle%3A8g88',
          guid:'2KjLh91pfD8uEnbHjz0xhv', status:'warn' });
      }, 3000);
    }
  } catch (err) {
    alert('Caméra non disponible : ' + err.message);
    showScreen('screen-home');
  }
}

// ── Formulaire intervention ───────────────────────────────────────────────────
function showForm(type) {
  currentIntType = type;
  currentResult  = null;
  document.getElementById('form-title').textContent =
    type === 'inspection' ? '🔍 Inspection' :
    type === 'remplacement' ? '🔧 Remplacement' : '⚙️ Réparation';

  // Reset checklist
  document.querySelectorAll('#checklist input').forEach(cb => cb.checked = false);
  document.getElementById('obs-text').value = '';
  document.getElementById('photo-preview').style.display = 'none';
  document.querySelectorAll('.btn-result').forEach(b => b.classList.remove('selected'));
  document.getElementById('btn-submit').disabled = true;

  showScreen('screen-form');
}

function checkFormReady() {
  const allChecked = [...document.querySelectorAll('#checklist input[data-required]')]
    .every(cb => cb.checked);
  const hasResult  = currentResult !== null;
  document.getElementById('btn-submit').disabled = !(allChecked && hasResult);
}

function submitIntervention() {
  const obs = document.getElementById('obs-text').value.trim();
  const entry = {
    id:        Date.now(),
    turbine:   currentTurbine.ref,
    component: currentComponent,
    type:      currentIntType,
    result:    currentResult,
    obs:       obs || 'RAS',
    date:      new Date().toLocaleString('fr-FR'),
    tech:      'Technicien terrain',
    synced:    navigator.onLine,
  };

  // Stocker localement
  const history = JSON.parse(localStorage.getItem('windpark-history') || '[]');
  history.unshift(entry);
  localStorage.setItem('windpark-history', JSON.stringify(history.slice(0, 50)));

  if (!entry.synced) {
    pendingSync.push(entry);
    localStorage.setItem('windpark-pending', JSON.stringify(pendingSync));
  }

  // Écran confirmation
  document.getElementById('confirm-detail').innerHTML =
    `Turbine <strong>${entry.turbine}</strong> · ${decodeURIComponent(entry.component)}<br>
     ${entry.type} · ${entry.date}<br>
     Résultat : ${entry.result === 'ok' ? '✅ RAS' : entry.result === 'warn' ? '⚠ Surveillance' : '🔴 Hors service'}`;

  const dot   = document.querySelector('.sync-dot');
  const label = document.getElementById('sync-label');
  if (entry.synced) {
    dot.classList.add('synced');
    label.textContent = '✓ Synchronisé avec le tableau de bord';
  } else {
    label.textContent = 'Hors ligne — synchronisation au retour au port';
  }

  showScreen('screen-confirm');

  // Tenter la synchro en arrière-plan si on revient en ligne
  window.addEventListener('online', trySync);
}

function trySync() {
  if (pendingSync.length === 0) return;
  // En production : POST vers l'API du dashboard
  console.log('[Sync] Envoi de', pendingSync.length, 'intervention(s) en attente');
  pendingSync = [];
  localStorage.setItem('windpark-pending', '[]');
  document.querySelector('.sync-dot')?.classList.add('synced');
  const label = document.getElementById('sync-label');
  if (label) label.textContent = '✓ Synchronisé avec le tableau de bord';
}

// ── Init ─────────────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {

  // Détecter si on arrive via QR code (paramètres dans l'URL)
  const params = parseURLParams();
  if (params.turbine) {
    showComponentScreen(params);
  } else {
    showScreen('screen-home');
  }

  // Hors ligne
  if (!navigator.onLine) document.getElementById('offline-badge').style.display = 'flex';
  window.addEventListener('offline', () => document.getElementById('offline-badge').style.display = 'flex');
  window.addEventListener('online',  () => { document.getElementById('offline-badge').style.display = 'none'; trySync(); });

  // Boutons home
  document.getElementById('btn-scan').addEventListener('click', startScanner);
  document.getElementById('btn-demo').addEventListener('click', () =>
    showComponentScreen({ turbine:'E06', component:'Nacelle%3ANacelle%3A8g88',
      guid:'2KjLh91pfD8uEnbHjz0xhv', status:'warn' }));

  // Retour
  document.getElementById('back-from-scan').addEventListener('click', () => {
    document.getElementById('scan-video').srcObject?.getTracks().forEach(t=>t.stop());
    showScreen('screen-home');
  });
  document.getElementById('back-from-component').addEventListener('click', () => showScreen('screen-home'));
  document.getElementById('back-from-form').addEventListener('click', () => showScreen('screen-component'));

  // Actions intervention
  document.querySelectorAll('.btn-action').forEach(btn => {
    btn.addEventListener('click', () => showForm(btn.dataset.type));
  });

  // Checklist
  document.querySelectorAll('#checklist input').forEach(cb =>
    cb.addEventListener('change', checkFormReady));

  // Résultat
  document.querySelectorAll('.btn-result').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.btn-result').forEach(b => b.classList.remove('selected'));
      btn.classList.add('selected');
      currentResult = btn.dataset.result;
      checkFormReady();
    });
  });

  // Photo
  document.getElementById('photo-input').addEventListener('change', e => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      const img = document.getElementById('photo-preview');
      img.src = ev.target.result;
      img.style.display = 'block';
    };
    reader.readAsDataURL(file);
  });

  // Submit
  document.getElementById('btn-submit').addEventListener('click', submitIntervention);

  // Nouveau scan
  document.getElementById('btn-new-scan').addEventListener('click', () => showScreen('screen-home'));

  // Service Worker
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(console.warn);
  }
});
