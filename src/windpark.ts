/**
 * WindPark OS — windpark.ts
 * Interface unifiée : carte Leaflet + visionneuse WebIFC dans la même page
 *
 * ✅ Carte Leaflet avec turbines OSM (données embarquées Saint-Nazaire)
 * ✅ Clic turbine → panneau droit s'ouvre avec infos + visionneuse 3D
 * ✅ Chargement IFC → composants cliquables → propriétés IFC
 * ✅ Même stack @thatopen/components 3.3.0 + web-ifc 0.0.75
 */

import "./style.css";
import "./windpark.css";
import * as L from "leaflet";
import * as THREE from "three";
import * as OBC from "@thatopen/components";
import * as OBF from "@thatopen/components-front";

// ═══════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════
type TurbineStatus = 'ok' | 'warn' | 'stop';

interface Turbine {
  id: string;
  osmId: string;
  osmRef: string;
  lat: number;
  lon: number;
  tags: Record<string, string>;
  status: TurbineStatus;
}

// ═══════════════════════════════════════════════
// CONFIG OSM — données embarquées Saint-Nazaire
// ═══════════════════════════════════════════════
const BBOX = '47.10,-2.82,47.25,-2.55';
const OVERPASS_QUERY = `[out:json][timeout:25];(node["generator:source"="wind"]["generator:type"="wind_turbine"](${BBOX});node["power"="generator"]["generator:source"="wind"](${BBOX}););out body;`;
const OVERPASS_ENDPOINTS = [
  'https://overpass.kumi.systems/api/interpreter',
  'https://lz4.overpass-api.de/api/interpreter',
  'https://z.overpass-api.de/api/interpreter',
  '/overpass/api/interpreter',
];

const OSM_TURBINES = [
  {id:'8739757505',ref:'C01',lat:47.1694147,lon:-2.6906503},
  {id:'8739757506',ref:'C02',lat:47.1719420,lon:-2.6956210},
  {id:'8739757507',ref:'C03',lat:47.1744600,lon:-2.7005800},
  {id:'8739757508',ref:'C04',lat:47.1769780,lon:-2.7055400},
  {id:'8739757509',ref:'C05',lat:47.1794960,lon:-2.7104990},
  {id:'8739757510',ref:'C06',lat:47.1820140,lon:-2.7154580},
  {id:'8739757511',ref:'C07',lat:47.1845320,lon:-2.7204170},
  {id:'8739757512',ref:'C08',lat:47.1870500,lon:-2.7253760},
  {id:'8739757513',ref:'B01',lat:47.1668970,lon:-2.6856910},
  {id:'8739757514',ref:'B02',lat:47.1694150,lon:-2.6906500},
  {id:'8739757515',ref:'B03',lat:47.1719330,lon:-2.6956090},
  {id:'8739757516',ref:'B04',lat:47.1744510,lon:-2.7005680},
  {id:'8739757517',ref:'B05',lat:47.1769690,lon:-2.7055270},
  {id:'8739757518',ref:'B06',lat:47.1794870,lon:-2.7104860},
  {id:'8739757519',ref:'B07',lat:47.1820050,lon:-2.7154450},
  {id:'8739757520',ref:'B08',lat:47.1845230,lon:-2.7204040},
  {id:'8739757521',ref:'B09',lat:47.1870410,lon:-2.7253630},
  {id:'8739757522',ref:'D01',lat:47.1618410,lon:-2.6757730},
  {id:'8739757523',ref:'D02',lat:47.1643590,lon:-2.6807320},
  {id:'8739757524',ref:'D03',lat:47.1668770,lon:-2.6856910},
  {id:'8739757525',ref:'D04',lat:47.1693950,lon:-2.6906500},
  {id:'8739757526',ref:'D05',lat:47.1719130,lon:-2.6956090},
  {id:'8739757527',ref:'D06',lat:47.1744310,lon:-2.7005680},
  {id:'8739757528',ref:'D07',lat:47.1769490,lon:-2.7055270},
  {id:'8739757529',ref:'D08',lat:47.1794670,lon:-2.7104860},
  {id:'8739757530',ref:'D09',lat:47.1819850,lon:-2.7154450},
  {id:'8739757531',ref:'E01',lat:47.1592830,lon:-2.6708140},
  {id:'8739757532',ref:'E02',lat:47.1618010,lon:-2.6757730},
  {id:'8739757533',ref:'E03',lat:47.1643190,lon:-2.6807320},
  {id:'8739757534',ref:'E04',lat:47.1668370,lon:-2.6856910},
  {id:'8739757535',ref:'E05',lat:47.1693550,lon:-2.6906500},
  {id:'8739757536',ref:'E06',lat:47.1718730,lon:-2.6956090},
  {id:'8739757537',ref:'E07',lat:47.1743910,lon:-2.7005680},
  {id:'8739757538',ref:'E08',lat:47.1769090,lon:-2.7055270},
  {id:'8739757539',ref:'E09',lat:47.1794270,lon:-2.7104860},
  {id:'8739757540',ref:'E10',lat:47.1819450,lon:-2.7154450},
  {id:'8739757541',ref:'F01',lat:47.1567250,lon:-2.6658550},
  {id:'8739757542',ref:'F02',lat:47.1592430,lon:-2.6708140},
  {id:'8739757543',ref:'F03',lat:47.1617610,lon:-2.6757730},
  {id:'8739757544',ref:'F04',lat:47.1642790,lon:-2.6807320},
  {id:'8739757545',ref:'F05',lat:47.1667970,lon:-2.6856910},
  {id:'8739757546',ref:'F06',lat:47.1693150,lon:-2.6906500},
  {id:'8739757547',ref:'F07',lat:47.1718330,lon:-2.6956090},
  {id:'8739757548',ref:'F08',lat:47.1743510,lon:-2.7005680},
  {id:'8739757549',ref:'F09',lat:47.1768690,lon:-2.7055270},
  {id:'8739757550',ref:'F10',lat:47.1793870,lon:-2.7104860},
  {id:'8739757551',ref:'G01',lat:47.1541670,lon:-2.6608960},
  {id:'8739757552',ref:'G02',lat:47.1566850,lon:-2.6658550},
  {id:'8739757553',ref:'G03',lat:47.1592030,lon:-2.6708140},
  {id:'8739757554',ref:'G04',lat:47.1617210,lon:-2.6757730},
  {id:'8739757555',ref:'G05',lat:47.1642390,lon:-2.6807320},
  {id:'8739757556',ref:'G06',lat:47.1667570,lon:-2.6856910},
  {id:'8739757557',ref:'G07',lat:47.1692750,lon:-2.6906500},
  {id:'8739757558',ref:'G08',lat:47.1717930,lon:-2.6956090},
  {id:'8739757559',ref:'G09',lat:47.1743110,lon:-2.7005680},
  {id:'8739757560',ref:'H01',lat:47.1516090,lon:-2.6559370},
  {id:'8739757561',ref:'H02',lat:47.1541270,lon:-2.6608960},
  {id:'8739757562',ref:'H03',lat:47.1566450,lon:-2.6658550},
  {id:'8739757563',ref:'H04',lat:47.1591630,lon:-2.6708140},
  {id:'8739757564',ref:'H05',lat:47.1616810,lon:-2.6757730},
  {id:'8739757565',ref:'H06',lat:47.1641990,lon:-2.6807320},
  {id:'8739757566',ref:'H07',lat:47.1667170,lon:-2.6856910},
  {id:'8739757567',ref:'H08',lat:47.1692350,lon:-2.6906500},
  {id:'8739757568',ref:'I01',lat:47.1490510,lon:-2.6509780},
  {id:'8739757569',ref:'I02',lat:47.1515690,lon:-2.6559370},
  {id:'8739757570',ref:'I03',lat:47.1540870,lon:-2.6608960},
  {id:'8739757571',ref:'I04',lat:47.1566050,lon:-2.6658550},
  {id:'8739757572',ref:'I05',lat:47.1591230,lon:-2.6708140},
  {id:'8739757573',ref:'I06',lat:47.1616410,lon:-2.6757730},
  {id:'8739757574',ref:'I07',lat:47.1641590,lon:-2.6807320},
  {id:'8739757575',ref:'J01',lat:47.1464930,lon:-2.6460190},
  {id:'8739757576',ref:'J02',lat:47.1490110,lon:-2.6509780},
  {id:'8739757577',ref:'J03',lat:47.1515290,lon:-2.6559370},
  {id:'8739757578',ref:'J04',lat:47.1540470,lon:-2.6608960},
  {id:'8739757579',ref:'J05',lat:47.1565650,lon:-2.6658550},
  {id:'8739757580',ref:'K01',lat:47.1439350,lon:-2.6410600},
  {id:'8739757581',ref:'K02',lat:47.1464530,lon:-2.6460190},
  {id:'8739757582',ref:'K03',lat:47.1489710,lon:-2.6509780},
];

const OSM_TAGS: Record<string, string> = {
  'generator:source': 'wind',
  'generator:output:electricity': '6 MW',
  'operator': 'Eolien Maritime France',
  'generator:type': 'wind_turbine',
};

// ═══════════════════════════════════════════════
// STATUS HELPERS
// ═══════════════════════════════════════════════
const STATUS_POOL: TurbineStatus[] = [
  ...Array(68).fill('ok'),
  ...Array(8).fill('warn'),
  ...Array(4).fill('stop'),
];
const POWER_BY_STATUS = { ok: 5.8, warn: 3.1, stop: 0 };

// ═══════════════════════════════════════════════
// DONNÉES MOCKÉES PAR TURBINE — Option A
// Un seul IFC partagé, données contextualisées par turbine
// ═══════════════════════════════════════════════

interface TurbineData {
  serialNumber: string;
  installDate: string;
  hoursRunning: number;
  lastIntervention: string;
  nextService: string;
  techRef: string;
  interventions: { date: string; label: string; tech: string; color: string }[];
  alertCode?: string;
}

const PORT_SAINT_NAZAIRE = { lat: 47.2671, lon: -2.2085, name: 'Saint-Nazaire' };
// Centre du parc pour la requête météo
const PARC_CENTER = { lat: 47.170, lon: -2.675 };

const TECH_NAMES = [
  'L. Moreau', 'T. Blanchard', 'S. Dupont', 'M. Leroy', 'A. Bernard',
  'P. Martin', 'C. Petit', 'J. Rousseau', 'F. Garnier', 'N. Lefebvre',
];

const INTERVENTION_LABELS = [
  { label: 'Inspection rotor — RAS', color: 'var(--green)' },
  { label: 'Remplacement filtre huile nacelle', color: 'var(--yellow)' },
  { label: 'Contrôle câbles sous-marins', color: 'var(--green)' },
  { label: 'Vérification système frein', color: 'var(--green)' },
  { label: 'Remplacement joint palier principal', color: 'var(--yellow)' },
  { label: 'Inspection pale N°2 — microfissure', color: 'var(--yellow)' },
  { label: 'Mise à jour firmware SCADA', color: 'var(--green)' },
  { label: 'Contrôle étanchéité nacelle', color: 'var(--green)' },
  { label: 'Remplacement capteur vibration', color: 'var(--yellow)' },
  { label: 'Graissage roulements multiplicateur', color: 'var(--green)' },
];

