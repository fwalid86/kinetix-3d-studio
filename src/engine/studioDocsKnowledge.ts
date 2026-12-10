// Ringkasan dokumentasi terindeks per topik (zero browser/THREE deps, aman di Node server.ts).
// Digunakan oleh AI Studio Director untuk menyuntikkan HANYA 1-2 bab yang relevan dengan prompt.

export interface StudioDocTopicChunk {
  id: string;
  title: string;
  keywords: RegExp;
  weight?: number;
  content: string;
}

export const STUDIO_DOC_CHUNKS: StudioDocTopicChunk[] = [
  {
    id: 'units_coords',
    title: 'Koordinat, kx.useStandardUnits & Hierarki',
    keywords:
      /\b(buat|bikin|bangun|scene|ruang|meja|kursi|rak|lantai|dinding|rumah|gedung|gedung|ukuran|posisi|koordinat|meter|create|build|room|desk|table|chair|floor|wall)\b/gi,
    weight: 1,
    content: `[DOC: UNIT & ORIGIN]
- WAJIB panggil kx.useStandardUnits() tepat setelah kx.clear() untuk script baru: semua primitif (box, sphere, cylinder, cone, torus, capsule, icosahedron) otomatis berukuran dasar 1×1×1m dengan origin TENGAH (standar Three.js).
- Di mode ini: scale:[w,h,d] = meter eksak; lantai tebal 0.1m rata Y=0 -> position:[0,-0.05,0], scale:[10,0.1,10]; kaki tinggi 0.72m -> position:[x,0.36,z], scale:[0.06,0.72,0.06]; papan meja tebal 0.06m -> position:[0,0.75,z], scale:[1.2,0.06,0.65].
- pivotAnchor ('top'|'bottom'|'left'|'right'|'front'|'back') tetap menimpa origin tengah untuk engsel/sendi.
- Semua 'group'/'empty'/'pivot'/'joint' adalah wadah kosong tanpa mesh. Alias aman: cube->box, ball->sphere, rod/pillar->cylinder, pyramid->cone.`,
  },
  {
    id: 'rigging_ik_spatial',
    title: 'Rigging Sendi, Engsel, IK & Penempatan Rapat',
    keywords:
      /\b(orang|manusia|karakter|duduk|berdiri|jalan|lari|menulis|pegang|tangan|lengan|kaki|kepala|sendi|engsel|rig|ik|robot|crane|ekskavator|hewan|burung|sayap|ekor|pintu|kap|human|character|sit|walk|write|hand|arm|leg|joint|hinge|animal|wing|door)\b/gi,
    weight: 2,
    content: `[DOC: RIGGING, SENDI & IK]
- Gunakan kx.addJoint(nama, parent, [jx,jy,jz], { axis, minDeg, maxDeg }) + mesh anak dengan pivotAnchor:'top' (menggantung ke -Y) atau 'bottom' (tumbuh ke +Y).
- Samakan panjang segmen dengan offset sendi anak (mis. Paha tinggi 0.38m pivotAnchor:'top' -> Joint_Lutut di [0,-0.36,0]).
- Arah rotasi untuk segmen menggantung (-Y) menghadap +Z: Rx < 0 mengayun ke DEPAN (+Z, mis. paha duduk kx.deg(-90), bahu menjangkau kx.deg(-55)); lutut menekuk ke bawah Rx > 0 (kx.deg(90)); siku menekuk ke depan Rx < 0 (kx.deg(-30)).
- Helper cepat: kx.buildStack(nama, [bawah,tengah,atas], { position, gap }), kx.attachHinge(part, parent, side, { axis, minDeg, maxDeg }), kx.mirrorSymmetry(obj, 'x'|'z', { name }), kx.addConnector(ptAtauObjA, ptAtauObjB, { radius, shape, parent, color }), kx.solveIK(pangkal, tengah, ujung, targetWorld, poleHint, { keyframeTime }).
- JANGAN panggil kx.resolveOverlaps() untuk objek yang sengaja duduk/menempel/bersarang. Cukup kx.autoHeal() di akhir.`,
  },
  {
    id: 'modeling_custom',
    title: 'Modeling Kustom: Loft, Parametric Surface, Sketch, PolyPen, Sculpt & GeoNodes',
    keywords:
      /\b(vas|botol|cangkir|gelas|mangkuk|lampu|kap|lengkung|kurva|pipa|kabel|selang|spiral|pilar|kristal|batu|asteroid|sculpt|pahat|extrude|lathe|tube|loft|parametric|organik|anatomi|hewan|burung|ikan|sayap|tubuh|daun|bunga|kelopak|bevel|twist|taper|bend|subdivide|modifier|sketch|polypen|geometri|geometry|node|produk|logo|kubah|roket|gitar|biola|sepeda|mobil|pesawat|helikopter|kapal|vase|bottle|cup|curve|pipe|car|plane|rocket|product|organic|anatomy|creature)\b/gi,
    weight: 2.2,
    content: `[DOC: MODELING KUSTOM, LOFT, PARAMETRIC & TOPOLOGI]
- Dekomposisi Anatomi/Mekanis: Untuk objek kompleks/organik (hewan, anatomi, bodi aerodinamis, produk ergonomis, tumbuhan, mesin detail), pecah menjadi komponen & landmark struktural presisi—JANGAN menumpuk kubus/bola kasar!
- Organic Loft: kx.addLoft(profiles, { radialSegments:24, longitudinalSteps:18, smoothSpline:true, closedCaps:true, name, groundToFloor, color, roughness, metalness }). Tiap profil bisa { y, rx, rz, offsetX, offsetZ, tiltX, twistDeg } atau array titik 3D [[x,y,z],...]. Ideal untuk tubuh hewan, badan pesawat/perahu, vas asimetris, tanduk, botol ergonomis, dan cabang.
- Parametric Surface: kx.addParametricSurface((u,v)=>[x,y,z], segU, segV, { name, doubleSided, groundToFloor, color, ... }) untuk kelopak bunga, sayap melengkung, cangkang kerang, permukaan gelombang/matematis u,v dalam [0..1].
- 2D Sketch: kx.addSketch('shape2d'|'extrude3d'|'lathe3d'|'tube3d', [[x,y],...], { smoothSpline, extrudeDepth, bevelSize, bevelThickness, latheSegments, tubeRadius, color, roughness }).
- 3D PolyPen: kx.addPolyPen([[x,y,z],...], 'tube'|'wall'|'polygon'|'lathe', opts) untuk kabel, pipa, pegangan, dahan, lengkungan 3D.
- Custom Three.js: kx.addCustomMesh(new THREE.LatheGeometry / ExtrudeGeometry / TubeGeometry(...), { groundToFloor:true, pivotAnchor, ... }). Mesin otomatis memvalidasi & memperbaiki winding normal, vertex normal, UV, serta mendeteksi triangle degeneratif.
- 21 Modifier obj.meshOp(op, opts?) & Sculpt: obj.sculpt('inflate'|'carve'|'flatten'|'smooth', [x,y,z], { radius, strength, mirrorX }).`,
  },
  {
    id: 'materials_uv_paint',
    title: 'Material PBR, 17 Tekstur Prosedural, Bump Map & UV Mapping',
    keywords:
      /\b(material|warna|tekstur|texture|kayu|wood|logam|metal|krom|chrome|emas|gold|kaca|glass|transparan|karbon|carbon|marmer|marble|neon|emissive|glow|mengilap|matte|roughness|uv|paint|lukis|cat|shader|shading|pbr|clearcoat|bump|voronoi|bata|brick|terrazzo|circuit|beton|concrete|air|water|lava|kulit kayu|bark|hex)\b/gi,
    weight: 1.7,
    content: `[DOC: MATERIAL PBR, 17 TEKSTUR PROSEDURAL, BUMP & UV MAPPING]
- Properti PBR: color:'#hex', roughness (0.04 kaca/krom, 0.35 cat glossy, 0.65 kayu, 0.88 kain/beton), metalness (0..1), clearcoat (0..1), transmission (0..1), opacity, emissive:'#hex', emissiveIntensity, bumpScale (0..0.12), uvRepeatX, uvRepeatY, uvOffsetX, uvOffsetY, uvRotationDeg.
- 15 materialPreset cepat: 'chrome'|'gold'|'glass'|'carbon'|'wood'|'neon'|'marble_gold'|'brick'|'terrazzo'|'circuit'|'concrete'|'water'|'lava'|'bark'|'hex_cyber'.
- 17 texturePreset prosedural (otomatis dipasangi Bump Map PBR linear!): 'brushed_metal'|'carbon_fiber'|'wood_grain'|'marble'|'grid_tech'|'checker'|'voronoi_cells'|'brick_masonry'|'hex_scales'|'terrazzo'|'circuit_board'|'concrete_plaster'|'fabric_weave'|'water_ripples'|'lava_plasma'|'bark_organic'.
- UV & Paint: obj.projectUv('box'|'planar_xy'|'planar_xz'|'planar_yz'|'cylindrical'|'spherical'), obj.packUv(pad?), obj.fitUv(pad?), obj.paintFill('#hex'), obj.paintStroke(u0,v0,u1?,v1?, { color, radius, opacity }).`,
  },
  {
    id: 'procedural_3d_generation',
    title: 'Procedural 3D: Noise, Terrain, Gear, Helix, Sweep, L-System & Scatter',
    keywords:
      /\b(procedural|prosedural|terrain|medan|gunung|lembah|pulau|gear|roda gigi|helix|spiral|pegas|lengkung|arch|kristal|crystal|sweep|l-system|lsystem|pohon|hutan|forest|scatter|sebar|array|grid|phyllotaxis|voronoi|fbm|ridged|perlin|noise|seed|instancing|batu|biome)\b/gi,
    weight: 2.4,
    content: `[DOC: PROCEDURAL 3D GENERATION & SCATTER]
- Math & Noise Deterministik: kx.rng(seed) mengembalikan PRNG [0..1); kx.noise2D(x,y,seed), kx.noise3D(x,y,z,seed), kx.fbm(x,y,{octaves,seed}), kx.voronoi(x,y,{seed}) -> {f1,f2,edge,cellId}.
- Generator Prosedural Siap Pakai:
  * kx.addTerrain({ sizeX:16, sizeZ:16, segmentsX:48, segmentsZ:48, height:2.8, frequency:0.22, noiseType:'fbm'|'ridged'|'voronoi', terraceSteps:0, islandFalloff:0.4, seed:1337, colorLow, colorMid, colorHigh }) -> kembalikan handle dengan .heightAt(x, z)!
  * kx.addGear({ teeth:16, outerRadius:1, innerRadius:0.78, boreRadius:0.24, thickness:0.26 })
  * kx.addHelix({ radius:0.75, height:2.8, turns:3, tubeRadius:0.11, doubleHelix:false, taperTop:1 })
  * kx.addArch({ span:2.4, height:2.4, depth:0.65, thickness:0.36, pointed:false })
  * kx.addCrystal({ radius:0.42, height:1.9, sides:6, clusters:3, seed:42 })
  * kx.addSweep(profile2D, path3D, { steps, twistDeg, taperStart, taperEnd, closedCaps }) -> parallel-transport anti-flip!
  * kx.addTree({ seed, height:4.2, branches:3, depth:3, spreadDeg:38, droop:0.06, barkColor, leafColor }) / kx.addLSystem(...)
- Array & Scatter Instancing:
  * kx.addArray(templateObj, { mode:'radial'|'linear'|'grid'|'spiral'|'phyllotaxis', count:12, radius:2.4, spacing:1.4, cols:4, heightStep:0.25, jitter:0.1, seed:1337, alignToCenter:true })
  * kx.scatterOn(surfaceObj, count, (i, pos, normal, rng) => kx.addTree(...) atau assetKey, { seed, alignNormal:true, minScale:0.75, maxScale:1.35, minSlopeY:0.65, margin:0.6 }) -> otomatis menempel tepat di puncak permukaan terrain/objek tanpa melayang!
- Geometry Nodes (13 shape + 10 preset): 'procedural_terrain'|'precision_gear'|'phyllotaxis_tower'|'voronoi_crystal'|'spiral_stairs'|'helix_coil'|'twisted_pillar'|'radial_crystal_crown'|'organic_asteroid'|'wave_ribbon_shell'.`,
  },
  {
    id: 'design_craft_composition',
    title: 'Keahlian 3D Designer: Proporsi, Siluet, Hierarki 60-30-10 & Pencahayaan',
    keywords:
      /\b(desain|design|bagus|estetik|realistis|proporsi|komposisi|siluet|produk|arsitektur|interior|furniture|karakter|detail|mewah|elegan|futuristik|minimalis|industrial|palet|warna|kontras|lighting|dramatis|masterpiece|artistik)\b/gi,
    weight: 2.0,
    content: `[DOC: 3D DESIGNER CRAFT (PROPORSI, SILUET, MATERIAL & LIGHTING)]
- Aturan Bentuk 3-Tingkat: Bangun bentuk PRIMER (siluet dominan terbaca jauh), SEKUNDER (bevel, chamfer, collar, sambungan, trim mekanis), TERSIER (baut, panel inset, ring emissive tipis, antena).
- Palet 60-30-10 & Kontras Roughness: 60% material dominan netral/matte-satin (roughness 0.45–0.85), 30% aksen struktural metalik/kayu bertekstur, 10% focal point kontras tinggi atau emissive terukur (bukan seluruh scene menyala).
- Pemasangan Rapat & Chamfer: Gunakan bevel/solidify/extrude_face/inset_face atau connector/collar ring pada setiap sambungan mekanis agar tidak tampak seperti kubus tempelan.`,
  },
  {
    id: 'animation_camera',
    title: 'Animasi 12 Prinsip Disney, Bezier Timing, Follow Path & Kamera Sinematik',
    keywords:
      /\b(animasi|gerak|keyframe|putar|roda|ban|baling|rotor|ayun|terbang|melaju|jalur|kamera|camera|orbit|zoom|pan|dolly|fov|sinematik|cinematic|easing|bezier|bounce|elastic|loop|durasi|detik|turntable|squash|stretch|antisipasi|anticipation|follow|spring|stagger|wave|prinsip|animator|animate|move|spin|wheel|swing|fly)\b/gi,
    weight: 2.1,
    content: `[DOC: SENIOR ANIMATOR (12 PRINSIP, PROCEDURAL MOTION & KAMERA)]
- 12 Prinsip Animasi dalam Keyframe:
  1) Anticipation (mundur/crouch 0.25s sebelum lompat/melesat), 2) Squash & Stretch ber-volume konstan (volume sx*sy*sz ≈ 1: memendek sy=0.72 -> sx=sz=1.18; memanjang sy=1.32 -> sx=sz=0.87), 3) Slow-In/Slow-Out pakai easing:'custom' cubicBezier:[0.22,1,0.36,1] (snap out) atau [0.34,1.56,0.64,1] (overshoot), 4) Arcs (jalur melengkung, smoothPath:true), 5) Follow-Through & Overlapping Action (kepala/ekor/tutup bergerak terlambat 0.1–0.25s pakai kx.stagger).
- API Gerak Prosedural Baru:
  * obj.animateSquashBounce({ height:1.8, startTime:0, duration:2.4, bounces:3, damping:0.55, squash:0.28 }) -> otomatis memberi anticipation, lintasan parabola, dampak squash-and-stretch, dan pemulihan!
  * obj.animateSpring(prop:'position'|'rotation'|'scale', toVec3, { startTime, duration:1.4, frequency:3.2, damping:0.42 })
  * obj.animateFollowPath(points3D, { startTime, duration, bankFactor:0.25, alignYaw:true, forwardAxis:'+z' })
  * obj.animateWave({ axis:'y', amp:0.22, freq:1.5, phase:i*0.4, startTime:0, duration })
  * kx.stagger(items, stepSec, (item, idx, t0) => ...) -> staggered cascade/follow-through!
- Panggil placeOnFloor/placeOnTopOf/placeOnSurface/connectTo SEBELUM keyframe(), lalu gunakan obj.moveBy(t, [dx,dy,dz]).
- obj.animateSwing('x'|'y'|'z', minDeg, maxDeg, { cycles, startTime, duration, easing, relative? }); obj.animateRoll('x'|'y'|'z', jarak, radius?).
- Kamera Sinematik: kx.addCamera({ name, position, cameraTarget, cameraFov:38..48 }), Rule of Thirds, jarak 2.2-3.2× subjek, bebas halangan dinding.`,
  },
  {
    id: 'lighting_audio_widgets',
    title: 'Lampu, Environment, Compositing, Audio & Widget Explainer',
    keywords:
      /\b(lampu|cahaya|lighting|bayangan|shadow|senja|sunset|malam|night|siang|daylight|gelap|terang|kabut|fog|bloom|compositing|noir|warm|efek|partikel|audio|suara|sfx|musik|bgm|subtitle|teks|narasi|tts|voice|explainer|infografis|grafik|chart|pie|counter|callout|label|panah|arrow|banner|light|sound)\b/gi,
    weight: 1.8,
    content: `[DOC: LIGHTING, COMPOSITING, WIDGET & AUDIO]
- Environment: kx.setEnvironment('studio_dark'|'studio_light'|'daylight_world'|'sunset_world'|'night_world').
- Lampu: kx.addLight('directional_light'|'point_light'|'spot_light'|'area_light', { position, lightColor, lightIntensity, lightDistance?, lightAngle? }). Global: kx.setLighting({ keyIntensity, fogEnabled, fogColor, fogDensity, shadowsEnabled }).
- Compositing: kx.setCompositing({ enabled, bloom, contrast, saturation, vignette }), kx.setCompositingLook('neutral'|'cinema_warm'|'neon_bloom'|'noir'|'reset').
- Widget 2D/3D: kx.addCallout(title, sub?, opts), kx.addCounter(label, start, end, { prefix, suffix, decimals, startTime, endTime }), kx.addFlowArrow({ length, thickness, color, speed, style:'chevron'|'dots'|'dashed', label }), kx.addPieChart(title, [{ label, value, color }], opts).
- Audio & Subtitle: kx.addSfx('whoosh'|'pop'|'ding'|'tick'|'impact'|'swoosh'|id, t, vol), kx.addBundledSfx(id, t, vol), kx.addBgm('uplifting_ambient'|'tech_pulse', { volume, autoDuck }), kx.addSubtitle(start, end, teks).`,
  },
  {
    id: 'export_project_ui',
    title: 'Render, Export Video/3D, Workspace & Format Project',
    keywords:
      /\b(render|export|ekspor|video|mp4|webm|png|snapshot|foto|glb|gltf|obj|stl|simpan|save|muat|load|zip|json|plugin|storyboard|workspace|shortcut|cara|bagaimana|fitur|tool|menu|reels|tiktok|shorts|9:16|16:9)\b/gi,
    weight: 1.8,
    content: `[DOC: RENDER, EXPORT & STUDIO UI]
- Snapshot PNG: kx.capturePng() atau Rendering Panel. Export Video: kx.openVideoExport() (MP4 via mp4-muxer / WebM, 720p/1080p, 24/30/60 FPS, mix SFX+BGM+TTS+subtitle, single scene atau seluruh Storyboard).
- Rasio layar: kx.setPreview('full'|'desktop_16_9'|'laptop_16_10'|'tablet_portrait'|'phone_portrait'|'phone_landscape').
- Export 3D: .glb/.gltf/.obj/.stl. Import 3D: .glb/.gltf/.obj/.stl/.fbx + Personal Asset Library.
- Format project: .kinetix3d.json & .kinetix3d.zip (auto-save IndexedDB).
- Workspace: layout, modeling, sculpting, uv_editing, texture_paint, shading, geometry_nodes, animation, rendering, compositing, scripting.`,
  },
];

