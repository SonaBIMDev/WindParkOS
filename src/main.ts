/**
 * AssetsBoard — Visionneuse d'avancement chantier
 *
 * ✅ Chargement fichier IFC local avec spinner
 * ✅ Chargement JSON de scan (format AssetsScan / Simulateur)
 * ✅ Matching pièces IFC ↔ pièces JSON par nom (P0-01, P1-02, etc.)
 * ✅ Coloration selon statut : Vide / Partiel / Complet / Erreur
 * ✅ Toggle "Pièces uniquement" : IfcSpace seules ou tout le reste
 * ✅ Panneau de sélection : GUID, Catégorie, Nom de pièce, Statut
 * ✅ All Properties + export JSON (hérité WebIfcGeneric 2.0)
 */

import "./style.css";
import * as THREE from "three";

import * as OBC from "@thatopen/components";
import * as OBF from "@thatopen/components-front";

// ═══════════════════════════════════════════════════════════════
// Configuration — couleurs statuts (alignées avec le simulateur)
// ═══════════════════════════════════════════════════════════════
const STATUS_COLORS = {
  complet: "#16a34a",  // VERT   — tous les attendus présents
  partiel: "#2563eb",  // BLEU   — assets manquants
  intrus:  "#ea7c0f",  // ORANGE — des intrus en plus des attendus
  erreur:  "#dc2626",  // ROUGE  — manquants ET intrus
  vide:    "#6a7494",  // GRIS   — aucun asset détecté
  inconnu: "#6a7494",  // GRIS   — pièce non référencée
} as const;

type RoomStatus = keyof typeof STATUS_COLORS;

const STATUS_LABELS: Record<RoomStatus, string> = {
  complet: "Complet",
  partiel: "Partiel",
  intrus:  "Intrus",
  erreur:  "Erreur",
  vide:    "Vide",
  inconnu: "Inconnu",
};

// ═══════════════════════════════════════════════════════════════
// Globals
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

// ─── IfcSpace tracking ────────────────────────────────────────
let spaceExpressIds: Set<number> = new Set();
let nonSpaceExpressIds: Set<number> = new Set();
// Map expressId → { name, status, expected, detected, intruders }
type RoomInfo = {
  expressId: number;
  name: string;
  status: RoomStatus;
  expected: number;     // nombre d'assets attendus (d'après JSON)
  detected: number;     // nombre d'assets détectés (d'après JSON)
  intruders: number;    // nombre d'intrus
};
let roomByExpressId = new Map<number, RoomInfo>();
let roomByName = new Map<string, RoomInfo>();

// ─── Scan JSON data ──────────────────────────────────────────
type ScanData = {
  exported_at?: string;
  simulated?: boolean;
  project?: string;
  rooms: Record<string, {
    name: string;
    level?: string;
    scans: Array<{
      timestamp: string;
      beacons: Array<{ ifcGuid?: string; mac?: string; color?: string; [k: string]: any }>;
    }>;
  }>;
};

