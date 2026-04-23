/**
 * WindPark OS — Visionneuse IFC Turbine
 *
 * ✅ Même stack qu'AssetsBoard : @thatopen/components 3.3.0 + web-ifc 0.0.75
 * ✅ Chargement fichier IFC turbine avec spinner
 * ✅ Highlighter clic sur composant → propriétés IFC
 * ✅ All Properties + export JSON (hérité d'AssetsBoard)
 * ✅ Infos turbine depuis params URL (?id=C01&status=ok)
 * ✅ Retour carte index.html
 */

import "./style.css";
import "./turbine.css";
import * as THREE from "three";
import * as OBC from "@thatopen/components";
import * as OBF from "@thatopen/components-front";

// ═══════════════════════════════════════════════════════════════
// URL params — récupère l'ID turbine depuis index.html
// ═══════════════════════════════════════════════════════════════
const urlParams = new URLSearchParams(window.location.search);
const turbineId     = urlParams.get("id")     ?? "—";
const turbineRef    = urlParams.get("ref")    ?? turbineId;
const turbineStatus = urlParams.get("status") ?? "ok";
const turbineLat    = urlParams.get("lat")    ?? "—";
const turbineLon    = urlParams.get("lon")    ?? "—";
const turbineOsmId  = urlParams.get("osmid")  ?? "—";

// ═══════════════════════════════════════════════════════════════
// Status helpers
// ═══════════════════════════════════════════════════════════════
const STATUS_COLORS: Record<string, string> = {
  ok:   "#00ff88",
  warn: "#ffcc00",
  stop: "#ff3355",
};
const STATUS_LABELS: Record<string, string> = {
  ok:   "En production",
  warn: "Alerte active",
  stop: "Arrêt",
};

function statusColor(s: string) {
  return STATUS_COLORS[s] ?? "#4a5568";
}
function statusLabel(s: string) {
  return STATUS_LABELS[s] ?? "Inconnu";
}

// ═══════════════════════════════════════════════════════════════
// Globals (même pattern AssetsBoard)
// ═══════════════════════════════════════════════════════════════
const components = new OBC.Components();
const world = components.get(OBC.Worlds).create<
  OBC.SimpleScene,
  OBC.SimpleCamera,
  OBC.SimpleRenderer
>();

let _isLoadingIfc = false;
let _ifcLoadToken = 0;

let fragments: OBC.FragmentsManager;
let ifcLoader: OBC.IfcLoader;
let currentModel: any | null = null;
let highlighter: any = null;

// ─── UI refs ──────────────────────────────────────────────────
const rpName      = document.getElementById("rp-name")       as HTMLElement;
const rpGuid      = document.getElementById("rp-guid")       as HTMLElement;
const rpType      = document.getElementById("rp-type")       as HTMLElement;
const rpStatus    = document.getElementById("rp-status")     as HTMLElement;

const rpRows: Record<string, HTMLElement> = {
  name:   document.getElementById("rp-row-name")   as HTMLElement,
  guid:   document.getElementById("rp-row-guid")   as HTMLElement,
  type:   document.getElementById("rp-row-type")   as HTMLElement,
  status: document.getElementById("rp-row-status") as HTMLElement,
};
const rpEmptyHint       = document.getElementById("rp-empty-hint")      as HTMLElement;
const allpropsContainer = document.getElementById("allprops-container") as HTMLElement;
const allpropsEmpty     = document.getElementById("allprops-empty")     as HTMLElement;
const propsCount        = document.getElementById("props-count")        as HTMLElement;
const btnExportJson     = document.getElementById("btn-export-json")    as HTMLButtonElement;

let currentAllProps: { Pset: string; Propriété: string; Valeur: string }[] = [];
let currentRawData: any = null;
let currentExpressId: number | null = null;