const ALERT_CODES: Record<TurbineStatus, string | undefined> = {
  ok: undefined,
  warn: 'ALT-047 · Vibration anormale détectée sur roulement principal',
  stop: "ERR-112 · Survitesse détectée — arrêt d'urgence déclenché",
};

function seededRand(seed: number): () => number {
  let s = seed;
  return () => { s = (s * 1664525 + 1013904223) & 0xffffffff; return (s >>> 0) / 0xffffffff; };
}

function buildTurbineData(ref: string, status: TurbineStatus): TurbineData {
  const rng = seededRand(ref.split('').reduce((a, c) => a + c.charCodeAt(0), 0) * 31);
  const row = ref[0].charCodeAt(0) - 'B'.charCodeAt(0);
  const col = parseInt(ref.slice(1)) || 1;
  const installYear = 2022 + Math.floor(rng() * 2);
  const installMonth = Math.floor(rng() * 12) + 1;
  const installDate = `${String(Math.floor(rng() * 28) + 1).padStart(2,'0')}/${String(installMonth).padStart(2,'0')}/${installYear}`;
  const baseHours = 8760 * (2026 - installYear) + Math.floor(rng() * 4000);
  const hoursRunning = status === 'stop' ? baseHours : baseHours + Math.floor(rng() * 2000);
  const serialBase = 'GEH150-SN-' + String(2200 + row * 10 + col).padStart(4, '0');
  const serialNumber = serialBase + '-' + ref;

  const months = ['jan.','fév.','mar.','avr.','mai','juin','juil.','août','sep.','oct.','nov.','déc.'];
  const lastMonth = Math.floor(rng() * 4);
  const lastDay = Math.floor(rng() * 28) + 1;
  const lastIntervention = `${lastDay} ${months[lastMonth]} 2026`;

  const nextMonth = (lastMonth + 2 + Math.floor(rng() * 3)) % 12;
  const nextService = `${Math.floor(rng() * 28) + 1} ${months[nextMonth]} 2026`;

  const techRef = TECH_NAMES[Math.floor(rng() * TECH_NAMES.length)];

  const numInterventions = 2 + Math.floor(rng() * 2);
  const interventions = [];
  for (let i = 0; i < numInterventions; i++) {
    const tpl = INTERVENTION_LABELS[Math.floor(rng() * INTERVENTION_LABELS.length)];
    const d = Math.floor(rng() * 28) + 1;
    const m = Math.floor(rng() * 4);
    const tech = TECH_NAMES[Math.floor(rng() * TECH_NAMES.length)];
    interventions.push({ date: `${d} ${months[m]} 2026`, label: tpl.label, tech, color: tpl.color });
  }
  if (status !== 'ok') {
    interventions.unshift({
      date: `${Math.floor(rng()*10)+1} avr. 2026`,
      label: status === 'warn' ? 'Alerte vibration — diagnostic en cours' : "Arrêt d'urgence — équipe mobilisée",
      tech: techRef,
      color: status === 'warn' ? 'var(--yellow)' : 'var(--red)',
    });
  }

  return {
    serialNumber, installDate, hoursRunning, lastIntervention,
    nextService, techRef,
    interventions,
    alertCode: ALERT_CODES[status],
  };
}

// Cache — généré à la demande pour chaque turbine
const turbineDataCache: Record<string, TurbineData> = {};

function getTurbineData(ref: string, status: TurbineStatus): TurbineData {
  const key = ref + '_' + status;
  if (!turbineDataCache[key]) turbineDataCache[key] = buildTurbineData(ref, status);
  return turbineDataCache[key];
}

function statusColor(s: string) { return ({ok:'#00ff88',warn:'#ffcc00',stop:'#ff3355'} as any)[s] || '#4a5568'; }
function statusLabel(s: string) { return ({ok:'En production',warn:'Alerte active',stop:'Arrêt'} as any)[s] || '—'; }

function shuffleArray<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ═══════════════════════════════════════════════
// STATE
// ═══════════════════════════════════════════════
let turbines: Turbine[] = [];
let leafletMarkers: Record<string, L.Marker> = {};
let selectedId: string | null = null;
let currentFilter = 'all';
let currentTurbine: Turbine | null = null;

// État tournée
let tourSelection: Set<string> = new Set();
let tourLayer: L.LayerGroup | null = null;
let tourPanelOpen = false;
let windLayerVisible = true;

// WebIFC state
let _isLoadingIfc = false;
let _ifcLoadToken = 0;
let components: OBC.Components;
let world: any;
let fragments: OBC.FragmentsManager;
let ifcLoader: OBC.IfcLoader;
let currentModel: any = null;
let highlighter: any = null;
let ifcInitialized = false;

// ═══════════════════════════════════════════════
// LOADING UI
// ═══════════════════════════════════════════════
function setLoading(pct: number, msg: string) {
  (document.getElementById('loading-fill') as HTMLElement).style.width = pct + '%';
  (document.getElementById('loading-status') as HTMLElement).textContent = msg;
}
function hideLoading() {
  setTimeout(() => document.getElementById('loading')?.classList.add('hide'), 400);
}

// ═══════════════════════════════════════════════
// CARTE LEAFLET
// ═══════════════════════════════════════════════
let map: L.Map;

// ═══════════════════════════════════════════════
// COUCHE VENT — Canvas overlay avec flèches
// Données cohérentes avec la météo mockée du jour
// ═══════════════════════════════════════════════
let windMarkers: L.Marker[] = [];

// ═══════════════════════════════════════════════════════════
// MOTEUR DE PARTICULES VENT — canvas Leaflet natif
// Implémentation autonome, sans dépendance externe
// ═══════════════════════════════════════════════════════════

interface Particle {
  x: number; y: number;
  vx: number; vy: number;
  age: number; maxAge: number;
  alpha: number;
}

class WindParticleEngine {
  private canvas!: HTMLCanvasElement;
  private ctx!: CanvasRenderingContext2D;
  private particles: Particle[] = [];
  private animId = 0;
  private running = false;
  private speedMs = 0;
  private angleDeg = 0; // direction VERS laquelle va le vent (degrés, 0=N)

  constructor(private map: L.Map, private count = 180) {}

  setWind(speedKt: number, dirFrom: number) {
    // dirFrom = direction D'OÙ vient le vent (convention météo)
    // On veut la direction VERS laquelle il va
    this.speedMs  = speedKt * 0.51444;
    this.angleDeg = (dirFrom + 180) % 360;
  }

  start() {
    if (this.running) return;
    this.running = true;
    this._createCanvas();
    this._spawnParticles();
    this._loop();
    this.map.on('move',    () => this._resync());
    this.map.on('zoomend', () => this._resync());
    this.map.on('resize',  () => this._resync());
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.animId);
    this.canvas?.remove();
  }

  private _createCanvas() {
    // Attacher au #map-container (parent du container Leaflet)
    // pour éviter overflow:hidden du container Leaflet
    const mapContainer = document.getElementById('map-container') || this.map.getContainer().parentElement || this.map.getContainer();
    this.canvas = document.createElement('canvas');
    this.canvas.id = 'wind-canvas';
    this.canvas.style.cssText = 'position:absolute;top:0;left:0;pointer-events:none;z-index:450;';
    this.canvas.style.opacity = '0.9';
    mapContainer.appendChild(this.canvas);
    this._resync();
    this.ctx = this.canvas.getContext('2d')!;
    console.log('[Wind] Canvas créé', this.canvas.width, 'x', this.canvas.height, 'parent:', mapContainer.id);
  }

  _resync() {
    if (!this.canvas) return;
    const mapEl = document.getElementById('map');
    if (!mapEl) return;
    const rect       = mapEl.getBoundingClientRect();
    const parentRect = (this.canvas.parentElement || document.body).getBoundingClientRect();
    const w = Math.round(rect.width);
    const h = Math.round(rect.height);
    // Ne redimensionner que si changement réel (évite de vider le canvas inutilement)
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width  = w;
      this.canvas.height = h;
      // Réinitialiser les particules pour la nouvelle taille
      if (this.running) this._spawnParticles();
    }
    this.canvas.style.left = Math.round(rect.left - parentRect.left) + 'px';
    this.canvas.style.top  = Math.round(rect.top  - parentRect.top)  + 'px';
  }

  private _spawnParticles() {
    const w = this.canvas?.width  || this.map.getSize().x;
    const h = this.canvas?.height || this.map.getSize().y;
    this.particles = Array.from({ length: this.count }, () => this._newParticle(w, h));
  }

  private _newParticle(w: number, h: number, fromEdge = false): Particle {
    const maxAge = 120 + Math.random() * 160;
    const rad = this.angleDeg * Math.PI / 180;
    const zoom  = this.map.getZoom();
    const scale = 0.06 * Math.pow(2, zoom - 10); // ralenti
    const spd   = this.speedMs * scale * (0.8 + Math.random() * 0.4);
    const vx    =  spd * Math.sin(rad) + (Math.random() - 0.5) * spd * 0.1;
    const vy    = -spd * Math.cos(rad) + (Math.random() - 0.5) * spd * 0.1;

    let x: number, y: number;
    if (fromEdge) {
      // Entrée depuis le bord d'où vient le vent
      // angleDeg = direction VERS laquelle va le vent
      // Donc les particules entrent depuis le bord OPPOSÉ à angleDeg
      const oppRad = ((this.angleDeg + 180) % 360) * Math.PI / 180;
      // Choisir un point sur le bord du canvas dans la direction d'où vient le vent
      const t = Math.random();
      // Répartition uniforme sur tous les bords
      const side = Math.floor(Math.random() * 4);
      if (side === 0) { x = t * w;    y = -10; }           // haut
      else if (side === 1) { x = t * w; y = h + 10; }      // bas
      else if (side === 2) { x = -10;   y = t * h; }       // gauche
      else                 { x = w + 10; y = t * h; }      // droite
    } else {
      // Distribution aléatoire uniforme sur tout le canvas
      x = Math.random() * w;
      y = Math.random() * h;
    }
    return { x, y, vx, vy, age: fromEdge ? 0 : Math.random() * maxAge, maxAge, alpha: 0 };
  }

  private _speedColor(): string {
    return '#a0b4c8'; // gris bleuté neutre — discret sur fond sombre
  }

  private _loop() {
    if (!this.running) return;
    const { ctx, canvas } = this;
    if (!ctx) return;
    const w = canvas.width, h = canvas.height;
    const color = this._speedColor();

    // Traînée : destination-out efface partiellement les pixels existants
    // (fonctionne sur canvas transparent sans fond opaque)
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = 'rgba(0,0,0,0.15)';
    ctx.fillRect(0, 0, w, h);

    // Dessiner les particules par-dessus
    ctx.globalCompositeOperation = 'source-over';
    ctx.lineWidth   = 2;
    ctx.strokeStyle = color;

    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      p.age++;
      const t = p.age / p.maxAge;
      p.alpha = t < 0.1 ? t * 10 : t > 0.85 ? (1 - t) / 0.15 : 1;

      ctx.globalAlpha = p.alpha;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      p.x += p.vx;
      p.y += p.vy;
      ctx.lineTo(p.x, p.y);
      ctx.stroke();

      if (p.age >= p.maxAge || p.x < -20 || p.x > w + 20 || p.y < -20 || p.y > h + 20) {
        this.particles[i] = this._newParticle(w, h, true);
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    this.animId = requestAnimationFrame(() => this._loop());
  }
}

