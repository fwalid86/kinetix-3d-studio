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
    title: 'Material PBR, Tekstur Prosedural, UV & Texture Paint',
    keywords:
      /\b(material|warna|tekstur|texture|kayu|wood|logam|metal|krom|chrome|emas|gold|kaca|glass|transparan|karbon|carbon|marmer|marble|neon|emissive|glow|mengilap|matte|roughness|uv|paint|lukis|cat|shader|shading|pbr|clearcoat)\b/gi,
    weight: 1.5,
    content: `[DOC: MATERIAL PBR, UV & PAINT]
- Properti PBR: color:'#hex', roughness (0.05 kaca/krom, 0.4 plastik, 0.6 kayu, 0.85 kain/lantai), metalness (0..1), clearcoat (0..1), transmission (0..1), opacity (0..1), emissive:'#hex', emissiveIntensity, flatShading, doubleSided.
- materialPreset cepat: 'chrome' | 'gold' | 'glass' | 'carbon' | 'wood' | 'neon' (atau obj.applyMaterialPreset(...)).
- texturePreset prosedural: 'wood_grain' | 'brushed_metal' | 'marble' | 'carbon_fiber' | 'grid_tech' | 'checker'.
- UV & Paint: obj.projectUv('box'|'planar_xy'|'planar_xz'|'planar_yz'|'cylindrical'|'spherical'), obj.packUv(pad?), obj.fitUv(pad?), obj.paintFill('#hex'), obj.paintStroke(u0,v0,u1?,v1?, { color, radius, opacity }).`,
  },
  {
    id: 'animation_camera',
    title: 'Animasi Keyframe, Swing/Roll & Kamera Sinematik',
    keywords:
      /\b(animasi|gerak|keyframe|putar|roda|ban|baling|rotor|ayun|terbang|melaju|jalur|kamera|camera|orbit|zoom|pan|dolly|fov|sinematik|cinematic|easing|bezier|bounce|elastic|loop|durasi|detik|turntable|animate|move|spin|wheel|swing|fly)\b/gi,
    weight: 1.5,
    content: `[DOC: ANIMASI & KAMERA]
- Panggil placeOnFloor/placeOnTopOf/connectTo SEBELUM keyframe(). Setelah itu pakai obj.moveBy(t, [dx,dy,dz], opts) agar Y tidak ter-reset ke 0.
- obj.animateSwing('x'|'y'|'z', minDeg, maxDeg, { cycles, startTime, duration, easing, relative? }): rentang simetris (-a, +a) pada sendi yang sudah punya sudut dasar otomatis berayun RELATIF tanpa menimpa pose dasar!
- obj.animateRoll('x'|'y'|'z', jarakMeter, radiusMeter?) untuk roda/bola anti-slip.
- obj.autoAlignFacingToPath('+z'|'+x'|'-z'|'-x') untuk objek bergerak sepanjang jalur X/Z.
- obj.applyMotionPreset('turntable'|'hover_float'|'bounce_pop'|'pendulum'|'orbit_path', dur?).
- Easing: 'linear'|'easeIn'|'easeOut'|'easeInOut'|'bounce'|'elastic'|'custom' (cubicBezier:[x1,y1,x2,y2]).
- Kamera: kx.addCamera({ name, position, cameraTarget, cameraFov:38..48 }), jarak ~2.2-3.0× subjek, bebas halangan dinding, cameraTarget tepat ke pusat aksi.`,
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