// ═══════════════════════════════════════════════════════════════
// Logger (même pattern AssetsBoard)
// ═══════════════════════════════════════════════════════════════
function logSep(t: string) { console.log("\n" + "═".repeat(60) + "\n  " + t + "\n" + "═".repeat(60)); }
function logInfo(m: string) { console.log(`  ℹ️  ${m}`); }
function logOk(m: string)   { console.log(`  ✅ ${m}`); }
function logWarn(m: string) { console.warn(`  ⚠️  ${m}`); }
function logErr(m: string)  { console.error(`  ❌ ${m}`); }

// ═══════════════════════════════════════════════════════════════
// Pset helpers (copiés à l'identique d'AssetsBoard)
// ═══════════════════════════════════════════════════════════════
function getValueRecursiveSafe(
  data: any, keys: string[], maxDepth = 8,
  visited: WeakSet<object> = new WeakSet()
): string | null {
  if (!data || typeof data !== "object") return null;
  if (visited.has(data)) return null;
  visited.add(data);
  for (const k of keys) {
    const v = data[k];
    if (v !== undefined && v !== null) {
      if (typeof v === "object" && "value" in v) return String(v.value);
      if (typeof v !== "object") return String(v);
    }
  }
  if (maxDepth <= 0) return null;
  for (const k of Object.keys(data)) {
    const v = data[k];
    if (!Array.isArray(v)) continue;
    for (const child of v) {
      const got = getValueRecursiveSafe(child, keys, maxDepth - 1, visited);
      if (got !== null) return got;
    }
  }
  return null;
}

function getPsetNominalValue(data: any, propLabel: string): string | null {
  if (!data || typeof data !== "object") return null;
  const visited = new WeakSet<object>();
  const walk = (node: any, depth: number): string | null => {
    if (!node || typeof node !== "object" || depth <= 0) return null;
    if (visited.has(node)) return null;
    visited.add(node);
    const nameAttr = node.Name?.value ?? node.Name?.Value ?? null;
    if (typeof nameAttr === "string" && nameAttr.trim().toLowerCase() === propLabel.toLowerCase()) {
      const nv = node.NominalValue?.value ?? node.NominalValue?.Value ?? null;
      if (nv !== undefined && nv !== null) return String(nv);
    }
    for (const k of Object.keys(node)) {
      if (k === "DefinesOcurrence") continue;
      const v = node[k];
      if (!Array.isArray(v)) continue;
      for (const child of v) {
        const got = walk(child, depth - 1);
        if (got !== null) return got;
      }
    }
    return null;
  };
  return walk(data, 12);
}

async function getItemDataFast(expressId: number): Promise<any | null> {
  if (!currentModel) return null;
  try {
    const [data] = await currentModel.getItemsData([expressId], {
      attributesDefault: true,
      relations: { IsDefinedBy: { attributes: true, relations: true } },
    });
    return data ?? null;
  } catch (e: any) {
    const msg = String(e?.message ?? e);
    if (!msg.includes("Model not found")) logWarn(`getItemDataFast(${expressId}): ${msg}`);
    return null;
  }
}