let _windEngine: WindParticleEngine | null = null;

function addWindCanvasOverlay() {
  const weather = getDailyWeather();
  const current = weather[1] || weather[0];
  const dirToDeg: Record<string, number> = {
    'N':0,'NNE':22.5,'NE':45,'ENE':67.5,'E':90,'ESE':112.5,'SE':135,'SSE':157.5,
    'S':180,'SSO':202.5,'SO':225,'OSO':247.5,'O':270,'ONO':292.5,'NO':315,'NNO':337.5,
  };
  const dirDeg = dirToDeg[current.windDir] ?? 315;

  _windEngine = new WindParticleEngine(map, 350);
  _windEngine.setWind(current.wind, dirDeg);

  if (windLayerVisible) {
    _windEngine.start();
    console.log(`[Wind] ✅ Particules démarrées — ${current.wind}kt ${current.windDir}`);
  }
}

function initMap() {
  map = L.map('map', { center: [47.165, -2.680], zoom: 12, zoomControl: false });
  L.control.zoom({ position: 'bottomright' }).addTo(map);

  // Fond OSM
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    maxZoom: 19,
  }).addTo(map);

}

function makeIcon(status: string, selected = false, inTour = false) {
  const c = statusColor(status);
  const sz = selected ? 18 : 13;
  const glow = selected
    ? `box-shadow:0 0 0 2px ${c},0 0 14px ${c};`
    : `box-shadow:0 0 5px ${c}88;`;
  const tourRing = inTour
    ? `outline:2px solid #00d4ff;outline-offset:3px;`
    : '';
  return L.divIcon({
    className: '',
    html: `<div style="width:${sz}px;height:${sz}px;border-radius:50%;background:${c};${glow}${tourRing}transition:all .2s;cursor:pointer;"></div>`,
    iconSize: [sz + (inTour ? 8 : 0), sz + (inTour ? 8 : 0)],
    iconAnchor: [(sz + (inTour ? 8 : 0)) / 2, (sz + (inTour ? 8 : 0)) / 2],
  });
}

function renderTurbines() {
  Object.values(leafletMarkers).forEach(m => map.removeLayer(m));
  leafletMarkers = {};
  turbines.filter(t => currentFilter === 'all' || t.status === currentFilter).forEach(t => {
    const inTour = tourSelection.has(t.id);
    const marker = L.marker([t.lat, t.lon], { icon: makeIcon(t.status, t.id === selectedId, inTour) });
    marker.on('click', () => selectTurbine(t.id));
    marker.addTo(map);
    leafletMarkers[t.id] = marker;
  });
}

function buildSidebar() {
  const list = document.getElementById('turbine-list')!;
  list.innerHTML = '';
  turbines.filter(t => currentFilter === 'all' || t.status === currentFilter).forEach(t => {
    const el = document.createElement('div');
    el.className = 'turbine-item' + (t.id === selectedId ? ' selected' : '');
    el.dataset.id = t.id;
    el.innerHTML = `
      <span class="turbine-status-dot" style="background:${statusColor(t.status)}"></span>
      <span class="turbine-ref">${t.osmRef}</span>
      <span class="turbine-power">${POWER_BY_STATUS[t.status]} MW</span>
    `;
    el.onclick = () => selectTurbine(t.id);
    list.appendChild(el);
  });
}

function updateKPIs() {
  const ok   = turbines.filter(t => t.status === 'ok').length;
  const warn = turbines.filter(t => t.status === 'warn').length;
  const stop = turbines.filter(t => t.status === 'stop').length;
  const power = turbines.reduce((acc, t) => acc + POWER_BY_STATUS[t.status], 0);
  document.getElementById('kpi-ok')!.textContent    = String(ok);
  document.getElementById('kpi-warn')!.textContent  = String(warn);
  document.getElementById('kpi-stop')!.textContent  = String(stop);
  document.getElementById('kpi-power')!.textContent = Math.round(power) + ' MW';
}

// ═══════════════════════════════════════════════
// SÉLECTION TURBINE → ouvre le panneau droit
// ═══════════════════════════════════════════════
function selectTurbine(id: string) {
  // Reset ancien
  if (selectedId && leafletMarkers[selectedId]) {
    const old = turbines.find(t => t.id === selectedId);
    if (old) leafletMarkers[selectedId].setIcon(makeIcon(old.status, false));
  }
  selectedId = id;
  currentTurbine = turbines.find(t => t.id === id) || null;
  if (!currentTurbine) return;

  // Marker sélectionné
  if (leafletMarkers[id]) {
    leafletMarkers[id].setIcon(makeIcon(currentTurbine.status, true));
    map.panTo([currentTurbine.lat, currentTurbine.lon], { animate: true, duration: 0.4 });
  }

  // Highlight sidebar
  document.querySelectorAll('.turbine-item').forEach(el =>
    (el as HTMLElement).classList.toggle('selected', (el as HTMLElement).dataset.id === id)
  );

  // Ouvre le panneau visionneuse
  openViewerPanel(currentTurbine);
}

// ═══════════════════════════════════════════════
// PANNEAU VISIONNEUSE
// ═══════════════════════════════════════════════
async function openViewerPanel(t: Turbine) {
  const panel = document.getElementById('viewer-panel')!;
  panel.classList.add('open');
  document.getElementById('vp-resize-handle')?.classList.add('visible');

  // Badge header
  const badge = document.getElementById('vp-turbine-badge')!;
  badge.textContent = t.osmRef;
  badge.style.setProperty('--status-color', statusColor(t.status));

  // Info turbine
  const c = statusColor(t.status);
  const bgBadge = t.status === 'ok' ? 'rgba(0,255,136,.12)'
    : t.status === 'warn' ? 'rgba(255,204,0,.12)' : 'rgba(255,51,85,.12)';

  // ── Données contextualisées pour CETTE turbine ──
  const td = getTurbineData(t.osmRef, t.status);

  const interventionsHTML = td.interventions.map(i => `
    <div class="vp-intervention">
      <span class="vp-int-dot" style="background:${i.color}"></span>
      <div>
        <div class="vp-int-date">${i.date}</div>
        <div class="vp-int-label">${i.label}</div>
        <div class="vp-int-tech">Tech : ${i.tech}</div>
      </div>
    </div>
  `).join('');

  const alertBanner = td.alertCode ? `
    <div class="vp-alert-banner">
      <span class="vp-alert-icon">⚠</span>
      <span class="vp-alert-code">${td.alertCode}</span>
    </div>` : '';

  document.getElementById('vp-turbine-body')!.innerHTML = `
    <div class="vp-turbine-id">${t.osmRef}</div>
    <div class="vp-status-badge" style="background:${bgBadge};color:${c};border:1px solid ${c}33">
      <span style="width:7px;height:7px;border-radius:50%;background:${c};display:inline-block;flex-shrink:0"></span>
      ${statusLabel(t.status).toUpperCase()}
    </div>
    ${alertBanner}
    <div class="vp-kv-grid">
      <div class="vp-kv"><div class="vp-k">Opérateur</div><div class="vp-v">Eolien Maritime France</div></div>
      <div class="vp-kv"><div class="vp-k">Modèle</div><div class="vp-v">GE Haliade 150-6MW</div></div>
      <div class="vp-kv"><div class="vp-k">N° Série</div><div class="vp-v mono">${td.serialNumber}</div></div>
      <div class="vp-kv"><div class="vp-k">Installation</div><div class="vp-v">${td.installDate}</div></div>
      <div class="vp-kv"><div class="vp-k">Puissance</div><div class="vp-v">${POWER_BY_STATUS[t.status]} / 6 MW</div></div>
      <div class="vp-kv"><div class="vp-k">Heures</div><div class="vp-v mono">${td.hoursRunning.toLocaleString('fr-FR')} h</div></div>
      <div class="vp-kv"><div class="vp-k">Dernier entretien</div><div class="vp-v">${td.lastIntervention}</div></div>
      <div class="vp-kv"><div class="vp-k">Prochain service</div><div class="vp-v" style="color:var(--accent)">${td.nextService}</div></div>
      <div class="vp-kv"><div class="vp-k">Coordonnées</div><div class="vp-v mono">${t.lat.toFixed(5)}°N · ${Math.abs(t.lon).toFixed(5)}°O</div></div>
    </div>
    <div class="vp-section-label" style="margin-top:10px">Interventions récentes</div>
    ${interventionsHTML}
  `;

  // ── Bouton Ajouter/Retirer tournée ──
  const tourBtn = document.getElementById('vp-btn-tour')!;
  const inTour = tourSelection.has(t.id);
  tourBtn.textContent = inTour ? '✕ Retirer de la tournée' : '⚓ Ajouter à la tournée';
  tourBtn.className = 'vp-tour-btn' + (inTour ? ' in-tour' : '');
  tourBtn.onclick = () => toggleTourSelection(t.id);

  // Resync canvas vent après ouverture du panneau
  setTimeout(() => _windEngine?._resync(), 350);

  // Reset sélection IFC
  clearIfcSelection();

  // Redimensionner la carte après ouverture du panneau
  setTimeout(() => map.invalidateSize(), 310);

  // Init WebIFC si pas encore fait
  if (!ifcInitialized) {
    await initWebIFC();
  }

  // Auto-chargement IFC depuis /public/turbine.ifc
  autoLoadIfc();

  // Si modèle déjà chargé → juste mettre à jour la couleur statut
  if (ifcAutoLoaded && currentModel) {
    applyStatusColor(currentModel, t.status);
  }
}

// ═══════════════════════════════════════════════
// AUTO-CHARGEMENT IFC depuis /public/turbine.ifc
// ═══════════════════════════════════════════════
let ifcAutoLoaded = false; // on charge une seule fois

