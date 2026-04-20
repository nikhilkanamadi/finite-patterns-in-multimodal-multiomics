let THREE_NS = null;
let OrbitControlsCtor = null;
let THREE = null;

const requestBox = document.getElementById("requestJson");
const responseBox = document.getElementById("responseJson");
const apiBaseBox = document.getElementById("apiBase");
const runBtn = document.getElementById("runBtn");
const clearBtn = document.getElementById("clearBtn");
const metrics = document.getElementById("metrics");
const featureAnnotations = document.getElementById("featureAnnotations");

const bioCanvas = document.getElementById("bioCanvas");
const bioScaleCanvas = document.getElementById("bioScaleCanvas");
const bioLabelLayer = document.getElementById("bioLabels");
const bioHotspotLayer = document.getElementById("bioHotspots");
const bioNote = document.getElementById("bioNote");
const lensNote = document.getElementById("lensNote");
const objNote = document.getElementById("objNote");
const objMetricTooltip = document.getElementById("objMetricTooltip");
const recordBtn = document.getElementById("recordBtn");
const stopRecordBtn = document.getElementById("stopRecordBtn");
const recordObjBtn = document.getElementById("recordObjBtn");
const stopRecordObjBtn = document.getElementById("stopRecordObjBtn");

const focusButtons = document.querySelectorAll(".bio-focus");
const modeButtons = document.querySelectorAll(".mode-btn");
const lensButtons = document.querySelectorAll(".lens-btn");
const constraintButtons = document.querySelectorAll(".constraint-btn");
const patternButtons = document.querySelectorAll(".pattern-btn");
const objButtons = document.querySelectorAll(".obj-btn");
const patternNote = document.getElementById("patternNote");

const fallbackRequest = {
  sample_id_col: "sample_id",
  batch_col: "batch",
  n_components: 10,
  run_id: null,
  persist: false,
  modalities: [
    { name: "meta", path: "data/meta.csv" },
    { name: "transcriptomics", path: "data/transcriptomics.csv" },
    { name: "epigenomics", path: "data/epigenomics.csv" },
    { name: "proteomics", path: "data/proteomics.csv" }
  ]
};

const demoResponse = {
  run_id: "demo-run-github-pages",
  persistence: { enabled: false, mode: "demo" },
  result: {
    summary: { modalities: 4, samples: 240, features_total: 2150 },
    clustering: { n_clusters: 4, silhouette: 0.421 },
    batch_effect: { risk_level: "moderate" },
    interpretability: {
      top_features_by_cluster_signal: [
        { feature: "GATA3_expr", modality: "transcriptomics", signal_score: 0.812 },
        { feature: "H3K27ac_peak_193", modality: "epigenomics", signal_score: 0.743 },
        { feature: "MAPK1_phospho", modality: "proteomics", signal_score: 0.691 },
        { feature: "MYC_copy_gain", modality: "genomics", signal_score: 0.662 },
        { feature: "Lactate_pool", modality: "metabolomics", signal_score: 0.601 }
      ]
    }
  }
};

function getApiBase() {
  const fromInput = apiBaseBox?.value?.trim() || "";
  if (fromInput) {
    localStorage.setItem("ami_api_base", fromInput);
    return fromInput.replace(/\/+$/, "");
  }
  const persisted = (localStorage.getItem("ami_api_base") || "").trim();
  if (persisted && apiBaseBox && !apiBaseBox.value) {
    apiBaseBox.value = persisted;
  }
  return persisted ? persisted.replace(/\/+$/, "") : "";
}

function apiUrl(path) {
  const base = getApiBase();
  return base ? `${base}${path}` : "";
}

const patternAtlas = {
  dimensionality_reduction: {
    title: "Mechanism I: Dimensionality Reduction",
    note: "Compacts high-dimensional omics into latent manifolds for clustering, trajectory, and denoised structure.",
    representation: "3D coordinates + vector embeddings + provenance in KV",
    risk: "Finite-data and sparsity distort manifold geometry."
  },
  multi_view_alignment: {
    title: "Mechanism II: Multi-View Alignment",
    note: "Aligns modalities into shared latent state while preserving modality-specific confidence.",
    representation: "Joint vectors + weighted sample-modality graph edges",
    risk: "Mosaic missingness and modality asymmetry reduce alignment stability."
  },
  graph_structured_learning: {
    title: "Mechanism III: Graph-Structured Learning",
    note: "Injects biological priors (interactions/pathways) into representation learning and interpretability.",
    representation: "Typed graph with weighted edges + graph-aware embeddings",
    risk: "Associational edges are not causal by default."
  },
  foundation_models: {
    title: "Mechanism IV: Foundation Models",
    note: "Pretrained transformer states capture broad regularities across cells, genes, and contexts.",
    representation: "Context embeddings + token relation overlays",
    risk: "Zero-shot transfer can fail under distribution shift."
  },
  generative_synthesis: {
    title: "Mechanism V: Generative Cross-Modal Synthesis",
    note: "Generates missing or counterfactual modality states from learned conditional distributions.",
    representation: "Synthetic node lineage + conditional vector neighborhoods",
    risk: "Synthetic outputs are hypotheses, not causal proof."
  }
};

const lensAtlas = {
  geometry: {
    title: "3D Lens",
    detail: "Physical layout view. Node distance is semantic proximity; edge glow approximates integration strength."
  },
  kv: {
    title: "Key-Value Lens",
    detail: "Deterministic run state. Inspect config, confidence, constraint tags, and stage outputs as immutable keys."
  },
  vector: {
    title: "Vector Lens",
    detail: "Embedding neighborhood view. Similar states cluster; modality confidence influences neighborhood trust."
  },
  graph: {
    title: "Graph Lens",
    detail: "Typed relation view. Explicit omics-pattern links, lineage edges, and constraint-limited reasoning paths."
  }
};