// ═══════════════════════════════════════════════════════════════
// Flatten all properties (identique AssetsBoard)
// ═══════════════════════════════════════════════════════════════
function flattenAllProps(
  data: any,
  result: { Pset: string; Propriété: string; Valeur: string }[] = [],
  visited: WeakSet<object> = new WeakSet()
): { Pset: string; Propriété: string; Valeur: string }[] {
  if (!data || typeof data !== "object") return result;
  if (visited.has(data)) return result;
  visited.add(data);

  for (const k of ["Name", "Tag", "ObjectType", "Description", "PredefinedType", "GlobalId"]) {
    if (data[k] !== undefined && data[k] !== null) {
      const v = data[k]?.value !== undefined ? data[k].value : data[k];
      if (typeof v !== "object") {
        result.push({ Pset: "(Direct)", Propriété: k, Valeur: String(v) });
      }
    }
  }

  if (Array.isArray(data.IsDefinedBy)) {
    for (const rel of data.IsDefinedBy) {
      const rpd = rel?.RelatingPropertyDefinition;
      if (!rpd) continue;
      const psetName = rpd.Name?.value ?? rpd.Name ?? "Pset?";
      if (Array.isArray(rpd.HasProperties)) {
        for (const prop of rpd.HasProperties) {
          const propName = prop?.Name?.value ?? prop?.Name ?? "?";
          const propVal  =
            prop?.NominalValue?.value ?? prop?.NominalValue?.Value ??
            prop?.NominalValue ?? "—";
          result.push({ Pset: String(psetName), Propriété: String(propName), Valeur: String(propVal) });
        }
      }
      if (Array.isArray(rpd.Quantities)) {
        for (const q of rpd.Quantities) {
          const qName = q?.Name?.value ?? q?.Name ?? "?";
          const qVal =
            q?.LengthValue?.value ?? q?.AreaValue?.value ?? q?.VolumeValue?.value ??
            q?.WeightValue?.value ?? q?.CountValue?.value ?? q?.TimeValue?.value ??
            q?.LengthValue ?? q?.AreaValue ?? q?.VolumeValue ?? "—";
          result.push({ Pset: String(psetName), Propriété: String(qName), Valeur: String(qVal) });
        }
      }
    }
  }
  return result;
}

// ═══════════════════════════════════════════════════════════════
// Panel sélection
// ═══════════════════════════════════════════════════════════════
async function updateSelectionPanel(expressId: number) {
  const data = await getItemDataFast(expressId);
  currentExpressId = expressId;
  currentRawData = data;

  const show = (key: string, val: string | null) => {
    const row = rpRows[key];
    if (!row) return;
    row.style.display = (!val || val === "—" || val.trim() === "") ? "none" : "";
  };

  if (!data) {
    Object.values(rpRows).forEach(r => { r.style.display = "none"; });
    rpEmptyHint.style.display = "";
    clearAllProps();
    return;
  }

  rpEmptyHint.style.display = "none";
  logSep(`🔬 SÉLECTION — expressId: ${expressId}`);

  // Nom
  const name =
    data.Name?.value ?? data.Name ?? data.LongName?.value ?? data.LongName ?? null;
  rpName.textContent = name ?? "—";
  show("name", name);

  // GUID
  const guid =
    data._guid?.value ??
    (typeof data._guid === "string" ? data._guid : null) ??
    data.GlobalId?.value ??
    (typeof data.GlobalId === "string" ? data.GlobalId : null) ??
    getValueRecursiveSafe(data, ["_guid", "GlobalId"]) ?? null;
  rpGuid.textContent = guid ?? "—";
  show("guid", guid);

  // Type IFC
  const ifcTypeName =
    data._category?.value ?? data._category ??
    data.ObjectType?.value ?? data.ObjectType ?? null;
  rpType.textContent = ifcTypeName ?? "—";
  show("type", ifcTypeName);

  // Statut depuis Pset_TurbineData (si défini dans l'IFC)
  const ifcStatut =
    getPsetNominalValue(data, "Statut") ??
    getPsetNominalValue(data, "Status") ?? null;
  rpStatus.textContent = ifcStatut ?? "—";
  show("status", ifcStatut);

  logInfo(`Sélection: GUID=${guid} | Nom=${name} | Type=${ifcTypeName}`);

  // All Properties
  const flat = flattenAllProps(data);
  currentAllProps = flat;
  renderAllProps(flat);
}

function clearAllProps() {
  currentAllProps = [];
  currentRawData = null;
  currentExpressId = null;
  allpropsContainer.innerHTML = "";
  allpropsContainer.style.display = "none";
  allpropsEmpty.style.display = "";
  propsCount.style.display = "none";
  btnExportJson.style.display = "none";
}