// Référentiel attendu — construit à partir du JSON lui-même
// { roomName: Set<guid attendus> }
// Pour l'instant on considère : les beacons "attendus" = ceux qui apparaissent
// dans la scène globale du JSON (tous les assets présents quelque part).
// Le vrai référentiel viendra de nomenclature.csv — mais pour une version simple,
// on utilisera un fichier nomenclature.json séparé OU on détecte automatiquement.
// Version 1 : on embarque la nomenclature ASSET-LINK en dur.
const NOMENCLATURE: Record<string, string[]> = {
  "P0-01": [
    "3pdt2Hl0XAZ8gOk4ZOP$UT",
    "3pdt2Hl0XAZ8gOk4ZOP$FA",
    "3pdt2Hl0XAZ8gOk4ZOP$SW",
  ],
  "P0-02": [
    "3pdt2Hl0XAZ8gOk4ZOP$H2",
    "3pdt2Hl0XAZ8gOk4ZOP$8$",
    "3pdt2Hl0XAZ8gOk4ZOP$Nx",
    "3pdt2Hl0XAZ8gOk4ZOP$GE",
  ],
  "P0-03": [
    "3pdt2Hl0XAZ8gOk4ZOP$Qr",
    "3pdt2Hl0XAZ8gOk4ZOP_bX",
    "3pdt2Hl0XAZ8gOk4ZOP_ah",
    "3pdt2Hl0XAZ8gOk4ZOP$Ob",
    "3s8OQpDpL0JQ7sUflxUDTj",
  ],
  "P1-01": [
    "2h1Zo6XuT1XBeD$QL$8iqj",
    "2h1Zo6XuT1XBeD$QL$8ie4",
    "1RbnsET3n4LwmafgiUyR_d",
    "2h1Zo6XuT1XBeD$QL$8iqm",
    "2h1Zo6XuT1XBeD$QL$8iqk",
    "2h1Zo6XuT1XBeD$QL$8itx",
  ],
  "P1-02": [
    "2h1Zo6XuT1XBeD$QL$8iqh",
    "2h1Zo6XuT1XBeD$QL$8iqq",
    "2h1Zo6XuT1XBeD$QL$8iqg",
    "2h1Zo6XuT1XBeD$QL$8iqi",
    "2h1Zo6XuT1XBeD$QL$8iql",
  ],
  "P1-03": [
    "2h1Zo6XuT1XBeD$QL$8iqo",
    "2h1Zo6XuT1XBeD$QL$8iqs",
    "2h1Zo6XuT1XBeD$QL$8iqp",
    "2h1Zo6XuT1XBeD$QL$8iqt",
    "2h1Zo6XuT1XBeD$QL$8iqn",
    "2h1Zo6XuT1XBeD$QL$8iqr",
  ],
};

let currentScanData: ScanData | null = null;

// ─── UI refs ──────────────────────────────────────────────────
const rpGuid      = document.getElementById("rp-guid")      as HTMLElement;
const rpCategory  = document.getElementById("rp-category")  as HTMLElement;
const rpRoomName  = document.getElementById("rp-roomname")  as HTMLElement;
const rpRoomStatus= document.getElementById("rp-roomstatus")as HTMLElement;

const rpRows: Record<string, HTMLElement> = {
  guid:       document.getElementById("rp-row-guid")       as HTMLElement,
  category:   document.getElementById("rp-row-category")   as HTMLElement,
  roomname:   document.getElementById("rp-row-roomname")   as HTMLElement,
  roomstatus: document.getElementById("rp-row-roomstatus") as HTMLElement,
};
const rpEmptyHint = document.getElementById("rp-empty-hint") as HTMLElement;

const allpropsContainer = document.getElementById("allprops-container") as HTMLElement;
const allpropsEmpty     = document.getElementById("allprops-empty")     as HTMLElement;
const propsCount        = document.getElementById("props-count")        as HTMLElement;
const btnExportJson     = document.getElementById("btn-export-json")    as HTMLButtonElement;

const progressEmpty   = document.getElementById("progress-empty")   as HTMLElement;
const progressStats   = document.getElementById("progress-stats")   as HTMLElement;
const progressRooms   = document.getElementById("progress-rooms")   as HTMLElement;
const progressCount   = document.getElementById("progress-count")   as HTMLElement;

let currentAllProps: { Pset: string; Propriété: string; Valeur: string }[] = [];
let currentRawData: any = null;
let currentExpressId: number | null = null;

// ═══════════════════════════════════════════════════════════════
// Logger utils
// ═══════════════════════════════════════════════════════════════
function logSep(title: string) {
  console.log("\n" + "═".repeat(60));
  console.log(`  ${title}`);
  console.log("═".repeat(60));
}
function logInfo(msg: string) { console.log(`  ℹ️  ${msg}`); }
function logOk(msg: string)   { console.log(`  ✅ ${msg}`); }
function logWarn(msg: string) { console.warn(`  ⚠️  ${msg}`); }
function logErr(msg: string)  { console.error(`  ❌ ${msg}`); }