async function autoLoadIfc() {
  // Déjà chargé → pas besoin de recharger
  if (ifcAutoLoaded && currentModel) return;

  showIfcSpinner('Chargement du modèle turbine...');
  document.getElementById('viewer-placeholder')!.style.display = 'none';

  try {
    const resp = await fetch(import.meta.env.BASE_URL + 'turbine.ifc');
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);

    const buffer = await resp.arrayBuffer();
    const bytes  = new Uint8Array(buffer);

    // Nettoyer l'ancien modèle si existant
    if (currentModel) {
      world.scene.three.remove(currentModel.object);
      currentModel = null;
    }
    try {
      for (const [, m] of fragments.list) {
        if ((m as any)?.object) world.scene.three.remove((m as any).object);
      }
      (fragments.list as any).clear?.();
    } catch {}

    _isLoadingIfc = true;
    clearIfcSelection();

    await ifcLoader.load(bytes, false, `turbine_auto__${Date.now()}`, {
      processData: {
        progressCallback: (p: number) => {
          showIfcSpinner(`Chargement IFC… ${Math.round(p * 100)}%`);
        },
      },
    });

    ifcAutoLoaded = true;
    console.log('✅ turbine.ifc auto-chargé');

    // Cacher le bouton de chargement manuel — inutile si auto OK
    const btnLoad = document.getElementById('btn-load-ifc');
    if (btnLoad) btnLoad.style.display = 'none';

  } catch (err: any) {
    console.warn('Auto-load IFC:', err.message);
    // Si le fichier n'est pas trouvé → afficher le bouton manuel + placeholder
    const btnLoad = document.getElementById('btn-load-ifc');
    if (btnLoad) btnLoad.style.display = '';
    document.getElementById('viewer-placeholder')!.style.display = 'flex';
    hideIfcSpinner();
  }
}

function closeViewerPanel() {
  document.getElementById('viewer-panel')!.classList.remove('open');
  document.getElementById('vp-resize-handle')?.classList.remove('visible');
  if (selectedId && leafletMarkers[selectedId]) {
    const t = turbines.find(t => t.id === selectedId);
    if (t) leafletMarkers[selectedId].setIcon(makeIcon(t.status, false));
  }
  selectedId = null;
  currentTurbine = null;
  document.querySelectorAll('.turbine-item').forEach(el => el.classList.remove('selected'));
  setTimeout(() => map.invalidateSize(), 310);
}

// ═══════════════════════════════════════════════
// WEBIFC — init lazy (seulement quand panneau ouvert)
// ═══════════════════════════════════════════════
async function initWebIFC() {
  if (ifcInitialized) return;
  ifcInitialized = true;

  console.log('✅ Initialisation WebIFC...');

  components = new OBC.Components();
  world = components.get(OBC.Worlds).create<OBC.SimpleScene, OBC.SimpleCamera, OBC.SimpleRenderer>();

  const container = document.getElementById('viewer-container')!;
  world.scene    = new OBC.SimpleScene(components);
  world.renderer = new OBC.SimpleRenderer(components, container);
  world.camera   = new OBC.SimpleCamera(components);

  components.init();
  world.scene.setup();
  world.camera.controls.setLookAt(30, 60, 30, 0, 20, 0);
  world.camera.controls.addEventListener('control', () => {
    if (!_isLoadingIfc) fragments?.core.update(false);
  });

  // Lumières
  const light1 = new THREE.DirectionalLight(0xffffff, 1.4);
  light1.position.set(20, 60, 20);
  world.scene.three.add(light1);
  world.scene.three.add(new THREE.AmbientLight(0xffffff, 0.5));
  world.scene.three.background = new THREE.Color('#0a0e1a');

  // FragmentsManager
  fragments = components.get(OBC.FragmentsManager);
  fragments.init(import.meta.env.BASE_URL + 'worker.mjs');

  // IfcLoader
  ifcLoader = components.get(OBC.IfcLoader);
  await ifcLoader.setup({
    autoSetWasm: false,
    wasm: { path: import.meta.env.BASE_URL + 'web-ifc/', absolute: true },
    customLocateFileHandler: (url: string | undefined) => {
      const base = import.meta.env.BASE_URL;
      if (!url || url.endsWith('.wasm')) return base + 'web-ifc/web-ifc.wasm';
      return base + 'web-ifc/' + url.split('/').pop();
    },
  });

  try { (ifcLoader as any).settings.excludedCategories = new Set(); } catch {}

  // Highlighter
  const hl = components.get(OBF.Highlighter);
  hl.setup({ world, selectName: 'select' });
  hl.events.select.onHighlight.add(async (selection: any) => {
    const expressId = extractFirstExpressId(selection);
    if (expressId != null) await updateIfcSelection(expressId);
  });
  highlighter = hl;

  // onItemSet
  fragments.list.onItemSet.add(async ({ value: model }: any) => {
    if ((model as any)._parentModelId != null) {
      model.useCamera(world.camera.three);
      world.scene.three.add(model.object);
      await fragments.core.update(true);
      return;
    }
    currentModel = model;
    model.useCamera(world.camera.three);
    world.scene.three.add(model.object);
    model.object.updateMatrixWorld(true);

    showIfcSpinner('Finalisation...');
    await fragments.core.update(true);
    await new Promise<void>(r => setTimeout(r, 0));

    try {
      const allIds = await model.getItemsIdsWithGeometry();
      if (allIds?.length > 0) {
        const box = await model.getMergedBox(allIds);
        if (box && !box.isEmpty()) {
          const center = box.getCenter(new THREE.Vector3());
          const size   = box.getSize(new THREE.Vector3());
          const dist   = Math.max(size.x, size.y, size.z) * 0.7;
          await world.camera.controls.setLookAt(
            center.x + dist, center.y + dist * 0.4, center.z + dist,
            center.x, center.y, center.z, true
          );
        }
      }
    } catch {}

    document.getElementById('viewer-placeholder')!.style.display = 'none';
    _isLoadingIfc = false;
    hideIfcSpinner();
    await fragments.core.update(true);

    // ── Priorité 3 : coloriser selon le statut de la turbine courante ──
    if (currentTurbine) {
      await applyStatusColor(model, currentTurbine.status);
    }
  });

  // Animation
  function animate() {
    requestAnimationFrame(animate);
    world.renderer.three.render(world.scene.three, world.camera.three);
    if (!_isLoadingIfc) fragments?.core.update(false);
  }
  animate();

  console.log('✅ WebIFC prêt');
}

function extractFirstExpressId(selection: any): number | null {
  if (!selection) return null;
  const keys = Object.keys(selection);
  if (!keys.length) return null;
  const set = selection[keys[0]];
  if (!set) return null;
  if (set instanceof Set) { const v = set.values().next().value; return typeof v === 'number' ? v : null; }
  if (Array.isArray(set)) return typeof set[0] === 'number' ? set[0] : null;
  return null;
}

// ═══════════════════════════════════════════════
// PRIORITÉ 3 — Coloration statut carte → IFC
// ═══════════════════════════════════════════════
async function applyStatusColor(model: any, status: TurbineStatus) {
  if (!highlighter || !model) return;

  const modelId = model.modelId;

  // Définition des couleurs et opacités par statut
  const STATUS_STYLE: Record<TurbineStatus, { color: string; opacity: number }> = {
    ok:   { color: '#00ff88', opacity: 0.0 },  // ok → pas de surbrillance, couleur naturelle
    warn: { color: '#ffcc00', opacity: 0.35 },  // warn → teinte jaune douce
    stop: { color: '#ff3355', opacity: 0.45 },  // stop → teinte rouge marquée
  };

  const style = STATUS_STYLE[status];

  // ok → reset toutes les colorations de statut
  if (status === 'ok') {
    try {
      highlighter.clear('status-warn');
      highlighter.clear('status-stop');
    } catch {}
    await fragments.core.update(true);
    return;
  }

  // warn ou stop → coloriser tous les éléments du modèle
  const styleName = `status-${status}`;

  try {
    const allIds = await model.getItemsIdsWithGeometry();
    if (!allIds?.length) return;

    if (!highlighter.styles.has(styleName)) {
      highlighter.styles.set(styleName, {
        color: new THREE.Color(style.color),
        opacity: style.opacity,
        transparent: true,
        renderedFaces: 0,
      });
    } else {
      const s = highlighter.styles.get(styleName);
      if (s) { s.color = new THREE.Color(style.color); s.opacity = style.opacity; }
    }

    highlighter.highlightByID(
      styleName,
      { [modelId]: new Set(allIds) },
      false,
      false
    );

    await fragments.core.update(true);
    console.log(`✅ Statut ${status} appliqué sur ${allIds.length} éléments`);

  } catch (e) {
    console.warn('applyStatusColor:', e);
  }
}
async function loadIfcFile(file: File) {
  if (!ifcInitialized) await initWebIFC();

  const myToken = ++_ifcLoadToken;
  _isLoadingIfc = true;
  showIfcSpinner('Conversion IFC...');
  document.getElementById('viewer-placeholder')!.style.display = 'none';

  try {
    if (currentModel) {
      world.scene.three.remove(currentModel.object);
      currentModel = null;
    }
    try {
      for (const [, m] of fragments.list) {
        if ((m as any)?.object) world.scene.three.remove((m as any).object);
      }
      (fragments.list as any).clear?.();
    } catch {}

    clearIfcSelection();
    const bytes = new Uint8Array(await file.arrayBuffer());
    await ifcLoader.load(bytes, false, `turbine_${selectedId}__${Date.now()}`, {
      processData: {
        progressCallback: (p: number) => {
          if (_isLoadingIfc && myToken === _ifcLoadToken)
            showIfcSpinner(`Conversion IFC… ${Math.round(p * 100)}%`);
        },
      },
    });
  } catch (e) {
    console.error('IFC load error:', e);
    _isLoadingIfc = false;
    hideIfcSpinner();
  }
}

// ═══════════════════════════════════════════════
// IFC SELECTION → panneau propriétés
// ═══════════════════════════════════════════════
async function updateIfcSelection(expressId: number) {
  if (!currentModel) return;
  let data: any = null;
  try {
    [data] = await currentModel.getItemsData([expressId], {
      attributesDefault: true,
      relations: { IsDefinedBy: { attributes: true, relations: true } },
    });
  } catch {}

  if (!data) { clearIfcSelection(); return; }

  document.getElementById('vp-empty-hint')!.style.display = 'none';

  const show = (rowId: string, elId: string, val: string | null) => {
    const row = document.getElementById(rowId)!;
    const el  = document.getElementById(elId)!;
    if (val && val !== '—') { el.textContent = val; row.style.display = ''; }
    else row.style.display = 'none';
  };

  const name = data.Name?.value ?? data.LongName?.value ?? null;
  const guid = data._guid?.value ?? data.GlobalId?.value ?? null;
  const type = data._category?.value ?? data.ObjectType?.value ?? null;
  const statut = getPsetValue(data, 'Statut') ?? getPsetValue(data, 'Status') ?? null;

  show('vp-row-name',   'vp-name',   name);
  show('vp-row-guid',   'vp-guid',   guid);
  show('vp-row-type',   'vp-type',   type);
  show('vp-row-status', 'vp-status', statut);

  // All properties
  const flat = flattenAllProps(data);
  renderAllProps(flat, expressId);

  // Ouvrir la section IA automatiquement
  document.getElementById('vp-section-ai')?.classList.remove('collapsed');
}