export function retrieveRelevantStudioDocs(
  prompt: string,
  maxSections = 2,
  maxChars = 1450
): { topics: string[]; text: string } {
  const cleanPrompt = String(prompt || '').trim();
  if (!cleanPrompt || maxSections <= 0 || maxChars <= 0) {
    return { topics: [], text: '' };
  }

  const scored = STUDIO_DOC_CHUNKS.map((chunk) => {
    const matches = cleanPrompt.match(chunk.keywords);
    const uniqueCount = matches
      ? new Set(matches.map((m) => m.toLowerCase())).size
      : 0;
    const score = uniqueCount * (chunk.weight ?? 1);
    return { chunk, score };
  })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score);

  // Untuk prompt pembuatan/animasi umum yang belum kena keyword spesifik, sertakan units_coords sebagai jangkar aman
  const picked =
    scored.length > 0
      ? scored.slice(0, maxSections).map((s) => s.chunk)
      : [STUDIO_DOC_CHUNKS[0]];

  const topics: string[] = [];
  const parts: string[] = [];
  let total = 0;

  for (const ch of picked) {
    if (total + ch.content.length + 2 > maxChars && parts.length > 0) break;
    const slice = ch.content.slice(0, Math.max(200, maxChars - total));
    parts.push(slice);
    topics.push(ch.id);
    total += slice.length + 2;
  }

  return {
    topics,
    text: parts.join('\n\n'),
  };
}