// ═══════════════════════════════════════════════════════════════
// Pset helpers (inchangé depuis WebIfcGeneric 2.0)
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

// ═══════════════════════════════════════════════════════════════
// Item data helper
// ═══════════════════════════════════════════════════════════════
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
// Flatten all properties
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
            prop?.NominalValue?.value ?? prop?.NominalValue?.Value ?? prop?.NominalValue ?? "—";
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
// Panel sélection + All Properties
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
  console.log(data);

  const guid =
    data._guid?.value ??
    (typeof data._guid === "string" ? data._guid : null) ??
    data.GlobalId?.value ??
    (typeof data.GlobalId === "string" ? data.GlobalId : null) ??
    getValueRecursiveSafe(data, ["_guid", "GlobalId", "GUID"]) ??
    null;

  const category =
    getPsetNominalValue(data, "Catégorie") ??
    getPsetNominalValue(data, "Category") ??
    null;

  rpGuid.textContent     = guid ?? "—";
  show("guid", guid);

  rpCategory.textContent = category ?? "—";
  show("category", category);

  // ── Spécifique AssetsBoard : si la sélection est une pièce, affiche nom + statut ──
  const roomInfo = roomByExpressId.get(expressId);
  if (roomInfo) {
    rpRoomName.textContent = roomInfo.name;
    show("roomname", roomInfo.name);

    rpRoomStatus.innerHTML = renderStatusPill(roomInfo);
    rpRows.roomstatus.style.display = "";
  } else {
    rpRows.roomname.style.display = "none";
    rpRows.roomstatus.style.display = "none";
  }

  logInfo(`Sélection: GUID=${guid} | Cat=${category}${roomInfo ? ` | Pièce=${roomInfo.name} (${roomInfo.status})` : ""}`);

  const flat = flattenAllProps(data);
  currentAllProps = flat;
  renderAllProps(flat);
}