function renderAllProps(props: { Pset: string; Propriété: string; Valeur: string }[]) {
  if (props.length === 0) { clearAllProps(); return; }
  allpropsEmpty.style.display = "none";
  allpropsContainer.style.display = "";
  propsCount.style.display = "";
  propsCount.textContent = String(props.length);
  btnExportJson.style.display = "";

  const grouped = new Map<string, { Propriété: string; Valeur: string }[]>();
  for (const p of props) {
    if (!grouped.has(p.Pset)) grouped.set(p.Pset, []);
    grouped.get(p.Pset)!.push({ Propriété: p.Propriété, Valeur: p.Valeur });
  }

  allpropsContainer.innerHTML = "";
  for (const [pset, entries] of grouped) {
    const group = document.createElement("div");
    group.className = "pset-group";
    const header = document.createElement("div");
    header.className = "pset-name";
    header.textContent = pset;
    group.appendChild(header);
    const body = document.createElement("div");
    body.className = "pset-props";
    for (const entry of entries) {
      const row = document.createElement("div");
      row.className = "prop-row";
      row.innerHTML = `
        <span class="prop-key" title="${entry.Propriété}">${entry.Propriété}</span>
        <span class="prop-val" title="${entry.Valeur}">${entry.Valeur}</span>
      `;
      body.appendChild(row);
    }
    group.appendChild(body);
    allpropsContainer.appendChild(group);
  }
}

// ═══════════════════════════════════════════════════════════════
// Export JSON (identique AssetsBoard)
// ═══════════════════════════════════════════════════════════════
function serializeIfcData(obj: any, depth = 0, visited = new WeakSet<object>()): any {
  if (depth > 20) return "[max depth]";
  if (obj === null || obj === undefined) return null;
  if (typeof obj !== "object") return obj;
  if (visited.has(obj)) return "[circular]";
  visited.add(obj);
  if (Array.isArray(obj)) return obj.map(item => serializeIfcData(item, depth + 1, visited));
  const keys = Object.keys(obj);
  if (keys.length <= 3 && "value" in obj) {
    const val = obj.value;
    if (typeof val !== "object") return val;
    return serializeIfcData(val, depth + 1, visited);
  }
  const result: Record<string, any> = {};
  for (const k of keys) {
    if (k === "DefinesOcurrence" || k === "_model" || k === "_parentModel") continue;
    try { result[k] = serializeIfcData(obj[k], depth + 1, visited); }
    catch { result[k] = "[error]"; }
  }
  return result;
}

function exportPropsAsJson() {
  if (!currentRawData && currentAllProps.length === 0) return;
  const payload: any = {
    turbineId: turbineId,
    expressId: currentExpressId,
    exportDate: new Date().toISOString(),
    propertiesTable: currentAllProps,
  };
  if (currentRawData) payload.rawData = serializeIfcData(currentRawData);
  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: "application/json" });
  const url  = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `turbine-${turbineId}-${currentExpressId ?? "unknown"}.json`;
  a.click();
  URL.revokeObjectURL(url);
  logOk(`Export JSON : ${currentAllProps.length} propriétés`);
}

// ═══════════════════════════════════════════════════════════════
// Spinner
// ═══════════════════════════════════════════════════════════════
function showSpinner(label = "Chargement…") {
  const el = document.getElementById("loading-spinner")!;
  el.classList.remove("hidden");
  const lab = el.querySelector(".spinner-label") as HTMLElement;
  if (lab) lab.textContent = label;
}
function hideSpinner() {
  document.getElementById("loading-spinner")!.classList.add("hidden");
}

// ═══════════════════════════════════════════════════════════════
// Highlighter (identique AssetsBoard)
// ═══════════════════════════════════════════════════════════════
function initHighlighter() {
  const hl = components.get(OBF.Highlighter);
  hl.setup({ world, selectName: "select" });
  hl.events.select.onHighlight.add(async (selection: any) => {
    const expressId = extractFirstExpressId(selection);
    if (expressId == null) return;
    await updateSelectionPanel(expressId);
  });
  highlighter = hl;
  logOk("Highlighter actif");
}