const objectAtlas = {
  dna: "DNA (Genomics): sequence-level substrate encoding cellular potential.",
  epigenome: "Epigenome (Epigenomics): chromatin accessibility and regulatory gating.",
  rna: "RNA (Transcriptomics): active expression snapshot of regulatory execution.",
  protein: "Protein (Proteomics): functional molecular machinery and effectors.",
  metabolite: "Metabolite (Metabolomics): downstream biochemical phenotype signals.",
  cell: "Cell (Integrated state): multimodal internal organization and function.",
  tissue: "Tissue (Spatial context): multicellular architecture and microenvironment."
};

function setMetrics(summary = null, clustering = null, batch = null) {
  const items = [
    ["Modalities", summary?.modalities ?? "-"],
    ["Samples", summary?.samples ?? "-"],
    ["Features", summary?.features_total ?? "-"],
    ["Clusters", clustering?.n_clusters ?? "-"],
    ["Silhouette", clustering?.silhouette !== undefined ? Number(clustering.silhouette).toFixed(3) : "-"],
    ["Batch Risk", batch?.risk_level ?? "-"]
  ];

  metrics.innerHTML = items
    .map(
      ([name, value]) =>
        `<article class="metric"><span class="name">${name}</span><span class="value">${value}</span></article>`
    )
    .join("");
}

function featureInterpretation(modality, score) {
  const strength = score > 0.6 ? "high" : score > 0.2 ? "moderate" : "low";
  if (modality === "genomics" || modality === "dna" || modality === "meta") {
    return `Signal strength is ${strength}; this may reflect inherited state partitioning.`;
  }
  if (modality === "epigenomics") {
    return `Signal strength is ${strength}; likely linked to accessibility/regulatory differences.`;
  }
  if (modality === "transcriptomics") {
    return `Signal strength is ${strength}; likely associated with active expression programs.`;
  }
  if (modality === "proteomics") {
    return `Signal strength is ${strength}; may indicate functional effector divergence.`;
  }
  if (modality === "metabolomics") {
    return `Signal strength is ${strength}; may indicate downstream biochemical shifts.`;
  }
  return `Signal strength is ${strength}; review with pathway context and constraints.`;
}

function setFeatureAnnotations(features = []) {
  if (!featureAnnotations) return;
  if (!features.length) {
    featureAnnotations.textContent = "No feature annotations available for this run.";
    return;
  }

  featureAnnotations.innerHTML = features
    .slice(0, 7)
    .map((f, i) => {
      const modality = String(f.modality || "unknown");
      const score = Number(f.signal_score || 0);
      return `
        <article class=\"feature-item\">
          <div class=\"feature-row\">
            <strong>${i + 1}. ${String(f.feature || "feature")}</strong>
            <span class=\"mod-chip\">${modality}</span>
          </div>
          <div class=\"feature-note\">Score: ${score.toFixed(3)}. ${featureInterpretation(modality, score)}</div>
        </article>
      `;
    })
    .join("");
}

function annotateResponse(raw) {
  if (!raw || typeof raw !== "object") return raw;
  return {
    run_id: raw.run_id ?? null,
    persistence: raw.persistence ?? null,
    result: raw.result ?? raw
  };
}

function setActive(group, predicate) {
  group.forEach((btn) => {
    btn.classList.toggle("active", predicate(btn));
  });
}

function updatePatternNote(key) {
  const p = patternAtlas[key];
  if (!p || !patternNote) return;
  patternNote.innerHTML = `
    <strong>${p.title}</strong><br>
    <strong>Pattern:</strong> ${p.note}<br>
    <strong>Representation:</strong> ${p.representation}<br>
    <strong>Constraint:</strong> ${p.risk}
  `;
}

function updateLensNote(key) {
  const l = lensAtlas[key];
  if (!l || !lensNote) return;
  lensNote.innerHTML = `<strong>${l.title}</strong><br>${l.detail}`;
}

async function loadSample() {
  const sampleUrl = apiUrl("/example-request");
  if (!sampleUrl) {
    requestBox.value = JSON.stringify(fallbackRequest, null, 2);
    return;
  }
  try {
    const res = await fetch(sampleUrl);
    if (!res.ok) throw new Error("Could not load sample");
    const json = await res.json();
    requestBox.value = JSON.stringify(json, null, 2);
  } catch {
    requestBox.value = JSON.stringify(fallbackRequest, null, 2);
  }
}