function clearIfcSelection() {
  document.getElementById('vp-empty-hint')!.style.display = '';
  ['vp-row-name','vp-row-guid','vp-row-type','vp-row-status'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.style.display = 'none';
  });
  document.getElementById('vp-props-container')!.style.display = 'none';
  document.getElementById('vp-props-empty')!.style.display = '';
  document.getElementById('vp-props-count')!.style.display = 'none';
  document.getElementById('vp-btn-export')!.style.display = 'none';
  _currentAllProps = [];
  _currentExpressId = null;
}

// ═══════════════════════════════════════════════
// PSET HELPERS (identiques AssetsBoard)
// ═══════════════════════════════════════════════
function getPsetValue(data: any, propLabel: string): string | null {
  if (!data || typeof data !== 'object') return null;
  const visited = new WeakSet<object>();
  const walk = (node: any, depth: number): string | null => {
    if (!node || typeof node !== 'object' || depth <= 0) return null;
    if (visited.has(node)) return null;
    visited.add(node);
    const nameAttr = node.Name?.value ?? node.Name?.Value ?? null;
    if (typeof nameAttr === 'string' && nameAttr.trim().toLowerCase() === propLabel.toLowerCase()) {
      const nv = node.NominalValue?.value ?? node.NominalValue?.Value ?? null;
      if (nv !== undefined && nv !== null) return String(nv);
    }
    for (const k of Object.keys(node)) {
      if (k === 'DefinesOcurrence') continue;
      const v = node[k];
      if (!Array.isArray(v)) continue;
      for (const child of v) { const got = walk(child, depth - 1); if (got !== null) return got; }
    }
    return null;
  };
  return walk(data, 12);
}

function flattenAllProps(data: any): { Pset: string; Propriété: string; Valeur: string }[] {
  const result: { Pset: string; Propriété: string; Valeur: string }[] = [];
  if (!data || typeof data !== 'object') return result;
  const visited = new WeakSet<object>();
  visited.add(data);
  for (const k of ['Name','Tag','ObjectType','Description','PredefinedType','GlobalId']) {
    if (data[k] !== undefined && data[k] !== null) {
      const v = data[k]?.value !== undefined ? data[k].value : data[k];
      if (typeof v !== 'object') result.push({ Pset: '(Direct)', Propriété: k, Valeur: String(v) });
    }
  }
  if (Array.isArray(data.IsDefinedBy)) {
    for (const rel of data.IsDefinedBy) {
      const rpd = rel?.RelatingPropertyDefinition;
      if (!rpd) continue;
      const psetName = rpd.Name?.value ?? rpd.Name ?? 'Pset?';
      if (Array.isArray(rpd.HasProperties)) {
        for (const prop of rpd.HasProperties) {
          result.push({
            Pset: String(psetName),
            Propriété: String(prop?.Name?.value ?? prop?.Name ?? '?'),
            Valeur: String(prop?.NominalValue?.value ?? prop?.NominalValue?.Value ?? prop?.NominalValue ?? '—'),
          });
        }
      }
    }
  }
  return result;
}

let _currentAllProps: { Pset: string; Propriété: string; Valeur: string }[] = [];
let _currentExpressId: number | null = null;

function renderAllProps(props: { Pset: string; Propriété: string; Valeur: string }[], expressId: number) {
  _currentAllProps = props;
  _currentExpressId = expressId;
  const container = document.getElementById('vp-props-container')!;
  const empty     = document.getElementById('vp-props-empty')!;
  const count     = document.getElementById('vp-props-count')!;
  const btnExport = document.getElementById('vp-btn-export')!;

  if (props.length === 0) { empty.style.display = ''; container.style.display = 'none'; count.style.display = 'none'; btnExport.style.display = 'none'; return; }

  empty.style.display = 'none';
  container.style.display = '';
  count.style.display = '';
  count.textContent = String(props.length);
  btnExport.style.display = '';

  // Ouvrir la section props
  document.getElementById('vp-section-props')?.classList.remove('collapsed');

  const grouped = new Map<string, { Propriété: string; Valeur: string }[]>();
  for (const p of props) {
    if (!grouped.has(p.Pset)) grouped.set(p.Pset, []);
    grouped.get(p.Pset)!.push({ Propriété: p.Propriété, Valeur: p.Valeur });
  }
  container.innerHTML = '';
  for (const [pset, entries] of grouped) {
    const group = document.createElement('div');
    group.className = 'pset-group';
    const header = document.createElement('div');
    header.className = 'pset-name';
    header.textContent = pset;
    group.appendChild(header);
    const body = document.createElement('div');
    body.className = 'pset-props';
    for (const entry of entries) {
      const row = document.createElement('div');
      row.className = 'prop-row';
      row.innerHTML = `<span class="prop-key" title="${entry.Propriété}">${entry.Propriété}</span><span class="prop-val" title="${entry.Valeur}">${entry.Valeur}</span>`;
      body.appendChild(row);
    }
    group.appendChild(body);
    container.appendChild(group);
  }
}