function renderStatusPill(room: RoomInfo): string {
  const label = STATUS_LABELS[room.status];
  const extra = room.expected > 0
    ? ` — ${room.detected}/${room.expected}${room.intruders > 0 ? ` (+${room.intruders} intrus)` : ""}`
    : "";
  return `<span class="status-pill status-${room.status}">${label}</span><span style="margin-left:6px;color:var(--text-dim);font-size:11px">${extra}</span>`;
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
// Export JSON
// ═══════════════════════════════════════════════════════════════
function exportPropsAsJson() {
  if (!currentRawData && currentAllProps.length === 0) return;
  const payload: any = {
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
  a.download = `ifc-properties-${currentExpressId ?? "unknown"}.json`;
  a.click();
  URL.revokeObjectURL(url);
  logOk(`Export JSON : ${currentAllProps.length} propriétés`);
}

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

// ═══════════════════════════════════════════════════════════════
// IfcSpace — identification + matching avec JSON + coloration
// ═══════════════════════════════════════════════════════════════
async function identifyAndColorSpaces(model: any): Promise<void> {
  spaceExpressIds.clear();
  nonSpaceExpressIds.clear();
  roomByExpressId.clear();
  roomByName.clear();

  try {
    const allIds: number[] = await model.getItemsIdsWithGeometry();
    logInfo(`Scan de ${allIds.length} éléments pour identifier les pièces…`);

    for (const id of allIds) {
      try {
        const [data] = await model.getItemsData([id], {
          attributesDefault: true,
          relations: {},
        });
        if (!data) { nonSpaceExpressIds.add(id); continue; }

        const cat = String(data._category?.value ?? data._category ?? "").toLowerCase();
        const ifcType = data.type;

        const isSpace =
          ifcType === 3856911033 ||
          ifcType === 2706460486 ||
          cat.includes("pièce") ||
          cat.includes("piece") ||
          cat.includes("space") ||
          cat.includes("room") ||
          cat.includes("local") ||
          cat.includes("ifcspace");

        if (isSpace) {
          spaceExpressIds.add(id);

          // Récupérer le nom de la pièce
          // Priorité à LongName (Revit : "P0-01") car Name contient souvent juste le numéro ("1")
          const longName = data.LongName?.value ?? data.LongName ?? null;
          const name = data.Name?.value ?? data.Name ?? null;
          const chosenName = (longName && String(longName).trim()) || (name && String(name).trim()) || `#${id}`;

          logInfo(`  IfcSpace id=${id} Name="${name}" LongName="${longName}" → "${chosenName}"`);

          const info: RoomInfo = {
            expressId: id,
            name: String(chosenName).trim(),
            status: "inconnu",
            expected: 0,
            detected: 0,
            intruders: 0,
          };
          roomByExpressId.set(id, info);
          roomByName.set(info.name, info);
        } else {
          nonSpaceExpressIds.add(id);
        }
      } catch { nonSpaceExpressIds.add(id); }
    }
  } catch (e) {
    logWarn(`identifySpaces: ${e}`);
  }

  logInfo(`Pièces trouvées: ${spaceExpressIds.size}, autres: ${nonSpaceExpressIds.size}`);
  logInfo(`Noms de pièces : ${Array.from(roomByName.keys()).join(", ")}`);

  const spacesCount = document.getElementById("spaces-count") as HTMLElement;
  if (spacesCount) {
    spacesCount.textContent = String(spaceExpressIds.size);
    spacesCount.style.display = spaceExpressIds.size > 0 ? "" : "none";
  }

  if (spaceExpressIds.size === 0) return;

  // Appliquer les statuts si un scan est déjà chargé
  if (currentScanData) {
    computeStatuses();
  } else {
    // Tous "inconnu" par défaut → couleur grise
    applyStatusColors();
  }

  logOk(`${spaceExpressIds.size} pièces identifiées`);
}

/**
 * Calcule le statut de chaque pièce en croisant :
 * - La nomenclature (assets attendus par pièce)
 * - Le JSON de scan (assets détectés par pièce)
 */
function computeStatuses() {
  if (!currentScanData) return;

  // Construire un index : nom de pièce → Set de GUIDs détectés
  const detectedByRoom = new Map<string, Set<string>>();
  for (const [, roomData] of Object.entries(currentScanData.rooms)) {
    const roomName = roomData.name?.trim() ?? "";
    if (!roomName) continue;
    const guids = new Set<string>();
    for (const scan of roomData.scans ?? []) {
      for (const b of scan.beacons ?? []) {
        const id = b.ifcGuid ?? b.mac;
        if (id) guids.add(id);
      }
    }
    detectedByRoom.set(roomName, guids);
  }

  // Pour chaque pièce IFC identifiée, calculer le statut
  for (const [expressId, info] of roomByExpressId) {
    const expected = new Set(NOMENCLATURE[info.name] ?? []);
    const detected = detectedByRoom.get(info.name) ?? new Set();

    info.expected = expected.size;
    info.detected = [...detected].filter(g => expected.has(g)).length;
    info.intruders = [...detected].filter(g => !expected.has(g)).length;

    // Calcul du statut
    if (expected.size === 0 && detected.size === 0) {
      info.status = "inconnu"; // pas de référentiel et rien détecté
    } else if (detected.size === 0) {
      info.status = "vide"; // référentiel existe mais rien détecté
    } else if (info.detected === expected.size && info.intruders === 0) {
      info.status = "complet"; // tous les attendus présents, pas d'intrus
    } else if (info.detected === expected.size && info.intruders > 0) {
      info.status = "intrus"; // tous attendus + des intrus en plus
    } else if (info.detected < expected.size && info.intruders === 0) {
      info.status = "partiel"; // des attendus manquent, pas d'intrus
    } else {
      info.status = "erreur"; // manquants ET intrus
    }
  }

  applyStatusColors();
  renderProgressPanel();
}

/**
 * Applique les couleurs de statut via le Highlighter.
 */
function applyStatusColors(): void {
  if (!highlighter || !currentModel) return;
  const modelId = currentModel.modelId;

  // Grouper les expressIds par statut
  const byStatus = new Map<RoomStatus, number[]>();
  for (const [expressId, info] of roomByExpressId) {
    if (!byStatus.has(info.status)) byStatus.set(info.status, []);
    byStatus.get(info.status)!.push(expressId);
  }

  for (const [status, ids] of byStatus) {
    const styleName = `status-${status}`;
    const color = STATUS_COLORS[status];
    if (!highlighter.styles.has(styleName)) {
      highlighter.styles.set(styleName, {
        color: new THREE.Color(color),
        opacity: 0.55,
        transparent: true,
        renderedFaces: 0,
      });
    } else {
      // Update color if already exists
      const style = highlighter.styles.get(styleName);
      if (style) style.color = new THREE.Color(color);
    }
    try {
      highlighter.highlightByID(styleName, { [modelId]: new Set(ids) }, false, false);
    } catch (e) {
      logWarn(`highlight ${status}: ${e}`);
    }
  }
  logOk("Couleurs statut appliquées");
}

// ═══════════════════════════════════════════════════════════════
// Scan JSON loading
// ═══════════════════════════════════════════════════════════════
async function loadScanFile(file: File) {
  logSep(`📄 Chargement scan: ${file.name}`);
  try {
    const text = await file.text();
    const data: ScanData = JSON.parse(text);

    if (!data.rooms) {
      throw new Error("Le JSON ne contient pas de champ 'rooms'");
    }

    currentScanData = data;

    const roomCount = Object.keys(data.rooms).length;
    logOk(`Scan chargé : ${roomCount} pièce(s), project=${data.project ?? "?"}, simulated=${data.simulated ?? false}`);

    // Afficher le badge
    const scanBadge = document.getElementById("scan-name-badge")!;
    const scanInfo  = document.getElementById("scan-info")!;
    scanBadge.textContent = file.name.replace(".json", "");
    scanInfo.classList.remove("hidden");

    // Si un modèle est chargé, recalculer les statuts
    if (currentModel && spaceExpressIds.size > 0) {
      computeStatuses();
    } else if (!currentModel) {
      // Afficher juste les stats depuis le JSON
      renderProgressPanelFromJSONOnly();
    }
  } catch (e: any) {
    logErr(`Chargement scan: ${e?.message ?? e}`);
    alert("Erreur lors du chargement du JSON : " + (e?.message ?? e));
  }
}

function renderProgressPanelFromJSONOnly() {
  if (!currentScanData) return;
  const roomCount = Object.keys(currentScanData.rooms).length;
  progressEmpty.style.display = "none";
  progressStats.style.display = "";
  progressRooms.style.display = "none";

  progressStats.innerHTML = `
    <div class="progress-stat" style="grid-column: 1 / -1">
      <span class="progress-stat-label">
        <span class="progress-stat-dot" style="background:${STATUS_COLORS.inconnu}"></span>
        Chargez un IFC pour croiser
      </span>
      <span class="progress-stat-value">${roomCount}</span>
    </div>
  `;
  progressCount.style.display = "";
  progressCount.textContent = String(roomCount);
}

function renderProgressPanel() {
  if (roomByExpressId.size === 0) {
    progressEmpty.style.display = "";
    progressStats.style.display = "none";
    progressRooms.style.display = "none";
    progressCount.style.display = "none";
    return;
  }

  const counts: Record<RoomStatus, number> = {
    complet: 0, partiel: 0, intrus: 0, erreur: 0, vide: 0, inconnu: 0
  };
  for (const [, info] of roomByExpressId) {
    counts[info.status]++;
  }

  progressEmpty.style.display = "none";
  progressStats.style.display = "";
  progressRooms.style.display = "";

  // Stats — 5 colonnes : complet, partiel, intrus, erreur, vide
  progressStats.innerHTML = `
    <div class="progress-stat">
      <span class="progress-stat-label"><span class="progress-stat-dot" style="background:${STATUS_COLORS.complet}"></span>Complet</span>
      <span class="progress-stat-value">${counts.complet}</span>
    </div>
    <div class="progress-stat">
      <span class="progress-stat-label"><span class="progress-stat-dot" style="background:${STATUS_COLORS.partiel}"></span>Partiel</span>
      <span class="progress-stat-value">${counts.partiel}</span>
    </div>
    <div class="progress-stat">
      <span class="progress-stat-label"><span class="progress-stat-dot" style="background:${STATUS_COLORS.intrus}"></span>Intrus</span>
      <span class="progress-stat-value">${counts.intrus}</span>
    </div>
    <div class="progress-stat">
      <span class="progress-stat-label"><span class="progress-stat-dot" style="background:${STATUS_COLORS.erreur}"></span>Erreur</span>
      <span class="progress-stat-value">${counts.erreur}</span>
    </div>
    <div class="progress-stat" style="grid-column: 1 / -1">
      <span class="progress-stat-label"><span class="progress-stat-dot" style="background:${STATUS_COLORS.vide}"></span>Vides / Inconnues</span>
      <span class="progress-stat-value">${counts.vide + counts.inconnu}</span>
    </div>
  `;

  // Rooms list (triée par nom)
  const sorted = Array.from(roomByExpressId.values()).sort((a, b) =>
    a.name.localeCompare(b.name, "fr", { numeric: true })
  );

  progressRooms.innerHTML = "";
  for (const info of sorted) {
    const row = document.createElement("div");
    row.className = "progress-room";
    row.innerHTML = `
      <span class="progress-room-dot" style="background:${STATUS_COLORS[info.status]}"></span>
      <div class="progress-room-info">
        <div class="progress-room-name">${info.name}</div>
        <div class="progress-room-meta">${STATUS_LABELS[info.status]}</div>
      </div>
      <span class="progress-room-counter">${info.detected}/${info.expected}${info.intruders > 0 ? ` +${info.intruders}⚠` : ""}</span>
    `;
    row.addEventListener("click", () => focusRoom(info));
    progressRooms.appendChild(row);
  }

  progressCount.style.display = "";
  progressCount.textContent = String(roomByExpressId.size);
}

async function focusRoom(info: RoomInfo) {
  if (!currentModel) return;
  try {
    const box = await currentModel.getMergedBox([info.expressId]);
    if (box && !box.isEmpty()) {
      const center = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      const maxDim = Math.max(size.x, size.y, size.z);
      const dist = Math.max(maxDim * 1.5, 5);
      await world.camera.controls.setLookAt(
        center.x + dist, center.y + dist * 0.7, center.z + dist,
        center.x, center.y, center.z, true
      );
    }
    await updateSelectionPanel(info.expressId);
  } catch (e) {
    logWarn(`focusRoom: ${e}`);
  }
}

// ═══════════════════════════════════════════════════════════════
// Highlighter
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
// IFC Loading
// ═══════════════════════════════════════════════════════════════
async function loadIfcFile(file: File) {
  const myToken = ++_ifcLoadToken;
  _isLoadingIfc = true;

  logSep(`📂 Chargement: ${file.name}`);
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
    const bytes = new Uint8Array(buffer);
    const modelId = `${file.name}__${Date.now()}`;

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
// Spinner
// ═══════════════════════════════════════════════════════════════
function showSpinner(label = "Chargement...") {
  const el = document.getElementById("loading-spinner")!;
  el.classList.remove("hidden");
  const lab = el.querySelector(".spinner-label") as HTMLElement;
  if (lab) lab.textContent = label;
}
function hideSpinner() {
  document.getElementById("loading-spinner")!.classList.add("hidden");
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
// Spaces visibility mode
// ═══════════════════════════════════════════════════════════════
async function applySpacesMode(onlySpaces: boolean) {
  const hider = components.get(OBC.Hider);
  if (!currentModel || spaceExpressIds.size === 0) return;

  const modelId = currentModel.modelId;
  const spacesMap: OBC.ModelIdMap = { [modelId]: new Set(spaceExpressIds) };
  const nonSpacesMap: OBC.ModelIdMap = { [modelId]: new Set(nonSpaceExpressIds) };

  if (onlySpaces) {
    await hider.set(true, spacesMap);
    await hider.set(false, nonSpacesMap);
    logInfo(`Mode pièces uniquement: ${spaceExpressIds.size} visibles, ${nonSpaceExpressIds.size} masqués`);
  } else {
    await hider.set(false, spacesMap);
    await hider.set(true, nonSpacesMap);
    logInfo(`Mode normal: ${nonSpaceExpressIds.size} visibles, ${spaceExpressIds.size} pièces masquées`);
  }
  await fragments.core.update(true);
}

// ═══════════════════════════════════════════════════════════════
// Init
// ═══════════════════════════════════════════════════════════════
async function init() {
  logSep("🚀 AssetsBoard — Démarrage");

  Object.values(rpRows).forEach(r => { r.style.display = "none"; });

  const container = document.getElementById("viewer-container") as HTMLElement;
  if (!container) throw new Error("viewer-container not found");

  world.scene    = new OBC.SimpleScene(components);
  world.renderer = new OBC.SimpleRenderer(components, container);
  world.camera   = new OBC.SimpleCamera(components);

  components.init();
  world.scene.setup();
  world.camera.controls.setLookAt(15, 15, 15, 0, 0, 0);
  world.camera.controls.addEventListener("control", () => {
    if (!_isLoadingIfc) fragments?.core.update(false);
  });

  const grid = new THREE.GridHelper(60, 60);
  grid.name = "grid";
  grid.visible = false;
  const gridMat = grid.material as THREE.LineBasicMaterial;
  gridMat.color = new THREE.Color("#334466");
  world.scene.three.add(grid);

  const light1 = new THREE.DirectionalLight(0xffffff, 1.2);
  light1.position.set(12, 20, 8);
  world.scene.three.add(light1);
  const ambient = new THREE.AmbientLight(0xffffff, 0.5);
  world.scene.three.add(ambient);

  const bgInput = document.getElementById("bg-color") as HTMLInputElement;
  if (bgInput) bgInput.value = "#0b0d14";
  world.scene.three.background = new THREE.Color("#0b0d14");

  // ─── Sections collapsibles ────────────────────────
  document.querySelectorAll(".section-header").forEach((header) => {
    header.addEventListener("click", () => {
      const id = header.getAttribute("data-target");
      if (!id) return;
      const section = document.getElementById(id);
      section?.classList.toggle("collapsed");
    });
  });

  const gridToggle = document.getElementById("grid-visible") as HTMLInputElement;
  if (gridToggle) gridToggle.checked = false;
  gridToggle?.addEventListener("change", () => { grid.visible = gridToggle.checked; });

  const gridColor = document.getElementById("grid-color") as HTMLInputElement;
  gridColor?.addEventListener("input", () => {
    gridMat.color = new THREE.Color(gridColor.value);
  });

  bgInput?.addEventListener("input", () => {
    world.scene.three.background = new THREE.Color(bgInput.value);
  });

  const spacesToggle = document.getElementById("spaces-visible") as HTMLInputElement;
  if (spacesToggle) spacesToggle.checked = false;
  spacesToggle?.addEventListener("change", async () => {
    if (spacesToggle) await applySpacesMode(spacesToggle.checked);
  });

  btnExportJson?.addEventListener("click", exportPropsAsJson);

  fragments = components.get(OBC.FragmentsManager);
  fragments.init(import.meta.env.BASE_URL + "worker.mjs");
  logOk("FragmentsManager initialisé (worker.mjs)");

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

  fragments.list.onItemSet.add(async ({ value: model }: any) => {
    const isDelta = (model as any)._parentModelId != null;
    model.useCamera(world.camera.three);
    world.scene.three.add(model.object);
    model.object.position.set(0, 0, 0);
    model.object.updateMatrixWorld(true);
    if (isDelta) { await fragments.core.update(true); return; }

    currentModel = model;

    try {
      showSpinner("Finalisation du modèle…");
      await fragments.core.update(true);
      await new Promise<void>((r) => setTimeout(r, 0));
      logOk(`Modèle prêt: ${model.modelId}`);

      try {
        const allIds = await model.getItemsIdsWithGeometry();
        if (allIds && allIds.length > 0) {
          const box = await model.getMergedBox(allIds);
          if (box && !box.isEmpty()) {
            const center = box.getCenter(new THREE.Vector3());
            const size   = box.getSize(new THREE.Vector3());
            const maxDim = Math.max(size.x, size.y, size.z);
            const dist   = maxDim * 0.5;
            await world.camera.controls.setLookAt(
              center.x + dist, center.y + dist * 0.6, center.z + dist,
              center.x, center.y, center.z, true
            );
            logOk(`Caméra ajustée — modèle: ${maxDim.toFixed(1)}m`);
          }
        }
      } catch (e) { logWarn(`Ajustement caméra: ${e}`); }

      Object.values(rpRows).forEach(r => { r.style.display = "none"; });
      rpEmptyHint.style.display = "";

      await identifyAndColorSpaces(model);
      await fragments.core.update(true);

      if (spacesToggle) spacesToggle.checked = false;
      await applySpacesMode(false);
      await fragments.core.update(true);

      requestAnimationFrame(() => { applySpacesMode(false); });
    } catch (e) {
      logErr(`onItemSet post-load: ${e}`);
    } finally {
      _isLoadingIfc = false;
      hideSpinner();
    }
  });

  // ─── File pickers ─────────────────────────────────
  const fileInput = document.getElementById("ifc-file") as HTMLInputElement;
  fileInput.addEventListener("change", async (e) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    fileInput.value = "";
    await loadIfcFile(file);
  });

  const scanInput = document.getElementById("scan-file") as HTMLInputElement;
  scanInput.addEventListener("change", async (e) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    scanInput.value = "";
    await loadScanFile(file);
  });

  // ─── Panel resize ─────────────────────────────────
  const panel  = document.getElementById("right-panel") as HTMLElement;
  const handle = document.getElementById("panel-resize-handle") as HTMLElement;
  let dragging = false, startX = 0, startW = 0;

  handle.addEventListener("mousedown", (e) => {
    dragging = true;
    startX = e.clientX;
    startW = panel.offsetWidth;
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

  // ─── Mobile drawer ────────────────────────────────
  const mobileToggle  = document.getElementById("mobile-panel-toggle") as HTMLButtonElement;
  const mobileOverlay = document.getElementById("mobile-overlay") as HTMLElement;

  function openMobilePanel() {
    panel.classList.add("open");
    mobileOverlay.classList.add("visible");
    mobileToggle.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
    </svg>`;
  }
  function closeMobilePanel() {
    panel.classList.remove("open");
    mobileOverlay.classList.remove("visible");
    mobileToggle.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/>
    </svg>`;
  }
  mobileToggle?.addEventListener("click", () => {
    panel.classList.contains("open") ? closeMobilePanel() : openMobilePanel();
  });
  mobileOverlay?.addEventListener("click", closeMobilePanel);

  let touchStartY = 0;
  panel.addEventListener("touchstart", (e) => { touchStartY = e.touches[0].clientY; }, { passive: true });
  panel.addEventListener("touchend", (e) => {
    const delta = e.changedTouches[0].clientY - touchStartY;
    if (delta > 60) closeMobilePanel();
  }, { passive: true });

  logOk("AssetsBoard initialisé");
  hideSpinner();
  animate();
}

init().catch((err) => console.error(err));