async function runAnalysis() {
  let payload;
  try {
    payload = JSON.parse(requestBox.value);
  } catch {
    responseBox.textContent = "Invalid JSON. Fix the request body and try again.";
    return;
  }

  runBtn.disabled = true;
  runBtn.textContent = "Running...";
  responseBox.textContent = "Running analysis...";

  try {
    const analyzeUrl = apiUrl("/analyze");
    let res = null;
    let raw = null;
    if (analyzeUrl) {
      res = await fetch(analyzeUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      raw = await res.json();
    } else {
      raw = demoResponse;
    }
    responseBox.textContent = JSON.stringify(annotateResponse(raw), null, 2);

    if (res && !res.ok) {
      setMetrics();
      setFeatureAnnotations([]);
      return;
    }

    const result = raw.result || {};
    setMetrics(result.summary, result.clustering, result.batch_effect);
    const topFeatures = result?.interpretability?.top_features_by_cluster_signal || [];
    setFeatureAnnotations(topFeatures);
  } catch (error) {
    setMetrics();
    setFeatureAnnotations([]);
    responseBox.textContent = `Request failed: ${error}`;
  } finally {
    runBtn.disabled = false;
    runBtn.textContent = "Run Analysis";
  }
}

async function loadThreeRuntime() {
  if (THREE_NS && OrbitControlsCtor) {
    return { THREE: THREE_NS, OrbitControls: OrbitControlsCtor };
  }

  const sources = [
    {
      three: "https://esm.sh/three@0.164.1",
      controls: "https://esm.sh/three@0.164.1/examples/jsm/controls/OrbitControls.js"
    },
    {
      three: "https://unpkg.com/three@0.164.1/build/three.module.js?module",
      controls: "https://unpkg.com/three@0.164.1/examples/jsm/controls/OrbitControls.js?module"
    },
    {
      three: "https://cdn.jsdelivr.net/npm/three@0.164.1/build/three.module.js",
      controls: "https://cdn.jsdelivr.net/npm/three@0.164.1/examples/jsm/controls/OrbitControls.js"
    }
  ];

  let lastErr = null;
  for (const src of sources) {
    try {
      const threeMod = await import(src.three);
      const controlsMod = await import(src.controls);
      THREE_NS = threeMod;
      OrbitControlsCtor = controlsMod.OrbitControls;
      return { THREE: THREE_NS, OrbitControls: OrbitControlsCtor };
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error("Unable to load Three.js runtime");
}

async function initNexusScene() {
  if (!bioCanvas || !bioLabelLayer || !bioHotspotLayer) return;

  let OrbitControls;
  try {
    const runtime = await loadThreeRuntime();
    THREE = runtime.THREE;
    OrbitControls = runtime.OrbitControls;
  } catch (err) {
    if (bioNote) {
      bioNote.innerHTML = `<h3>3D Runtime Error</h3><p>Could not load 3D modules. ${String(err)}</p>`;
    }
    return;
  }

  const renderer = new THREE.WebGLRenderer({ canvas: bioCanvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x040c14, 24, 70);

  const camera = new THREE.PerspectiveCamera(46, 1, 0.1, 200);
  camera.position.set(0, 4.8, 28);

  const controls = new OrbitControls(camera, bioCanvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = 10;
  controls.maxDistance = 70;
  controls.target.set(0, 1, 0);

  scene.add(new THREE.AmbientLight(0xa8d5e8, 0.62));
  const key = new THREE.DirectionalLight(0x96f5ff, 1.1);
  key.position.set(9, 15, 8);
  scene.add(key);
  const rim = new THREE.PointLight(0xff995f, 1.15, 100);
  rim.position.set(-16, 8, -10);
  scene.add(rim);

  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(56, 92),
    new THREE.MeshStandardMaterial({ color: 0x07141f, roughness: 0.95, metalness: 0.03 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -6.4;
  scene.add(floor);

  const omicsDefs = [
    { id: "genomics", label: "Genomics", color: 0x73d4ff, pos: [-16, 0.7, -1], detail: "DNA sequence potential state-space" },
    { id: "epigenomics", label: "Epigenomics", color: 0x87f6d3, pos: [-10.5, 1.2, -3], detail: "Regulatory accessibility and chromatin state" },
    { id: "transcriptomics", label: "Transcriptomics", color: 0xa8c3ff, pos: [-5, 0.9, -3.6], detail: "RNA expression execution layer" },
    { id: "proteomics", label: "Proteomics", color: 0xffc58f, pos: [0.5, 1, -3], detail: "Functional effector molecules" },
    { id: "metabolomics", label: "Metabolomics", color: 0x9fffb4, pos: [6, 0.9, -3.2], detail: "Biochemical outcome layer" },
    { id: "cell", label: "Cell State", color: 0xff9d8b, pos: [11.5, 1.2, -1.4], detail: "Integrated multimodal phenotype" },
    { id: "tissue", label: "Tissue Context", color: 0x82e5ff, pos: [17, 0.8, -1.1], detail: "Spatial microenvironment organization" }
  ];

  const patternDefs = [
    { id: "dimensionality_reduction", label: "Dimensionality", color: 0xd8f3ff, pos: [-12.8, 4.2, 5] },
    { id: "multi_view_alignment", label: "Multi-View", color: 0xc8ffd8, pos: [-5.5, 5.1, 6] },
    { id: "graph_structured_learning", label: "Graph", color: 0xffddb3, pos: [1.8, 5, 6.2] },
    { id: "foundation_models", label: "Foundation", color: 0xbfd0ff, pos: [9.2, 4.5, 5.6] },
    { id: "generative_synthesis", label: "Generative", color: 0xffc8df, pos: [15.8, 3.7, 4.2] }
  ];

  const nexusLinks = [
    ["genomics", "foundation_models"],
    ["genomics", "dimensionality_reduction"],
    ["epigenomics", "multi_view_alignment"],
    ["epigenomics", "graph_structured_learning"],
    ["transcriptomics", "dimensionality_reduction"],
    ["transcriptomics", "foundation_models"],
    ["proteomics", "graph_structured_learning"],
    ["proteomics", "multi_view_alignment"],
    ["metabolomics", "generative_synthesis"],
    ["metabolomics", "multi_view_alignment"],
    ["cell", "multi_view_alignment"],
    ["cell", "foundation_models"],
    ["tissue", "graph_structured_learning"],
    ["tissue", "foundation_models"],
    ["cell", "generative_synthesis"]
  ];

  const omicsFlow = [
    ["genomics", "epigenomics"],
    ["epigenomics", "transcriptomics"],
    ["transcriptomics", "proteomics"],
    ["proteomics", "metabolomics"],
    ["metabolomics", "cell"],
    ["cell", "tissue"]
  ];

  const patternFlow = [
    ["dimensionality_reduction", "multi_view_alignment"],
    ["multi_view_alignment", "graph_structured_learning"],
    ["graph_structured_learning", "foundation_models"],
    ["foundation_models", "generative_synthesis"]
  ];

  const omicsGroup = new THREE.Group();
  const patternGroup = new THREE.Group();
  scene.add(omicsGroup, patternGroup);

  const nodeMap = new Map();
  const baseColors = new Map();

  function addNode(def, type) {
    const geo = type === "omics" ? new THREE.IcosahedronGeometry(0.78, 1) : new THREE.OctahedronGeometry(0.72, 1);
    const mat = new THREE.MeshStandardMaterial({
      color: def.color,
      roughness: 0.34,
      metalness: 0.24,
      emissive: new THREE.Color(def.color).multiplyScalar(0.12)
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(def.pos[0], def.pos[1], def.pos[2]);
    mesh.userData = {
      id: def.id,
      type,
      label: def.label,
      detail: def.detail || "",
      color: def.color,
      basePosition: new THREE.Vector3(def.pos[0], def.pos[1], def.pos[2])
    };
    nodeMap.set(def.id, mesh);
    baseColors.set(def.id, def.color);
    if (type === "omics") omicsGroup.add(mesh);
    else patternGroup.add(mesh);
  }

  omicsDefs.forEach((d) => addNode(d, "omics"));
  patternDefs.forEach((d) => addNode(d, "pattern"));

  function makeEdge(a, b, color, opacity = 0.65) {
    const m1 = nodeMap.get(a);
    const m2 = nodeMap.get(b);
    const pts = [m1.position.clone(), m2.position.clone()];
    const g = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity });
    const line = new THREE.Line(g, mat);
    line.userData = { from: a, to: b, baseColor: color };
    return line;
  }

  const nexusEdges = nexusLinks.map((l) => makeEdge(l[0], l[1], 0x70cde6, 0.56));
  const omicsEdges = omicsFlow.map((l) => makeEdge(l[0], l[1], 0x8fffc7, 0.9));
  const patternEdges = patternFlow.map((l) => makeEdge(l[0], l[1], 0xffcf9c, 0.88));
  [...nexusEdges, ...omicsEdges, ...patternEdges].forEach((l) => scene.add(l));

  const overlays = [];
  const hotspots = [];

  function addOverlay(def) {
    const tag = document.createElement("div");
    tag.className = "bio-tag";
    tag.textContent = def.label;
    bioLabelLayer.appendChild(tag);

    const hs = document.createElement("button");
    hs.type = "button";
    hs.className = "bio-hotspot";
    hs.title = def.label;
    hs.addEventListener("click", () => focusNode(def.id, true));
    bioHotspotLayer.appendChild(hs);

    overlays.push({ id: def.id, el: tag });
    hotspots.push({ id: def.id, el: hs });
  }

  omicsDefs.forEach(addOverlay);
  patternDefs.forEach(addOverlay);

  const state = {
    mode: "nexus",
    lens: "geometry",
    constraint: "none",
    focused: "genomics"
  };

  const targetPos = new THREE.Vector3(0, 4.8, 28);
  const targetLook = new THREE.Vector3(0, 1, 0);

  function nodeDetail(id) {
    const mesh = nodeMap.get(id);
    if (!mesh) return;
    const isPattern = mesh.userData.type === "pattern";
    const patternMeta = patternAtlas[id];
    const lensMeta = lensAtlas[state.lens];

    if (bioNote) {
      if (isPattern && patternMeta) {
        bioNote.innerHTML = `<h3>${patternMeta.title}</h3><p><strong>Mechanism:</strong> ${patternMeta.note}</p><p><strong>Representation:</strong> ${patternMeta.representation}</p><p><strong>Constraint:</strong> ${patternMeta.risk}</p>`;
      } else {
        bioNote.innerHTML = `<h3>${mesh.userData.label}</h3><p><strong>Omics Layer:</strong> ${mesh.userData.detail}</p><p><strong>Lens (${lensMeta.title}):</strong> ${lensMeta.detail}</p><p><strong>Constraint Overlay:</strong> ${constraintHuman(state.constraint)}</p>`;
      }
    }
  }

  function focusNode(id, showDetail = false) {
    const mesh = nodeMap.get(id);
    if (!mesh) return;
    state.focused = id;
    const offset = new THREE.Vector3(0, 2.6, 8.5);
    targetPos.copy(mesh.position).add(offset);
    targetLook.copy(mesh.position);

    if (showDetail) nodeDetail(id);

    setActive(focusButtons, (b) => b.dataset.target === id);
  }

  function focusReset() {
    state.focused = "all";
    targetPos.set(0, 4.8, 28);
    targetLook.set(0, 1, 0);
    setActive(focusButtons, (b) => b.dataset.target === "all");
  }

  function applyMode() {
    const showNexus = state.mode === "nexus";
    const showOmics = state.mode !== "pattern_mechanisms";
    const showPattern = state.mode !== "omics_flow";

    omicsGroup.visible = showOmics;
    patternGroup.visible = showPattern;

    nexusEdges.forEach((e) => (e.visible = showNexus));
    omicsEdges.forEach((e) => (e.visible = showOmics));
    patternEdges.forEach((e) => (e.visible = showPattern));
  }

  function applyLens() {
    const lensScale = {
      geometry: 1,
      kv: 0.95,
      vector: 1.12,
      graph: 1.04
    }[state.lens];

    nodeMap.forEach((mesh, id) => {
      const s = state.focused !== "all" && state.focused !== id ? lensScale * 0.82 : lensScale;
      mesh.scale.setScalar(s);

      if (state.lens === "kv") {
        mesh.material.wireframe = mesh.userData.type === "pattern";
      } else {
        mesh.material.wireframe = false;
      }

      if (state.lens === "graph") {
        mesh.material.emissive.setHex(0x2ad4f5);
      } else if (state.lens === "vector") {
        mesh.material.emissive.setHex(0x8ad0ff);
      } else {
        mesh.material.emissive.setHex(baseColors.get(id));
        mesh.material.emissive.multiplyScalar(0.12);
      }
    });

    updateLensNote(state.lens);
  }

  function constraintHuman(key) {
    return {
      none: "None",
      batch: "Batch Effect Entanglement",
      asymmetry: "Modality Asymmetry",
      causal: "Causal Ambiguity",
      finite: "Finite Data Regime"
    }[key] || "None";
  }

  function applyConstraint() {
    nodeMap.forEach((mesh, id) => {
      mesh.material.color.setHex(baseColors.get(id));
      mesh.material.opacity = 1;
      mesh.material.transparent = false;
    });

    const allEdges = [...nexusEdges, ...omicsEdges, ...patternEdges];
    allEdges.forEach((e) => {
      e.material.color.setHex(e.userData.baseColor);
      e.material.opacity = e.visible ? e.material.opacity : 0;
    });

    if (state.constraint === "batch") {
      ["epigenomics", "transcriptomics", "metabolomics"].forEach((id) => nodeMap.get(id)?.material.color.setHex(0xff9f66));
      nexusEdges.forEach((e) => {
        if (["epigenomics", "transcriptomics", "metabolomics"].includes(e.userData.from)) e.material.color.setHex(0xffa774);
      });
    } else if (state.constraint === "asymmetry") {
      ["metabolomics", "proteomics"].forEach((id) => nodeMap.get(id)?.material.color.setHex(0xffd46c));
      nodeMap.get("transcriptomics")?.material.color.setHex(0x85ddff);
    } else if (state.constraint === "causal") {
      patternDefs.forEach((p) => nodeMap.get(p.id)?.material.color.setHex(0xffb6d2));
      patternEdges.forEach((e) => (e.material.color.setHex(0xffb6d2)));
    } else if (state.constraint === "finite") {
      ["epigenomics", "transcriptomics", "metabolomics", "tissue"].forEach((id) => {
        const m = nodeMap.get(id);
        if (!m) return;
        m.material.transparent = true;
        m.material.opacity = 0.6;
      });
    }
  }

  function highlightPattern(id) {
    const connected = new Set();
    nexusLinks.forEach(([a, b]) => {
      if (b === id) connected.add(a);
    });

    nodeMap.forEach((m) => {
      m.material.emissiveIntensity = 0.06;
    });

    nodeMap.get(id)?.material && (nodeMap.get(id).material.emissiveIntensity = 0.45);
    connected.forEach((c) => {
      const m = nodeMap.get(c);
      if (m) m.material.emissiveIntensity = 0.22;
    });

    updatePatternNote(id);
    focusNode(id, true);
  }

  modeButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      state.mode = btn.dataset.mode || "nexus";
      applyMode();
      setActive(modeButtons, (b) => b === btn);
      if (state.mode === "omics_flow") focusNode("genomics", true);
      if (state.mode === "pattern_mechanisms") focusNode("dimensionality_reduction", true);
      if (state.mode === "nexus") focusReset();
    });
  });

  lensButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      state.lens = btn.dataset.lens || "geometry";
      applyLens();
      setActive(lensButtons, (b) => b === btn);
      nodeDetail(state.focused);
    });
  });

  constraintButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      state.constraint = btn.dataset.constraint || "none";
      applyConstraint();
      setActive(constraintButtons, (b) => b === btn);
      nodeDetail(state.focused);
    });
  });

  patternButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.pattern;
      if (!id) return;
      state.mode = "pattern_mechanisms";
      applyMode();
      setActive(modeButtons, (b) => b.dataset.mode === "pattern_mechanisms");
      setActive(patternButtons, (b) => b === btn);
      highlightPattern(id);
    });
  });

  focusButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const t = btn.dataset.target || "all";
      if (t === "all") {
        focusReset();
      } else {
        focusNode(t, true);
      }
    });
  });

  const sequence = ["genomics", "epigenomics", "transcriptomics", "proteomics", "metabolomics", "cell", "tissue"];
  const sceneSection = document.getElementById("bioscene");
  const onScroll = () => {
    if (!sceneSection || state.mode === "pattern_mechanisms") return;
    const r = sceneSection.getBoundingClientRect();
    const h = window.innerHeight || 1;
    const p = Math.min(0.999, Math.max(0, (h - r.top) / (h + r.height)));
    const idx = Math.min(sequence.length - 1, Math.floor(p * sequence.length));
    const target = sequence[idx];
    if (target !== state.focused) focusNode(target, false);
  };
  window.addEventListener("scroll", onScroll, { passive: true });

  const resize = () => {
    const b = bioCanvas.getBoundingClientRect();
    const w = Math.max(1, Math.floor(b.width));
    const h = Math.max(1, Math.floor(b.height));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  resize();
  window.addEventListener("resize", resize);

  let mediaRecorder = null;
  let chunks = [];
  if (recordBtn && stopRecordBtn) {
    const stream = bioCanvas.captureStream(30);
    recordBtn.addEventListener("click", () => {
      if (mediaRecorder && mediaRecorder.state === "recording") return;
      chunks = [];
      try {
        mediaRecorder = new MediaRecorder(stream, { mimeType: "video/webm;codecs=vp9" });
      } catch {
        mediaRecorder = new MediaRecorder(stream);
      }
      mediaRecorder.ondataavailable = (e) => e.data.size > 0 && chunks.push(e.data);
      mediaRecorder.start();
      recordBtn.textContent = "Recording...";
    });

    stopRecordBtn.addEventListener("click", () => {
      if (!mediaRecorder || mediaRecorder.state !== "recording") return;
      mediaRecorder.onstop = () => {
        const blob = new Blob(chunks, { type: "video/webm" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `omics_pattern_nexus_${Date.now()}.webm`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      };
      mediaRecorder.stop();
      recordBtn.textContent = "Start WebM Recording";
    });
  }

  const temp = new THREE.Vector3();

  function placeOverlays() {
    const rect = bioCanvas.getBoundingClientRect();

    overlays.forEach((o) => {
      const m = nodeMap.get(o.id);
      temp.copy(m.position).project(camera);
      const x = ((temp.x + 1) / 2) * rect.width;
      const y = ((-temp.y + 1) / 2) * rect.height;
      o.el.style.left = `${x}px`;
      o.el.style.top = `${y}px`;
      o.el.style.opacity = temp.z < 1 ? "1" : "0";
      o.el.style.display = m.visible && m.parent?.visible ? "block" : "none";
    });

    hotspots.forEach((h) => {
      const m = nodeMap.get(h.id);
      temp.copy(m.position).project(camera);
      const x = ((temp.x + 1) / 2) * rect.width;
      const y = ((-temp.y + 1) / 2) * rect.height;
      h.el.style.left = `${x}px`;
      h.el.style.top = `${y}px`;
      h.el.style.opacity = temp.z < 1 ? "1" : "0";
      h.el.style.display = m.visible && m.parent?.visible ? "block" : "none";
    });
  }

  const clock = new THREE.Clock();

  function animate() {
    const t = clock.getElapsedTime();

    omicsGroup.rotation.y = Math.sin(t * 0.18) * 0.03;
    patternGroup.rotation.y = -Math.sin(t * 0.2) * 0.035;

    nodeMap.forEach((mesh, id) => {
      const base = mesh.userData.basePosition;
      const osc = 0.14 * Math.sin(t * 1.1 + id.length * 0.7);
      mesh.rotation.x += 0.002;
      mesh.rotation.y += 0.003;
      mesh.position.set(base.x, base.y + osc, base.z);
    });

    camera.position.lerp(targetPos, 0.035);
    controls.target.lerp(targetLook, 0.05);
    controls.update();

    placeOverlays();
    renderer.render(scene, camera);
    requestAnimationFrame(animate);
  }

  applyMode();
  applyLens();
  applyConstraint();
  focusNode("genomics", true);
  setActive(modeButtons, (b) => b.dataset.mode === state.mode);
  setActive(lensButtons, (b) => b.dataset.lens === state.lens);
  setActive(constraintButtons, (b) => b.dataset.constraint === state.constraint);
  setActive(patternButtons, () => false);
  updatePatternNote("dimensionality_reduction");
  updateLensNote("geometry");
  animate();
}

async function initBioScaleVisualizer() {
  if (!bioScaleCanvas) return;

  let OrbitControls;
  try {
    const runtime = await loadThreeRuntime();
    THREE = runtime.THREE;
    OrbitControls = runtime.OrbitControls;
  } catch {
    return;
  }

  const renderer = new THREE.WebGLRenderer({ canvas: bioScaleCanvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x040d16, 14, 52);

  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 120);
  camera.position.set(0, 1.6, 9.8);

  const controls = new OrbitControls(camera, bioScaleCanvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = 5;
  controls.maxDistance = 22;

  scene.add(new THREE.AmbientLight(0xa6d4e8, 0.64));
  const key = new THREE.DirectionalLight(0xa2f5ff, 1.1);
  key.position.set(6, 9, 7);
  scene.add(key);

  const baseMat = new THREE.MeshStandardMaterial({ color: 0x81d9ff, roughness: 0.3, metalness: 0.2 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0xffc08e, roughness: 0.34, metalness: 0.16 });

  function makeDNA() {
    const g = new THREE.Group();
    for (let i = 0; i < 42; i += 1) {
      const a = i * 0.45;
      const y = i * 0.16 - 3.2;
      const n1 = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 12), baseMat);
      const n2 = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 12), accentMat);
      n1.position.set(Math.cos(a) * 0.95, y, Math.sin(a) * 0.95);
      n2.position.set(Math.cos(a + Math.PI) * 0.95, y, Math.sin(a + Math.PI) * 0.95);
      n1.userData = {
        label: "DNA nucleotide (strand A)",
        metrics: { radial_nm: 0.95, helix_pitch_nm: 3.4, local_gc_fraction: (0.42 + (i % 7) * 0.03).toFixed(2) }
      };
      n2.userData = {
        label: "DNA nucleotide (strand B)",
        metrics: { radial_nm: 0.95, helix_pitch_nm: 3.4, base_pair_stability: (0.7 + (i % 5) * 0.04).toFixed(2) }
      };
      g.add(n1, n2);
    }
    return g;
  }

  function makeEpigenome() {
    const g = new THREE.Group();
    for (let i = 0; i < 20; i += 1) {
      const t = i * 0.48;
      const bead = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 16), accentMat);
      bead.position.set(Math.sin(t) * 1.8, i * 0.22 - 2.2, Math.cos(t * 0.8) * 1.2);
      bead.userData = {
        label: "Chromatin bead",
        metrics: { accessibility_index: (0.35 + (i % 8) * 0.07).toFixed(2), methylation_ratio: (0.2 + (i % 5) * 0.09).toFixed(2) }
      };
      g.add(bead);
    }
    return g;
  }

  function makeRNA() {
    const g = new THREE.Group();
    const pts = [];
    for (let i = 0; i < 50; i += 1) {
      const t = i * 0.24;
      const p = new THREE.Vector3(Math.sin(t * 1.1) * 1.1, i * 0.12 - 3, Math.cos(t) * 0.9);
      pts.push(p);
      const nt = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 10), baseMat);
      nt.position.copy(p);
      nt.userData = {
        label: "RNA nucleotide",
        metrics: { expression_weight: (0.4 + (i % 10) * 0.05).toFixed(2), local_structure_score: (0.3 + (i % 6) * 0.08).toFixed(2) }
      };
      g.add(nt);
    }
    g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xbef5ff })));
    return g;
  }

  function makeProtein() {
    const g = new THREE.Group();
    const pts = [];
    for (let i = 0; i < 75; i += 1) {
      const t = i * 0.2;
      const p = new THREE.Vector3(Math.sin(t) * 1.3, (i - 37) * 0.08, Math.cos(t * 1.2) * 1.15);
      pts.push(p);
      if (i % 2 === 0) {
        const residue = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 10), accentMat);
        residue.position.copy(p);
        residue.userData = {
          label: "Protein residue",
          metrics: { hydrophobicity: (-0.8 + (i % 14) * 0.2).toFixed(2), confidence_plddt: (62 + (i % 20)).toFixed(1) }
        };
        g.add(residue);
      }
    }
    g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xffd5b0 })));
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.75, 1), new THREE.MeshStandardMaterial({ color: 0x7ed8d0, wireframe: true }));
    core.userData = {
      label: "Protein domain core",
      metrics: { compactness: 0.74, contact_density: 5.8 }
    };
    g.add(core);
    return g;
  }

  function makeMetabolite() {
    const g = new THREE.Group();
    for (let i = 0; i < 16; i += 1) {
      const a = (Math.PI * 2 * i) / 16;
      const n = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 12), i % 2 ? baseMat : accentMat);
      n.position.set(Math.cos(a) * 1.5, (Math.random() - 0.5) * 1.4, Math.sin(a) * 1.1);
      n.userData = {
        label: "Metabolite node",
        metrics: { relative_abundance: (0.3 + (i % 9) * 0.08).toFixed(2), mass_charge_mz: (100 + i * 18).toFixed(1) }
      };
      g.add(n);
    }
    return g;
  }

  function makeCell() {
    const g = new THREE.Group();
    const membrane = new THREE.Mesh(
      new THREE.SphereGeometry(1.7, 28, 28),
      new THREE.MeshPhysicalMaterial({ color: 0x7fd7e5, transmission: 0.6, transparent: true, opacity: 0.5, roughness: 0.25 })
    );
    membrane.userData = {
      label: "Cell membrane",
      metrics: { membrane_permeability: 0.62, membrane_integrity: 0.91 }
    };
    g.add(membrane);
    const n = new THREE.Mesh(new THREE.SphereGeometry(0.74, 20, 20), accentMat);
    n.position.set(0.3, 0.15, 0.1);
    n.userData = {
      label: "Cell nucleus",
      metrics: { transcriptional_activity: 0.77, chromatin_density: 0.58 }
    };
    g.add(n);
    for (let i = 0; i < 8; i += 1) {
      const o = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 10), i % 2 ? baseMat : accentMat);
      o.position.set((Math.random() - 0.5) * 1.8, (Math.random() - 0.5) * 1.8, (Math.random() - 0.5) * 1.8);
      o.userData = {
        label: "Organelle",
        metrics: { metabolic_load: (0.35 + (i % 5) * 0.1).toFixed(2), stress_marker: (0.1 + (i % 4) * 0.12).toFixed(2) }
      };
      g.add(o);
    }
    return g;
  }

  function makeTissue() {
    const g = new THREE.Group();
    for (let x = -2; x <= 2; x += 1) {
      for (let y = -1; y <= 1; y += 1) {
        const c = new THREE.Mesh(new THREE.SphereGeometry(0.35, 14, 14), (x + y) % 2 ? baseMat : accentMat);
        c.position.set(x * 0.72, y * 0.7, (Math.random() - 0.5) * 0.6);
        c.userData = {
          label: "Tissue cell unit",
          metrics: { local_cell_density: (0.45 + ((x + 2) % 3) * 0.16).toFixed(2), neighborhood_connectivity: (2 + (y + 1) * 1.5).toFixed(1) }
        };
        g.add(c);
      }
    }
    return g;
  }

  const objects = {
    dna: makeDNA(),
    epigenome: makeEpigenome(),
    rna: makeRNA(),
    protein: makeProtein(),
    metabolite: makeMetabolite(),
    cell: makeCell(),
    tissue: makeTissue()
  };

  Object.values(objects).forEach((o) => {
    o.visible = false;
    scene.add(o);
  });
  let activeObj = "dna";
  objects[activeObj].visible = true;

  function setObject(id) {
    if (!objects[id]) return;
    Object.entries(objects).forEach(([k, v]) => {
      v.visible = k === id;
    });
    activeObj = id;
    setActive(objButtons, (b) => b.dataset.obj === id);
    if (objNote) {
      objNote.innerHTML = `<h3>Object Note</h3><p>${objectAtlas[id]}</p>`;
    }
  }

  objButtons.forEach((btn) => {
    btn.addEventListener("click", () => setObject(btn.dataset.obj || "dna"));
  });

  const resize = () => {
    const b = bioScaleCanvas.getBoundingClientRect();
    const w = Math.max(1, Math.floor(b.width));
    const h = Math.max(1, Math.floor(b.height));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  resize();
  window.addEventListener("resize", resize);

  const clock = new THREE.Clock();
  const raycaster = new THREE.Raycaster();
  const mouse = new THREE.Vector2(-2, -2);
  const pointerPx = { x: 0, y: 0, clientX: 0, clientY: 0 };
  let hoverActive = false;
  let tooltipHoldUntil = 0;
  let lastTooltipPayload = null;

  function metricKeyLabel(key) {
    return key.replaceAll("_", " ");
  }

  function showObjMetricTooltip(title, metricsMap, x, y) {
    if (!objMetricTooltip) return;
    const rows = Object.entries(metricsMap || {})
      .map(([k, v]) => `<div><strong>${metricKeyLabel(k)}:</strong> ${v}</div>`)
      .join("");
    objMetricTooltip.innerHTML = `<strong>${title}</strong>${rows ? `<div>${rows}</div>` : ""}`;
    const tipW = objMetricTooltip.offsetWidth || 220;
    const tipH = objMetricTooltip.offsetHeight || 110;
    const left = Math.min(Math.max(8, x + 16), Math.max(8, window.innerWidth - tipW - 8));
    const top = Math.min(Math.max(8, y + 14), Math.max(8, window.innerHeight - tipH - 8));
    objMetricTooltip.style.left = `${left}px`;
    objMetricTooltip.style.top = `${top}px`;
    objMetricTooltip.classList.add("visible");
  }

  function hideObjMetricTooltip() {
    if (!objMetricTooltip) return;
    objMetricTooltip.classList.remove("visible");
  }

  function updateHoverTooltip() {
    const now = Date.now();
    const group = objects[activeObj];
    if (!group) return hideObjMetricTooltip();
    const candidates = [];
    group.traverse((obj) => {
      if (obj.isMesh && obj.userData?.metrics) candidates.push(obj);
    });
    if (!candidates.length) return hideObjMetricTooltip();

    let hit = null;
    if (hoverActive) {
      raycaster.setFromCamera(mouse, camera);
      hit = raycaster.intersectObjects(candidates, false)[0] || null;
    }

    if (hit) {
      lastTooltipPayload = {
        title: hit.object.userData.label || "Component",
        metrics: hit.object.userData.metrics,
        x: pointerPx.clientX,
        y: pointerPx.clientY
      };
      tooltipHoldUntil = now + 3000;
      showObjMetricTooltip(lastTooltipPayload.title, lastTooltipPayload.metrics, lastTooltipPayload.x, lastTooltipPayload.y);
      return;
    }

    if (lastTooltipPayload && now < tooltipHoldUntil) {
      showObjMetricTooltip(lastTooltipPayload.title, lastTooltipPayload.metrics, lastTooltipPayload.x, lastTooltipPayload.y);
      return;
    }

    lastTooltipPayload = null;
    hideObjMetricTooltip();
  }

  bioScaleCanvas.addEventListener("mousemove", (evt) => {
    const rect = bioScaleCanvas.getBoundingClientRect();
    mouse.x = ((evt.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = -((evt.clientY - rect.top) / rect.height) * 2 + 1;
    pointerPx.x = evt.clientX - rect.left;
    pointerPx.y = evt.clientY - rect.top;
    pointerPx.clientX = evt.clientX;
    pointerPx.clientY = evt.clientY;
    hoverActive = true;
  });
  bioScaleCanvas.addEventListener("mouseleave", () => {
    hoverActive = false;
  });
  let objRecorder = null;
  let objChunks = [];

  if (recordObjBtn && stopRecordObjBtn) {
    const stream = bioScaleCanvas.captureStream(30);
    recordObjBtn.addEventListener("click", () => {
      if (objRecorder && objRecorder.state === "recording") return;
      objChunks = [];
      try {
        objRecorder = new MediaRecorder(stream, { mimeType: "video/webm;codecs=vp9" });
      } catch {
        objRecorder = new MediaRecorder(stream);
      }
      objRecorder.ondataavailable = (e) => e.data.size > 0 && objChunks.push(e.data);
      objRecorder.start();
      recordObjBtn.textContent = "Recording...";
    });

    stopRecordObjBtn.addEventListener("click", () => {
      if (!objRecorder || objRecorder.state !== "recording") return;
      objRecorder.onstop = () => {
        const blob = new Blob(objChunks, { type: "video/webm" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `bio_objects_3d_${Date.now()}.webm`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      };
      objRecorder.stop();
      recordObjBtn.textContent = "Start WebM Recording";
    });
  }

  function animate() {
    const t = clock.getElapsedTime();
    const g = objects[activeObj];
    if (g) {
      g.rotation.y += 0.01;
      g.rotation.x = Math.sin(t * 0.6) * 0.2;
    }
    updateHoverTooltip();
    controls.update();
    renderer.render(scene, camera);
    requestAnimationFrame(animate);
  }

  setObject("dna");
  animate();
}

runBtn.addEventListener("click", runAnalysis);
clearBtn.addEventListener("click", () => {
  requestBox.value = "";
  responseBox.textContent = "Awaiting run (demo mode if API Base URL is empty)...";
  setMetrics();
  setFeatureAnnotations([]);
});
if (apiBaseBox) {
  apiBaseBox.value = localStorage.getItem("ami_api_base") || "";
  apiBaseBox.addEventListener("change", () => {
    getApiBase();
    loadSample();
  });
}
setMetrics();
setFeatureAnnotations([]);
responseBox.textContent = "Awaiting run (demo mode if API Base URL is empty)...";
loadSample();
initNexusScene().catch((err) => {
  if (bioNote) {
    bioNote.innerHTML = `<h3>3D Init Failed</h3><p>${String(err)}</p>`;
  }
});
initBioScaleVisualizer().catch(() => {
  if (objNote) {
    objNote.innerHTML = `<h3>Object Note</h3><p>Secondary visualizer could not initialize in this environment.</p>`;
  }
});