function exportPropsAsJson() {
  if (!_currentAllProps.length) return;
  const payload = {
    turbineId: currentTurbine?.osmRef,
    expressId: _currentExpressId,
    exportDate: new Date().toISOString(),
    propertiesTable: _currentAllProps,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `turbine-${currentTurbine?.osmRef ?? 'unknown'}-${_currentExpressId}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

// ═══════════════════════════════════════════════
// ASSISTANT IA DOCUMENTAIRE
// ═══════════════════════════════════════════════
type AiMessage = { role: 'user' | 'assistant'; content: string };
let aiHistory: AiMessage[] = [];

function initAI() {
  const input   = document.getElementById('ai-input')    as HTMLInputElement;
  const sendBtn = document.getElementById('ai-send')     as HTMLButtonElement;
  const suggestions = document.querySelectorAll('.ai-suggest-btn');

  // Envoi via bouton
  sendBtn?.addEventListener('click', () => sendAiMessage());

  // Envoi via Entrée
  input?.addEventListener('keydown', (e: KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendAiMessage();
    }
  });

  // Suggestions rapides
  suggestions.forEach(btn => {
    btn.addEventListener('click', () => {
      const q = (btn as HTMLElement).dataset.q || '';
      if (input) input.value = q;
      sendAiMessage();
    });
  });
}

async function sendAiMessage() {
  const input = document.getElementById('ai-input') as HTMLInputElement;
  const noSel = document.getElementById('ai-no-selection')!;

  const question = input?.value.trim();
  if (!question) return;

  // Vérifie qu'un composant est sélectionné
  if (_currentAllProps.length === 0) {
    noSel.style.display = '';
    setTimeout(() => { noSel.style.display = 'none'; }, 3000);
    return;
  }

  input.value = '';
  input.disabled = true;
  (document.getElementById('ai-send') as HTMLButtonElement).disabled = true;

  // Affiche le message utilisateur
  appendAiMessage('user', question);

  // Construit le contexte IFC pour Claude
  const componentName = (document.getElementById('vp-name') as HTMLElement)?.textContent || 'Composant';
  const turbineRef    = currentTurbine?.osmRef || '—';
  const turbineStatus = currentTurbine?.status || 'ok';

  // Formate les propriétés IFC comme contexte documentaire
  const propsContext = _currentAllProps
    .map(p => `${p.Pset} > ${p.Propriété} : ${p.Valeur}`)
    .join('\n');

  // Données spécifiques à cette turbine
  const td = currentTurbine ? getTurbineData(currentTurbine.osmRef, currentTurbine.status) : null;
  const turbineContext = td ? `
N° SÉRIE : ${td.serialNumber}
DATE INSTALLATION : ${td.installDate}
HEURES DE FONCTIONNEMENT : ${td.hoursRunning.toLocaleString('fr-FR')} h
DERNIÈRE INTERVENTION : ${td.lastIntervention} (tech : ${td.techRef})
PROCHAIN SERVICE PRÉVU : ${td.nextService}
${td.alertCode ? 'CODE ALERTE ACTIF : ' + td.alertCode : 'AUCUNE ALERTE ACTIVE'}
HISTORIQUE RÉCENT :
${td.interventions.map(i => `  - ${i.date} : ${i.label} (${i.tech})`).join('\n')}` : '';

  const systemPrompt = `Tu es un assistant de maintenance industrielle expert pour le parc éolien offshore de Saint-Nazaire (Banc de Guérande), opéré par Eolien Maritime France.
Tu assistes les techniciens terrain et les ingénieurs de maintenance.

━━━ TURBINE SÉLECTIONNÉE ━━━
RÉFÉRENCE : ${turbineRef}
STATUT : ${statusLabel(turbineStatus)}
${turbineContext}

━━━ COMPOSANT IFC SÉLECTIONNÉ ━━━
NOM : ${componentName}

PROPRIÉTÉS IFC :
${propsContext}

━━━ INSTRUCTIONS ━━━
- Réponds de façon concise et opérationnelle, comme un expert terrain
- Exploite les données spécifiques de cette turbine (heures, historique, alertes)
- Si une information n'est pas disponible, indique-le clairement sans inventer
- Utilise des listes à puces pour les procédures et étapes
- Réponds toujours en français
- Pour les questions de sécurité, rappelle toujours les EPI requis`;

  // Ajoute à l'historique
  aiHistory.push({ role: 'user', content: question });

  // Indicateur de chargement
  const loadingId = appendAiMessage('assistant', '...');

  try {
    const response = await fetch('http://localhost:3001/anthropic/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        // clé injectée par le proxy Vite — ne pas l'envoyer depuis le navigateur
      },
      body: JSON.stringify({
        model: 'claude-haiku-4-5-20251001',
        max_tokens: 1000,
        system: systemPrompt,
        messages: aiHistory.slice(-6),
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      console.error('[AI] Erreur HTTP', response.status, errText);
      throw new Error(`HTTP ${response.status} : ${errText.slice(0, 200)}`);
    }

    const data = await response.json();
    console.log('[AI] Réponse brute :', JSON.stringify(data).slice(0, 300));
    const answer = data.content?.[0]?.text || 'Erreur : réponse inattendue';

    // Remplace l'indicateur par la vraie réponse
    updateAiMessage(loadingId, answer);
    aiHistory.push({ role: 'assistant', content: answer });

  } catch (err: any) {
    updateAiMessage(loadingId, `❌ Erreur de connexion : ${err.message}`);
  } finally {
    input.disabled = false;
    (document.getElementById('ai-send') as HTMLButtonElement).disabled = false;
    input.focus();
  }
}

let _aiMsgCounter = 0;

function appendAiMessage(role: 'user' | 'assistant', text: string): string {
  const id = `ai-msg-${++_aiMsgCounter}`;
  const container = document.getElementById('ai-messages')!;
  const div = document.createElement('div');
  div.id = id;
  div.className = `ai-msg ai-msg-${role}`;
  div.innerHTML = role === 'user'
    ? `<div class="ai-msg-bubble">${escapeHtml(text)}</div>`
    : `<div class="ai-msg-bubble ai-msg-bubble-bot">${formatAiText(text)}</div>`;
  container.appendChild(div);
  container.scrollTop = container.scrollHeight;
  return id;
}

function updateAiMessage(id: string, text: string) {
  const el = document.getElementById(id);
  if (!el) return;
  el.innerHTML = `<div class="ai-msg-bubble ai-msg-bubble-bot">${formatAiText(text)}</div>`;
  const container = document.getElementById('ai-messages')!;
  container.scrollTop = container.scrollHeight;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function formatAiText(text: string): string {
  // Convertit les listes markdown en HTML
  return escapeHtml(text)
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/^[-•] (.+)$/gm, '<li>$1</li>')
    .replace(/(<li>.*<\/li>)/gs, '<ul>$1</ul>')
    .replace(/\n\n/g, '<br><br>')
    .replace(/\n/g, '<br>');
}
function showIfcSpinner(label = 'Chargement…') {
  const el = document.getElementById('ifc-spinner')!;
  el.classList.remove('hidden');
  const lab = el.querySelector('.spinner-label') as HTMLElement;
  if (lab) lab.textContent = label;
}
function hideIfcSpinner() {
  document.getElementById('ifc-spinner')!.classList.add('hidden');
}

// ═══════════════════════════════════════════════
// OSM DATA LOADING
// ═══════════════════════════════════════════════
function fetchWithTimeout(url: string, options: RequestInit, ms = 8000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  return fetch(url, { ...options, signal: controller.signal }).finally(() => clearTimeout(timer));
}

async function fetchFromOSM(): Promise<boolean> {
  for (let i = 0; i < OVERPASS_ENDPOINTS.length; i++) {
    const url = OVERPASS_ENDPOINTS[i];
    const domain = url.startsWith('/') ? `proxy local` : new URL(url).hostname;
    setLoading(15 + i * 15, `Tentative ${i + 1}/${OVERPASS_ENDPOINTS.length} · ${domain}...`);
    try {
      const resp = await fetchWithTimeout(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'data=' + encodeURIComponent(OVERPASS_QUERY),
      }, 8000);
      if (!resp.ok) throw new Error('HTTP ' + resp.status);
      const data = await resp.json();
      if (!data.elements?.length) throw new Error('0 résultats');

      const shuffled = shuffleArray(STATUS_POOL);
      turbines = data.elements.map((el: any, idx: number) => ({
        id: String(el.id), osmId: el.id,
        osmRef: el.tags?.ref || el.tags?.name || `T-${String(idx+1).padStart(2,'0')}`,
        lat: el.lat, lon: el.lon, tags: el.tags || {},
        status: shuffled[idx % shuffled.length],
      }));
      turbines.sort((a, b) => a.osmRef.localeCompare(b.osmRef, undefined, { numeric: true }));
      document.getElementById('osm-count-badge')!.textContent = `${turbines.length} turbines · ${domain}`;
      return true;
    } catch (err: any) {
      // AbortError = timeout normal, pas une vraie erreur
      if (err?.name !== 'AbortError') {
        console.warn(`[${domain}] ${err.message}`);
      }
    }
  }
  return false;
}

function loadOSMEmbedded() {
  const shuffled = shuffleArray(STATUS_POOL);
  turbines = OSM_TURBINES.map((t, idx) => ({
    id: t.id, osmId: t.id, osmRef: t.ref,
    lat: t.lat, lon: t.lon, tags: { ...OSM_TAGS },
    status: shuffled[idx % shuffled.length],
  }));
  document.getElementById('osm-count-badge')!.textContent = `${turbines.length} turbines · OSM embarqué`;
}

// ═══════════════════════════════════════════════
// MAIN
// ═══════════════════════════════════════════════
// ═══════════════════════════════════════════════
// MÉTÉO MARINE — mise à jour de la weather-strip
// ═══════════════════════════════════════════════
// ═══════════════════════════════════════════════
// MÉTÉO — génération des fenêtres d'intervention
// ═══════════════════════════════════════════════
// ═══════════════════════════════════════════════
// INTERFACES MÉTÉO + TOURNÉE
// ═══════════════════════════════════════════════
interface WeatherWindow {
  label: string;
  wind: number;
  windDir: string;
  swell: number;
  temp: number;
  accessible: boolean;
  color: string;
}

interface TourStop {
  turbine: Turbine;
  order: number;
  distFromPrev: number;
  etaMin: number;
}

interface Tour {
  stops: TourStop[];
  totalDistKm: number;
  totalTimeMin: number;
  fuelLiters: number;
  fuelCostEur: number;
  departPort: typeof PORT_SAINT_NAZAIRE;
}

// Cache météo réelle
let _weatherCache: WeatherWindow[] | null = null;
let _weatherCacheTime = 0;

// Fallback mock (si pas de clé ou erreur réseau)
function getDailyWeatherMock(): WeatherWindow[] {
  const day = new Date().getDate() + new Date().getMonth() * 31;
  const rng = (() => { let s = day * 7919; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 0xffffffff; }; })();
  const dirs = ['NO','N','NNO','ONO','O','SO'];
  const windows: WeatherWindow[] = [];
  const slots = ["Auj. 00h–08h","Auj. 08h–16h","Auj. 16h–00h","Dem. 08h–16h","Dem. 16h–00h"];
  let baseWind = 8 + rng() * 12, baseSwell = 0.6 + rng() * 1.2;
  for (const label of slots) {
    const wind  = Math.max(4, Math.min(28, baseWind  + (rng()-0.5)*4));
    const swell = Math.max(0.3, Math.min(3.5, baseSwell + (rng()-0.5)*0.4));
    const accessible = wind < 15 && swell < 1.5;
    windows.push({ label, wind: Math.round(wind), windDir: dirs[Math.floor(rng()*dirs.length)],
      swell: Math.round(swell*10)/10, temp: Math.round(12+rng()*6), accessible,
      color: accessible ? 'var(--green)' : wind > 20 ? 'var(--red)' : 'var(--yellow)' });
    baseWind += (rng()-0.48)*3; baseSwell += (rng()-0.48)*0.3;
  }
  return windows;
}

// Convertit degrés météo → cardinal français
function degToCardinal(deg: number): string {
  const dirs = ['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSO','SO','OSO','O','ONO','NO','NNO'];
  return dirs[Math.round(deg / 22.5) % 16];
}

// Fetch One Call 3.0 — retourne les fenêtres sur 48h
async function fetchOWMWeather(): Promise<WeatherWindow[]> {
  // Cache 10 minutes
  if (_weatherCache && Date.now() - _weatherCacheTime < 10 * 60 * 1000) return _weatherCache;

  try {
    // La clé est injectée côté proxy Vite — ne jamais l'exposer ici
    const url = `http://localhost:3001/owm/data/3.0/onecall?lat=${PARC_CENTER.lat}&lon=${PARC_CENTER.lon}&units=metric&exclude=minutely,alerts`;
    const resp = await fetch(url);
    if (!resp.ok) throw new Error(`OWM HTTP ${resp.status}`);
    const data = await resp.json();

    // Construire les 5 fenêtres de 8h à partir des données horaires
    const hourly = data.hourly as any[];
    const now = Date.now() / 1000;
    const windows: WeatherWindow[] = [];
    const slotLabels = ["Auj. 00h–08h","Auj. 08h–16h","Auj. 16h–00h","Dem. 08h–16h","Dem. 16h–00h"];

    for (let i = 0; i < 5; i++) {
      // Moyenne sur 8h pour chaque fenêtre
      const slice = hourly.slice(i * 8, i * 8 + 8).filter(Boolean);
      if (!slice.length) continue;
      const avgWind  = slice.reduce((a: number, h: any) => a + h.wind_speed * 1.944, 0) / slice.length; // m/s → kt
      const avgDeg   = slice[0].wind_deg;
      const avgTemp  = slice.reduce((a: number, h: any) => a + h.temp, 0) / slice.length;
      // OWM ne donne pas la houle directement — on estime à partir du vent (Beaufort approx)
      const estSwell = Math.min(3.5, Math.max(0.2, avgWind * 0.07));
      const accessible = avgWind < 15 && estSwell < 1.5;
      windows.push({
        label:      slotLabels[i] || `+${i*8}h`,
        wind:       Math.round(avgWind * 10) / 10,
        windDir:    degToCardinal(avgDeg),
        swell:      Math.round(estSwell * 10) / 10,
        temp:       Math.round(avgTemp),
        accessible,
        color: accessible ? 'var(--green)' : avgWind > 20 ? 'var(--red)' : 'var(--yellow)',
      });
    }

    // Compléter si moins de 5 fenêtres
    while (windows.length < 5) windows.push(...getDailyWeatherMock().slice(windows.length, windows.length+1));

    _weatherCache = windows;
    _weatherCacheTime = Date.now();
    console.log('[OWM] Météo chargée ✅', windows[1].wind + 'kt ' + windows[1].windDir);
    return windows;
  } catch(e) {
    console.warn('[OWM] Erreur, fallback mock:', e);
    return getDailyWeatherMock();
  }
}

// getDailyWeather reste synchrone pour les fonctions qui l'appellent déjà
// On pré-charge en async et on utilise le cache
function getDailyWeather(): WeatherWindow[] {
  return _weatherCache || getDailyWeatherMock();
}

// Pré-chargement asynchrone au démarrage
async function preloadWeather(): Promise<void> {
  _weatherCache = await fetchOWMWeather();
}

// ═══════════════════════════════════════════════
// TOURNÉE — calcul nearest-neighbor depuis le port
// ═══════════════════════════════════════════════
function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat/2)**2 + Math.cos(lat1*Math.PI/180)*Math.cos(lat2*Math.PI/180)*Math.sin(dLon/2)**2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

const BOAT_SPEED_KMH  = 22.2; // 12 nœuds
const INTERVENTION_MIN = 45;  // minutes par turbine
const FUEL_L_PER_KM    = 8;   // litres/km (CTV standard ~150L/h à 12 kt)
const FUEL_PRICE_EUR   = 1.45; // €/litre (gazole marin)