function extractFirstExpressId(selection: any): number | null {
  if (!selection) return null;
  const keys = Object.keys(selection);
  if (!keys.length) return null;
  const set = selection[keys[0]];
  if (!set) return null;
  if (set instanceof Set) {
    const first = set.values().next().value;
    return typeof first === "number" ? first : null;
  }
  if (Array.isArray(set)) return typeof set[0] === "number" ? set[0] : null;
  return null;
}

// ═══════════════════════════════════════════════════════════════
// IFC Loading (identique AssetsBoard)
// ═══════════════════════════════════════════════════════════════
async function loadIfcFile(file: File) {
  const myToken = ++_ifcLoadToken;
  _isLoadingIfc = true;

  logSep(`📂 Chargement turbine IFC: ${file.name}`);
  showSpinner("Conversion IFC…");

  const placeholder = document.getElementById("viewer-placeholder");
  if (placeholder) placeholder.style.display = "none";

  try {
    if (currentModel) {
      world.scene.three.remove(currentModel.object);
      currentModel = null;
    }
    try {
      for (const [, m] of fragments.list) {
        if (m?.object) world.scene.three.remove(m.object);
      }
      // @ts-ignore
      fragments.list.clear?.();
    } catch { /* ignore */ }

    Object.values(rpRows).forEach(r => { r.style.display = "none"; });
    rpEmptyHint.style.display = "";
    clearAllProps();

    const buffer = await file.arrayBuffer();
    const bytes  = new Uint8Array(buffer);
    const modelId = `turbine_${turbineId}__${Date.now()}`;

    await ifcLoader.load(bytes, false, modelId, {
      processData: {
        progressCallback: (p: number) => {
          if (!_isLoadingIfc || myToken !== _ifcLoadToken) return;
          showSpinner(`Conversion IFC… ${Math.round(p * 100)}%`);
        },
      },
    });

    logOk(`Conversion IFC terminée: ${modelId}`);

    const badge = document.getElementById("model-name-badge")!;
    const info  = document.getElementById("model-info")!;
    badge.textContent = file.name.replace(".ifc", "");
    info.classList.remove("hidden");

  } catch (e) {
    logErr(`Chargement IFC: ${e}`);
    throw e;
  } finally {
    if (myToken === _ifcLoadToken) _isLoadingIfc = false;
    hideSpinner();
  }
}

// ═══════════════════════════════════════════════════════════════
// Animation loop
// ═══════════════════════════════════════════════════════════════
function animate() {
  requestAnimationFrame(animate);
  world.renderer.three.render(world.scene.three, world.camera.three);
  if (!_isLoadingIfc) fragments?.core.update(false);
}

// ═══════════════════════════════════════════════════════════════
// Turbine info panel (depuis URL params)
// ═══════════════════════════════════════════════════════════════
function renderTurbineInfo() {
  // Badge header
  const badge = document.getElementById("turbine-id-badge");
  if (badge) {
    badge.textContent = turbineRef !== "—" ? turbineRef : turbineId;
    badge.style.setProperty("--status-color", statusColor(turbineStatus));
  }

  // Panel info
  const body = document.getElementById("turbine-info-body");
  if (!body) return;

  const c = statusColor(turbineStatus);
  const bgBadge = turbineStatus === "ok"
    ? "rgba(0,255,136,.12)" : turbineStatus === "warn"
    ? "rgba(255,204,0,.12)" : "rgba(255,51,85,.12)";

  body.innerHTML = `
    <div class="turbine-id-display">${turbineRef !== "—" ? turbineRef : turbineId}</div>
    <div class="turbine-status-badge" style="background:${bgBadge};color:${c};border:1px solid ${c}33">
      <span style="width:7px;height:7px;border-radius:50%;background:${c};display:inline-block;flex-shrink:0"></span>
      ${statusLabel(turbineStatus).toUpperCase()}
    </div>
    <div class="turbine-kv-grid">
      <div class="turbine-kv">
        <div class="turbine-k">Opérateur</div>
        <div class="turbine-v">Eolien Maritime France</div>
      </div>
      <div class="turbine-kv">
        <div class="turbine-k">Modèle</div>
        <div class="turbine-v">GE Vernova Haliade 150</div>
      </div>
      <div class="turbine-kv">
        <div class="turbine-k">Puissance</div>
        <div class="turbine-v">6 MW</div>
      </div>
      <div class="turbine-kv">
        <div class="turbine-k">Parc</div>
        <div class="turbine-v">Saint-Nazaire · Banc de Guérande</div>
      </div>
      ${turbineLat !== "—" ? `
      <div class="turbine-kv">
        <div class="turbine-k">Coordonnées</div>
        <div class="turbine-v mono">${parseFloat(turbineLat).toFixed(5)}°N · ${Math.abs(parseFloat(turbineLon)).toFixed(5)}°O</div>
      </div>` : ""}
      ${turbineOsmId !== "—" ? `
      <div class="turbine-kv">
        <div class="turbine-k">OSM Node</div>
        <div class="turbine-v mono">${turbineOsmId}</div>
      </div>` : ""}
    </div>
  `;
}