function computeTour(selectedTurbines: Turbine[]): Tour {
  if (selectedTurbines.length === 0) {
    return { stops: [], totalDistKm: 0, totalTimeMin: 0, departPort: PORT_SAINT_NAZAIRE };
  }
  const remaining = [...selectedTurbines];
  const stops: TourStop[] = [];
  let curLat = PORT_SAINT_NAZAIRE.lat;
  let curLon = PORT_SAINT_NAZAIRE.lon;
  let totalDist = 0;
  let totalTime = 0;

  while (remaining.length > 0) {
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const d = haversineKm(curLat, curLon, remaining[i].lat, remaining[i].lon);
      if (d < bestDist) { bestDist = d; bestIdx = i; }
    }
    const t = remaining.splice(bestIdx, 1)[0];
    const travelMin = (bestDist / BOAT_SPEED_KMH) * 60;
    totalTime += travelMin + INTERVENTION_MIN;
    totalDist += bestDist;
    stops.push({
      turbine: t,
      order: stops.length + 1,
      distFromPrev: Math.round(bestDist * 10) / 10,
      etaMin: Math.round(totalTime),
    });
    curLat = t.lat;
    curLon = t.lon;
  }
  const returnDist = haversineKm(curLat, curLon, PORT_SAINT_NAZAIRE.lat, PORT_SAINT_NAZAIRE.lon);
  totalDist += returnDist;
  totalTime += (returnDist / BOAT_SPEED_KMH) * 60;

  const fuelLiters = Math.round(totalDist * FUEL_L_PER_KM);
  return {
    stops,
    totalDistKm:  Math.round(totalDist * 10) / 10,
    totalTimeMin: Math.round(totalTime),
    fuelLiters,
    fuelCostEur:  Math.round(fuelLiters * FUEL_PRICE_EUR),
    departPort:   PORT_SAINT_NAZAIRE,
  };
}

function initWeather() {
  const windows = getDailyWeather();
  const current = windows[1]; // fenêtre 08h-16h = "maintenant"

  // Mettre à jour la weather-strip statique
  const strip = document.querySelector('.weather-strip')!;
  if (!strip) return;

  const accessColor = current.accessible ? 'var(--green)' : current.wind > 20 ? 'var(--red)' : 'var(--yellow)';
  const accessLabel = current.accessible ? '✓ AUTORISÉ' : current.wind > 20 ? '✗ INTERDIT' : '⚠ LIMITÉ';

  strip.innerHTML = `
    <div class="weather-item">💨 <span class="weather-val">${current.wind} kt ${current.windDir}</span></div>
    <div class="weather-item">🌊 Houle <span class="weather-val">${current.swell} m</span></div>
    <div class="weather-item">🌡️ <span class="weather-val">${current.temp}°C</span></div>
    <div class="weather-item">⚓ <span class="weather-val" style="color:${accessColor}">${accessLabel}</span></div>
    <div class="weather-item weather-windows-toggle" id="weather-toggle" title="Fenêtres d'intervention">
      📅 <span class="weather-val" style="color:var(--accent);cursor:pointer">Fenêtres ▾</span>
    </div>
    <div class="weather-item" style="margin-left:auto;color:var(--accent)" id="osm-count-badge">—</div>
  `;

  // Panneau fenêtres météo
  const panel = document.getElementById('weather-panel')!;
  if (!panel) return;

  panel.innerHTML = `
    <div class="wp-header">
      <span class="wp-title">⚓ Fenêtres d'intervention — ${PORT_SAINT_NAZAIRE.name}</span>
      <span class="wp-sub">CTV · Critères : vent &lt; 15 kt · houle &lt; 1.5 m</span>
    </div>
    <div class="wp-windows">
      ${windows.map(w => `
        <div class="wp-window ${w.accessible ? 'ok' : 'nok'}">
          <div class="wp-window-label">${w.label}</div>
          <div class="wp-window-data">
            <span>💨 ${w.wind} kt ${w.windDir}</span>
            <span>🌊 ${w.swell} m</span>
            <span style="color:${w.color};font-weight:700">${w.accessible ? '✓ OK' : '✗ NON'}</span>
          </div>
        </div>
      `).join('')}
    </div>
  `;

  // Event delegation sur la strip (robuste même après innerHTML)
  (strip as HTMLElement).addEventListener('click', (e: Event) => {
    const target = e.target as Element;
    if (target.closest('#weather-toggle')) {
      e.stopPropagation();
      panel.classList.toggle('open');
    }
  });

  // Fermer si clic en dehors de la strip et du panel
  document.addEventListener('click', (e: Event) => {
    const target = e.target as Element;
    if (!target.closest('.weather-strip') && !target.closest('#weather-panel')) {
      panel.classList.remove('open');
    }
  });
}

// ═══════════════════════════════════════════════
// TOURNÉE OPTIMISÉE — sélection + panneau + carte
// ═══════════════════════════════════════════════
function toggleTourSelection(id: string) {
  if (tourSelection.has(id)) {
    tourSelection.delete(id);
  } else {
    tourSelection.add(id);
  }
  renderTurbines();

  // Mettre à jour le badge compteur
  const badge = document.getElementById('tour-count')!;
  if (badge) badge.textContent = String(tourSelection.size);
  document.getElementById('tour-bar')?.classList.toggle('has-selection', tourSelection.size > 0);

  // Mettre à jour le bouton dans le panneau si ouvert
  if (currentTurbine) {
    const tourBtn = document.getElementById('vp-btn-tour');
    if (tourBtn) {
      const inT = tourSelection.has(id);
      tourBtn.textContent = inT ? '✕ Retirer de la tournée' : '⚓ Ajouter à la tournée';
      tourBtn.className = 'vp-tour-btn' + (inT ? ' in-tour' : '');
    }
  }

  // Rafraîchir le panneau tournée s'il est ouvert
  if (tourPanelOpen) renderTourPanel();
}

function openTourPanel() {
  const panel = document.getElementById('tour-panel')!;
  if (!panel) return;
  panel.classList.add('open');
  tourPanelOpen = true;
  renderTourPanel();
}

function closeTourPanel() {
  document.getElementById('tour-panel')?.classList.remove('open');
  tourPanelOpen = false;
  clearTourLayer();
}

function clearTourLayer() {
  if (tourLayer) { tourLayer.clearLayers(); }
}

function renderTourPanel() {
  const body = document.getElementById('tour-panel-body')!;
  if (!body) return;

  if (tourSelection.size === 0) {
    body.innerHTML = `<div class="tour-empty">Aucune turbine sélectionnée.<br>Cliquez sur une turbine → <strong>Ajouter à la tournée</strong></div>`;
    clearTourLayer();
    return;
  }

  const selected = turbines.filter(t => tourSelection.has(t.id));
  const tour = computeTour(selected);

  // Tracer sur la carte
  drawTourOnMap(tour);

  const h = Math.floor(tour.totalTimeMin / 60);
  const m = tour.totalTimeMin % 60;
  const windows = getDailyWeather();
  const bestWindow = windows.find(w => w.accessible);

  body.innerHTML = `
    <div class="tour-summary">
      <div class="tour-stat"><div class="tour-stat-val">${tour.stops.length}</div><div class="tour-stat-label">Turbines</div></div>
      <div class="tour-stat"><div class="tour-stat-val">${tour.totalDistKm} km</div><div class="tour-stat-label">Distance</div></div>
      <div class="tour-stat"><div class="tour-stat-val">${h}h${String(m).padStart(2,'0')}</div><div class="tour-stat-label">Durée</div></div>
      <div class="tour-stat"><div class="tour-stat-val" style="color:var(--yellow)">${tour.fuelCostEur} €</div><div class="tour-stat-label">Carburant</div></div>
    </div>
    ${bestWindow ? `
    <div class="tour-meteo-hint">
      <span style="color:var(--green)">✓</span> Prochaine fenêtre : <strong>${bestWindow.label}</strong>
      · ${bestWindow.wind} kt · houle ${bestWindow.swell} m
    </div>` : `<div class="tour-meteo-hint" style="color:var(--red)">⚠ Aucune fenêtre accessible dans les 48h</div>`}
    <div class="tour-stops">
      <div class="tour-stop port-stop">
        <div class="tour-stop-num">⚓</div>
        <div class="tour-stop-info">
          <div class="tour-stop-name">Port de Saint-Nazaire</div>
          <div class="tour-stop-meta">Point de départ</div>
        </div>
      </div>
      ${tour.stops.map((s, i) => `
        <div class="tour-stop">
          <div class="tour-stop-num">${s.order}</div>
          <div class="tour-stop-info">
            <div class="tour-stop-name">${s.turbine.osmRef}
              <span class="tour-stop-status" style="color:${statusColor(s.turbine.status)}">${statusLabel(s.turbine.status)}</span>
            </div>
            <div class="tour-stop-meta">${s.distFromPrev} km · +${INTERVENTION_MIN} min · ETA ${s.etaMin}min</div>
          </div>
          <button class="tour-stop-remove" data-id="${s.turbine.id}" title="Retirer">✕</button>
        </div>
      `).join('')}
      <div class="tour-stop port-stop">
        <div class="tour-stop-num">⚓</div>
        <div class="tour-stop-info">
          <div class="tour-stop-name">Retour port Saint-Nazaire</div>
          <div class="tour-stop-meta">Fin de tournée</div>
        </div>
      </div>
    </div>
    <div class="tour-actions">
      <button id="tour-btn-clear" class="tour-btn-secondary">🗑 Vider la sélection</button>
      <button id="tour-btn-export" class="tour-btn-primary">📋 Exporter ordre de mission</button>
    </div>
  `;

  // Events
  body.querySelectorAll('.tour-stop-remove').forEach(btn => {
    btn.addEventListener('click', () => {
      tourSelection.delete((btn as HTMLElement).dataset.id!);
      renderTurbines();
      document.getElementById('tour-count')!.textContent = String(tourSelection.size);
      document.getElementById('tour-bar')?.classList.toggle('has-selection', tourSelection.size > 0);
      renderTourPanel();
    });
  });

  document.getElementById('tour-btn-clear')?.addEventListener('click', () => {
    tourSelection.clear();
    renderTurbines();
    document.getElementById('tour-count')!.textContent = '0';
    document.getElementById('tour-bar')?.classList.remove('has-selection');
    renderTourPanel();
  });

  document.getElementById('tour-btn-export')?.addEventListener('click', () => exportTourMission(tour));
}

function drawTourOnMap(tour: Tour) {
  if (!tourLayer) {
    tourLayer = L.layerGroup().addTo(map);
  }
  tourLayer.clearLayers();
  if (tour.stops.length === 0) return;

  // Ligne de route
  const points: [number, number][] = [
    [PORT_SAINT_NAZAIRE.lat, PORT_SAINT_NAZAIRE.lon],
    ...tour.stops.map(s => [s.turbine.lat, s.turbine.lon] as [number, number]),
    [PORT_SAINT_NAZAIRE.lat, PORT_SAINT_NAZAIRE.lon],
  ];
  L.polyline(points, { color: '#00d4ff', weight: 2, opacity: 0.7, dashArray: '6,4' }).addTo(tourLayer!);

  // Marqueur port
  L.marker([PORT_SAINT_NAZAIRE.lat, PORT_SAINT_NAZAIRE.lon], {
    icon: L.divIcon({
      className: '',
      html: `<div style="width:14px;height:14px;border-radius:3px;background:#00d4ff;box-shadow:0 0 8px #00d4ff88;display:flex;align-items:center;justify-content:center;font-size:8px;color:#000;font-weight:700">⚓</div>`,
      iconSize: [14, 14], iconAnchor: [7, 7],
    })
  }).addTo(tourLayer!);

  // Numéros d'ordre sur les turbines
  tour.stops.forEach(s => {
    L.marker([s.turbine.lat, s.turbine.lon], {
      icon: L.divIcon({
        className: '',
        html: `<div style="width:18px;height:18px;border-radius:50%;background:#00d4ff;border:2px solid #fff;display:flex;align-items:center;justify-content:center;font-size:9px;color:#000;font-weight:700;margin-left:-9px;margin-top:-9px">${s.order}</div>`,
        iconSize: [0, 0], iconAnchor: [0, 0],
      })
    }).addTo(tourLayer!);
  });
}

function exportTourMission(tour: Tour) {
  const now = new Date().toLocaleDateString('fr-FR');
  const windows = getDailyWeather();
  const best = windows.find(w => w.accessible);
  let txt = `ORDRE DE MISSION — TOURNÉE MAINTENANCE OFFSHORE\n`;
  txt += `Parc éolien de Saint-Nazaire (Banc de Guérande)\n`;
  txt += `Généré le : ${now}\n`;
  txt += `${'═'.repeat(50)}\n\n`;
  txt += `PORT DE DÉPART : Saint-Nazaire\n`;
  txt += `FENÊTRE RECOMMANDÉE : ${best ? best.label + ' — ' + best.wind + ' kt / houle ' + best.swell + ' m' : 'Aucune disponible'}\n`;
  txt += `DISTANCE TOTALE : ${tour.totalDistKm} km\n`;
  txt += `DURÉE ESTIMÉE : ${Math.floor(tour.totalTimeMin/60)}h${String(tour.totalTimeMin%60).padStart(2,'0')}\n`;
  txt += `CARBURANT ESTIMÉ : ${tour.fuelLiters} L — ${tour.fuelCostEur} €\n\n`;
  txt += `ITINÉRAIRE OPTIMISÉ :\n`;
  txt += `  0. ⚓ Port de Saint-Nazaire (départ)\n`;
  tour.stops.forEach(s => {
    const td = getTurbineData(s.turbine.osmRef, s.turbine.status);
    txt += `  ${s.order}. Turbine ${s.turbine.osmRef} — ${statusLabel(s.turbine.status)}\n`;
    txt += `     N° série : ${td.serialNumber}\n`;
    txt += `     Distance : ${s.distFromPrev} km · ETA +${s.etaMin} min\n`;
    txt += `     Alerte : ${td.alertCode || 'Aucune'}\n\n`;
  });
  txt += `  Retour port Saint-Nazaire\n`;
  const blob = new Blob([txt], { type: 'text/plain' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = `tournee-${now.replace(/\//g,'-')}.txt`; a.click();
}

// ═══════════════════════════════════════════════
// BARRE TOURNÉE — initialisation
// ═══════════════════════════════════════════════
function initTourBar() {
  document.getElementById('tour-bar-btn')?.addEventListener('click', () => {
    if (tourPanelOpen) closeTourPanel();
    else openTourPanel();
  });
  document.getElementById('tour-panel-close')?.addEventListener('click', closeTourPanel);
}

// ═══════════════════════════════════════════════
// CONTRÔLE TAILLE DE POLICE
// ═══════════════════════════════════════════════
function initFontScale() {
  // Base par défaut : 13px (légèrement plus grand que le défaut navigateur de 11-12px)
  const STEP = 1;
  const MIN  = 10;
  const MAX  = 20;
  let size = parseInt(localStorage.getItem('windpark-fs') || '13');

  function applyScale(s: number) {
    size = Math.min(Math.max(s, MIN), MAX);
    document.documentElement.style.fontSize = size + 'px';
    // Aussi mettre à jour --fs-base pour les calc() existants
    document.documentElement.style.setProperty('--fs-base', String(size / 13));
    localStorage.setItem('windpark-fs', String(size));
    const badge = document.getElementById('fs-value');
    if (badge) badge.textContent = size + 'px';
    console.log('[FontScale] font-size =', size + 'px', '/ --fs-base =', (size/13).toFixed(2));
  }

  applyScale(size);

  const btnUp   = document.getElementById('fs-up');
  const btnDown = document.getElementById('fs-down');

  console.log('[FontScale] btnUp:', btnUp, '/ btnDown:', btnDown);

  btnUp?.addEventListener('click',   () => applyScale(size + STEP));
  btnDown?.addEventListener('click', () => applyScale(size - STEP));
}

async function main() {
  setLoading(10, 'Initialisation de la carte...');
  initMap();

  setLoading(30, 'Chargement données turbines...');
  const osmOk = await fetchFromOSM();
  if (!osmOk || turbines.length === 0) {
    setLoading(70, 'Chargement données OSM embarquées...');
    loadOSMEmbedded();
  }

  setLoading(95, `✓ ${turbines.length} turbines chargées`);
  renderTurbines();
  buildSidebar();
  updateKPIs();

  // Filtres
  document.querySelectorAll('.filter-btn').forEach(btn => {
    (btn as HTMLElement).onclick = () => {
      document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentFilter = (btn as HTMLElement).dataset.filter || 'all';
      renderTurbines();
      buildSidebar();
    };
  });

  // Fit bounds
  if (turbines.length > 0) {
    const lats = turbines.map(t => t.lat);
    const lons = turbines.map(t => t.lon);
    map.fitBounds([
      [Math.min(...lats) - 0.01, Math.min(...lons) - 0.01],
      [Math.max(...lats) + 0.01, Math.max(...lons) + 0.01],
    ], { padding: [30, 30] });
  }

  // Fermer panneau visionneuse
  document.getElementById('btn-close-viewer')!.onclick = closeViewerPanel;

  // ── Resize panneau visionneuse ──────────────────────
  const viewerPanel  = document.getElementById('viewer-panel');
  const resizeHandle = document.getElementById('vp-resize-handle');
  const MIN_W = 320;
  const MAX_W = () => window.innerWidth - 400;

  let isResizing = false;
  let resizeStartX = 0;
  let resizeStartW = 0;

  if (resizeHandle && viewerPanel) {
    resizeHandle.addEventListener('mousedown', (e: MouseEvent) => {
      if (!viewerPanel.classList.contains('open')) return;
      isResizing = true;
      resizeStartX = e.clientX;
      resizeStartW = viewerPanel.offsetWidth;
      resizeHandle.classList.add('dragging');
      viewerPanel.classList.add('resizing');
      document.body.style.cursor = 'ew-resize';
      document.body.style.userSelect = 'none';
      e.preventDefault();
    });

    document.addEventListener('mousemove', (e: MouseEvent) => {
      if (!isResizing) return;
      const delta = resizeStartX - e.clientX;
      const newW  = Math.min(Math.max(resizeStartW + delta, MIN_W), MAX_W());
      viewerPanel.style.width = newW + 'px';
      map.invalidateSize();
    });

    document.addEventListener('mouseup', () => {
      if (!isResizing) return;
      isResizing = false;
      resizeHandle.classList.remove('dragging');
      viewerPanel.classList.remove('resizing');
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      map.invalidateSize();
    });
  }

  // Fonction helper pour afficher/masquer la poignée
  function setResizeHandleVisible(visible: boolean) {
    resizeHandle?.classList.toggle('visible', visible);
  }

  // Charger IFC
  const fileInput = document.getElementById('ifc-file') as HTMLInputElement;
  fileInput.addEventListener('change', async (e) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    fileInput.value = '';
    await loadIfcFile(file);
  });

  // ── Resize vertical zone 3D ↕ ──────────────────────
  const vertHandle  = document.getElementById('vp-vertical-handle');
  const viewer3dWrap = document.getElementById('viewer-3d-wrap');
  const MIN_3D_H = 150;
  const MAX_3D_H = () => window.innerHeight - 200;

  let isVResizing = false;
  let vResizeStartY = 0;
  let vResizeStartH = 0;

  vertHandle?.addEventListener('mousedown', (e: MouseEvent) => {
    isVResizing = true;
    vResizeStartY = e.clientY;
    vResizeStartH = viewer3dWrap?.offsetHeight ?? 300;
    vertHandle.classList.add('dragging');
    document.body.style.cursor = 'ns-resize';
    document.body.style.userSelect = 'none';
    e.preventDefault();
  });

  document.addEventListener('mousemove', (e: MouseEvent) => {
    if (!isVResizing || !viewer3dWrap) return;
    const delta = e.clientY - vResizeStartY;
    const newH  = Math.min(Math.max(vResizeStartH + delta, MIN_3D_H), MAX_3D_H());
    viewer3dWrap.style.flex = 'none';
    viewer3dWrap.style.height = newH + 'px';
  });

  document.addEventListener('mouseup', () => {
    if (!isVResizing) return;
    isVResizing = false;
    vertHandle?.classList.remove('dragging');
    document.body.style.cursor = '';
    document.body.style.userSelect = '';
  });

  // Météo marine — pré-charge les données réelles puis init l'UI
  await preloadWeather();
  initWeather();

  // Couche vent animée — après preload météo ET après que le CDN leaflet-velocity soit chargé
  addWindCanvasOverlay();

  // Toggle couche vent (particles canvas native)
  document.getElementById('wind-layer-toggle')?.addEventListener('click', () => {
    const toggle = document.getElementById('wind-layer-toggle')!;
    if (windLayerVisible) {
      _windEngine?.stop();
      windLayerVisible = false;
      toggle.classList.add('off');
    } else {
      _windEngine?.start();
      windLayerVisible = true;
      toggle.classList.remove('off');
    }
  });

  // Tournée optimisée
  initTourBar();

  // Assistant IA
  initAI();

  // ── Contrôle taille de police ───────────────────────
  initFontScale();

  // Collapsibles visionneuse
  document.querySelectorAll('.vp-section-header').forEach(header => {
    header.addEventListener('click', () => {
      const id = (header as HTMLElement).dataset.target;
      if (id) document.getElementById(id)?.classList.toggle('collapsed');
    });
  });

  hideLoading();

  // Force Leaflet à recalculer la taille après disparition du loading overlay
  setTimeout(() => {
    map.invalidateSize();
    // Re-fit bounds pour recentrer
    if (turbines.length > 0) {
      const lats = turbines.map(t => t.lat);
      const lons = turbines.map(t => t.lon);
      map.fitBounds([
        [Math.min(...lats) - 0.02, Math.min(...lons) - 0.02],
        [Math.max(...lats) + 0.02, Math.max(...lons) + 0.02],
      ], { padding: [40, 40] });
    }
  }, 600);
}

main().catch(console.error);