// ═══════════════════════════════════════════════════════════════
// Init
// ═══════════════════════════════════════════════════════════════
async function init() {
  logSep("🚀 WindPark OS — Visionneuse Turbine");

  renderTurbineInfo();
  Object.values(rpRows).forEach(r => { r.style.display = "none"; });

  const container = document.getElementById("viewer-container") as HTMLElement;
  if (!container) throw new Error("viewer-container not found");

  world.scene    = new OBC.SimpleScene(components);
  world.renderer = new OBC.SimpleRenderer(components, container);
  world.camera   = new OBC.SimpleCamera(components);

  components.init();
  world.scene.setup();
  world.camera.controls.setLookAt(30, 60, 30, 0, 20, 0);
  world.camera.controls.addEventListener("control", () => {
    if (!_isLoadingIfc) fragments?.core.update(false);
  });

  // Grille
  const grid = new THREE.GridHelper(200, 40);
  grid.name = "grid";
  grid.visible = false;
  (grid.material as THREE.LineBasicMaterial).color = new THREE.Color("#1e2d4a");
  world.scene.three.add(grid);

  // Lumières adaptées à une turbine verticale
  const light1 = new THREE.DirectionalLight(0xffffff, 1.4);
  light1.position.set(20, 60, 20);
  world.scene.three.add(light1);
  const light2 = new THREE.DirectionalLight(0x8888ff, 0.4);
  light2.position.set(-20, 20, -20);
  world.scene.three.add(light2);
  const ambient = new THREE.AmbientLight(0xffffff, 0.5);
  world.scene.three.add(ambient);

  // Fond
  world.scene.three.background = new THREE.Color("#0a0e1a");

  // Collapsibles
  document.querySelectorAll(".section-header").forEach((header) => {
    header.addEventListener("click", () => {
      const id = header.getAttribute("data-target");
      if (!id) return;
      document.getElementById(id)?.classList.toggle("collapsed");
    });
  });

  // Grille toggle
  const gridToggle = document.getElementById("grid-visible") as HTMLInputElement;
  if (gridToggle) gridToggle.checked = false;
  gridToggle?.addEventListener("change", () => { grid.visible = gridToggle.checked; });

  const gridColor = document.getElementById("grid-color") as HTMLInputElement;
  gridColor?.addEventListener("input", () => {
    (grid.material as THREE.LineBasicMaterial).color = new THREE.Color(gridColor.value);
  });

  const bgInput = document.getElementById("bg-color") as HTMLInputElement;
  bgInput?.addEventListener("input", () => {
    world.scene.three.background = new THREE.Color(bgInput.value);
  });

  // Export JSON
  btnExportJson?.addEventListener("click", exportPropsAsJson);

  // FragmentsManager (même config qu'AssetsBoard)
  fragments = components.get(OBC.FragmentsManager);
  fragments.init(import.meta.env.BASE_URL + "worker.mjs");
  logOk("FragmentsManager initialisé");

  // IfcLoader (même config qu'AssetsBoard)
  ifcLoader = components.get(OBC.IfcLoader);
  await ifcLoader.setup({
    autoSetWasm: false,
    wasm: { path: import.meta.env.BASE_URL + "web-ifc/", absolute: true },
    customLocateFileHandler: (url: string | undefined) => {
      const base = import.meta.env.BASE_URL;
      if (!url || url.endsWith(".wasm")) return base + "web-ifc/web-ifc.wasm";
      return base + "web-ifc/" + url.split("/").pop();
    },
  });

  try {
    (ifcLoader as any).settings.excludedCategories = new Set();
  } catch (e) { logWarn(`excludedCategories: ${e}`); }
  logOk("IfcLoader setup OK");

  initHighlighter();

  // onItemSet — même pattern qu'AssetsBoard
  fragments.list.onItemSet.add(async ({ value: model }: any) => {
    const isDelta = (model as any)._parentModelId != null;
    model.useCamera(world.camera.three);
    world.scene.three.add(model.object);
    model.object.position.set(0, 0, 0);
    model.object.updateMatrixWorld(true);
    if (isDelta) { await fragments.core.update(true); return; }

    currentModel = model;

    try {
      showSpinner("Finalisation…");
      await fragments.core.update(true);
      await new Promise<void>((r) => setTimeout(r, 0));
      logOk(`Modèle turbine prêt: ${model.modelId}`);

      // Ajustement caméra sur la turbine (verticale — zoom sur le barycentre)
      try {
        const allIds = await model.getItemsIdsWithGeometry();
        if (allIds && allIds.length > 0) {
          const box = await model.getMergedBox(allIds);
          if (box && !box.isEmpty()) {
            const center = box.getCenter(new THREE.Vector3());
            const size   = box.getSize(new THREE.Vector3());
            // Pour une turbine verticale, on recule sur l'axe Z + élève légèrement
            const dist = Math.max(size.x, size.y, size.z) * 0.7;
            await world.camera.controls.setLookAt(
              center.x + dist, center.y + dist * 0.4, center.z + dist,
              center.x, center.y, center.z, true
            );
            logOk(`Caméra ajustée — turbine: ${size.y.toFixed(1)}m hauteur`);
          }
        }
      } catch (e) { logWarn(`Ajustement caméra: ${e}`); }

      Object.values(rpRows).forEach(r => { r.style.display = "none"; });
      rpEmptyHint.style.display = "";

      await fragments.core.update(true);

    } catch (e) {
      logErr(`onItemSet: ${e}`);
    } finally {
      _isLoadingIfc = false;
      hideSpinner();
    }
  });

  // File picker
  const fileInput = document.getElementById("ifc-file") as HTMLInputElement;
  fileInput.addEventListener("change", async (e) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    fileInput.value = "";
    await loadIfcFile(file);
  });

  // Panel resize (identique AssetsBoard)
  const panel  = document.getElementById("right-panel") as HTMLElement;
  const handle = document.getElementById("panel-resize-handle") as HTMLElement;
  let dragging = false, startX = 0, startW = 0;

  handle.addEventListener("mousedown", (e) => {
    dragging = true; startX = e.clientX; startW = panel.offsetWidth;
    handle.classList.add("dragging");
    document.body.style.cursor = "ew-resize";
    document.body.style.userSelect = "none";
  });
  document.addEventListener("mousemove", (e) => {
    if (!dragging) return;
    const delta = startX - e.clientX;
    const newW  = Math.min(Math.max(startW + delta, 280), window.innerWidth * 0.7);
    panel.style.width = `${newW}px`;
  });
  document.addEventListener("mouseup", () => {
    if (!dragging) return;
    dragging = false;
    handle.classList.remove("dragging");
    document.body.style.cursor = "";
    document.body.style.userSelect = "";
  });

  logOk("WindPark OS Turbine Viewer initialisé");
  hideSpinner();
  animate();
}

init().catch((err) => console.error(err));
