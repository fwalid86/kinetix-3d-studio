# Kinetix 3D Studio — API & Workspace Automation Reference

Dokumen ini menjadi referensi lengkap seluruh API pemrograman, kontrol 11 workspace ala Blender, skema AI 3D Director, katalog aset & SFX, serta endpoint REST backend di **Kinetix 3D Studio**.

---

## 1. Dua Jalur Otomasi (AI Studio & Script Editor)

Kinetix 3D Studio mengeksekusi otomasi studio melalui dua jalur yang sama-sama terhubung ke mesin scene Three.js, timeline, node shader/compositor/geometri, pahat/UV/paint, audio, dan subtitle:

1. **Jalur A — Imperatif / Sandbox Script (`scriptCode` / Tab Scripting)**
   - Mengeksekusi kode JavaScript (dengan kompatibilitas komentar `#` dan token Python `True`/`False`/`None`/`import bpy`) di sandbox `executeStudioScript()`.
   - API global tersedia: `kx`, `kinetix` (alias `kx`), `bpy`, `THREE`, `math` (alias `Math`), `console`, `print`.
   - `window`, `document`, `globalThis`, `fetch`, `localStorage`, `sessionStorage` di-shadow demi keamanan sandbox.
   - Batas aman scene: maksimum `400` objek per eksekusi.

2. **Jalur B — Deklaratif (`AiScenePlan` JSON)**
   - Dihasilkan oleh `POST /api/ai/director` dan dieksekusi oleh `applyAiScenePlan()` di `src/App.tsx`.
   - Mendukung pembuatan/pembaruan/penghapusan/duplikasi/penggabungan/ungroup objek, keyframe (termasuk `cubicBezier` & material), operasi mesh, sculpt, UV, texture paint, Geometry Nodes, Compositing, Lighting, Effects, Audio (SFX/BGM/TTS), Subtitle, dan navigasi workspace.
   - Bila `plan.scriptCode` disertakan bersama field deklaratif (mis. `compositing`, `lighting`, `effects`, `geometryNodes`, `workspace`, `sfx`, `bgm`, `ttsVoiceovers`, `subtitles`), keduanya dijalankan berurutan secara atomik dalam satu riwayat Undo (`UndoManager`).

---

## 2. Peta Lengkap 11 Workspace & Toolbar ↔ API

| Workspace ID | Fokus UI / Toolbar | API `kx.*` / `obj.*` | Field `AiScenePlan` |
|---|---|---|---|
| `layout` | Object Mode, 3D Cursor, Transform (`G`/`R`/`S`), Spawn Cepat, Duplikasi, Focus, Group/Ungroup, Grid/Safe-Zone, Environment | `kx.setWorkspace('layout')`, `kx.setStudioMode('animate')`, `kx.setTransformMode`, `kx.setCursor`, `kx.add`, `kx.group`, `kx.ungroup`, `kx.duplicate`, `kx.join`, `kx.focus`, `kx.setShowGrid`, `kx.setSafeZone`, `kx.setEnvironment`, `kx.setZenMode` | `workspace`, `studioMode`, `transformMode`, `cursor3D`, `spawnObjects`, `duplicateObjects`, `joinObjects`, `ungroupObjects`, `showGrid`, `showSafeZone`, `environment`, `zenMode`, `selectTargetName`, `focusSelected` |
| `modeling` | Edit Mode (`vertex`/`edge`/`face`), Extrude, Inset, Poke, Subdivide, Bevel, Solidify, Mirror X, Smooth, Noise, Twist, Taper, Bend, Delete/Dissolve/Merge/Collapse, Flip Normals, Center Pivot, Sketch 2D→3D & PolyPen | `kx.setWorkspace('modeling')`, `kx.setStudioMode('model_edit')`, `kx.setEditSubMode`, `kx.setMirrorX`, `kx.setSnapGrid`, `kx.addSketch`, `kx.addPolyPen`, `obj.meshOp(op, opts)` | `workspace`, `studioMode`, `editSubMode`, `mirrorX`, `snapGrid`, `spawnObjects[].meshOps`, `updateObjects[].meshOps`, `spawnObjects[].customSketch` |
| `sculpting` | Kuas Sculpt (`inflate`, `carve`, `flatten`, `smooth`), Radius, Strength, Mirror X | `kx.setWorkspace('sculpting')`, `kx.setStudioMode('sculpt')`, `kx.setSculptBrush({ brush, radius, strength })`, `kx.setMirrorX`, `obj.sculpt(brush, point, opts)` | `workspace`, `studioMode`, `mirrorX`, `spawnObjects[].sculptStrokes`, `updateObjects[].sculptStrokes` |
| `uv_editing` | Proyeksi UV (`planar`, `box`, `cylindrical`, `spherical`), Pack Islands, Fit `0..1` | `kx.setWorkspace('uv_editing')`, `obj.projectUv(mode)`, `obj.packUv(padding)`, `obj.fitUv(padding, preserveAspect)` | `workspace`, `spawnObjects[].uvOp`, `updateObjects[].uvOp` |
| `texture_paint` | Kanvas UV + Lukis 3D (`draw`, `erase`, `fill`), Radius, Opacity, Hardness, Reset | `kx.setWorkspace('texture_paint')`, `kx.setPaintBrush`, `obj.paintFill(color)`, `obj.paintStroke(u0, v0, u1, v1, opts)`, `obj.paintReset()` | `workspace`, `spawnObjects[].paintFill`, `spawnObjects[].paintStrokes`, `updateObjects[].paintFill`, `updateObjects[].paintStrokes` |
| `shading` | Shader PBR (`color`, `roughness`, `metalness`, `clearcoat`, `transmission`, `opacity`, `emissive`, `wireframe`, `flatShading`, `doubleSided`, `texturePreset`) & 6 Preset Material | `kx.setWorkspace('shading')`, `obj.setColor`, `obj.setMaterial(patch)`, `obj.applyMaterialPreset(preset)` | `workspace`, `spawnObjects[].material`, `spawnObjects[].materialPreset`, `updateObjects[].material`, `updateObjects[].materialPreset` |
| `animation` | Playback (`play`, `pause`, `stop`, `loop`), Duration (1–180s), Auto-Key, Keyframe Transform/Material/Kamera, Cubic-Bezier Graph, Smooth Path, 8 Motion Preset | `kx.setWorkspace('animation')`, `kx.setDuration`, `kx.setTime`, `kx.play`, `kx.pause`, `kx.stop`, `kx.setLoop`, `kx.setAutoKey`, `kx.setMotionPath`, `obj.keyframe`, `obj.applyMotionPreset`, `obj.setSmoothPath`, `obj.clearKeyframes` | `workspace`, `duration`, `autoPlay`, `loopPlayback`, `autoKey`, `showMotionPath`, `keyframes`, `motionPreset`, `smoothPath` |
| `rendering` | Camera Mode (`orbit`/`director`), Preset Sudut (`perspective`, `front`, `top`, `side`, `cinematic`), Pencahayaan Lengkap, Contact Shadow/Particles/Camera Shake, Capture PNG & Export Video | `kx.setWorkspace('rendering')`, `kx.setCameraMode`, `kx.setCameraPreset`, `kx.setLighting`, `kx.setEffects`, `kx.setPreview`, `kx.capturePng`, `kx.openVideoExport` | `workspace`, `cameraViewMode`, `cameraPreset`, `lighting`, `effects`, `screenPreview`, `actions: ['capture_png', 'open_video_export']` |
| `compositing` | Post-Processing (`enabled`, `bloom`, `exposure`, `contrast`, `saturation`, `temperature`, `vignette`, `dofStrength`) + 5 Preset Look | `kx.setWorkspace('compositing')`, `kx.setCompositing(patch)`, `kx.setCompositingLook(preset)` | `workspace`, `compositing` |
| `geometry_nodes` | Node Mesh Prosedural Non-Destruktif (`baseShape` + Subdivide, Noise, Twist, Taper, Bend, Radial Array, Solidify, Smooth) + 4 Preset | `kx.setWorkspace('geometry_nodes')`, `kx.addGeometryNodes(cfgOrPreset, opts)`, `obj.applyGeometryNodes(cfgOrPreset)` | `workspace`, `geometryNodes`, `spawnObjects[].geometryNodes`, `updateObjects[].geometryNodes` |
| `scripting` | Editor Sandbox JS/Blender-compat, Autocomplete, Error Line Highlighting | `kx.setWorkspace('scripting')` | `workspace`, `scriptCode` |

---

## 3. Referensi Global `kx.*` (dan Alias `kinetix.*`)

### A. Manajemen Scene & Pembuatan Objek
- `kx.clear()` — Hapus seluruh objek scene saat ini (mengosongkan viewport script).
- `kx.add(assetKey, opts?: ScriptAddOptions): ScriptNodeHandle` — Tambah aset dari `BUILTIN_ASSET_CATALOG` atau primitif/2D/lampu/kamera.
- `kx.addCustomMesh(geometry: THREE.BufferGeometry, opts?: ScriptAddOptions): ScriptNodeHandle` — Bungkus geometri Three.js kustom menjadi node studio yang siap di-edit & dianimasikan.
- `kx.addSketch(mode: 'extrude3d' | 'lathe3d' | 'shape2d', points: Array<{x, y}>, opts?)` — Buat mesh 3D dari sketsa 2D.
- `kx.addPolyPen(points3d: Vec3Tuple[], outputMode: 'tube' | 'wall' | 'polygon' | 'lathe', param?: number, opts?)` — Buat mesh dari daftar titik 3D (Polygon Pen / Tube / Wall / Lathe).
- `kx.addGeometryNodes(cfgOrPreset: GeometryNodesPresetId | AiGeometryNodesSpec, opts?)` — Bangun node Geometry Nodes prosedural sebagai mesh baru.
- `kx.addCamera(opts?)` — Tambah `director_camera` dengan `cameraTarget` & `cameraFov`.
- `kx.addLight(type?: 'point_light' | 'spot_light' | 'directional_light' | 'area_light', opts?)` — Tambah lampu studio.
- `kx.addCallout(title, subtitle?, opts?)` — Tambah `callout_3d` billboard penunjuk poin.
- `kx.addCounter(label, startValue, endValue, opts?)` — Tambah `counter_3d` animasi angka sinkron timeline (`prefix`, `suffix`, `decimals`, `startTime`, `endTime`).
- `kx.addFlowArrow(opts?)` — Tambah `flow_arrow_3d` (`length`, `thickness`, `color`, `speed`, `style`, `showHead`, `label`).
- `kx.addPieChart(title, slices?, opts?)` — Tambah `pie_chart_3d` (`slices: [{label, value, color}]`, `donutRatio`, `highlightMode`, `showLegend`).

### B. Seleksi, Hirarki, Duplikasi & Penggabungan
- `kx.get(idOrName): ScriptNodeHandle | null` — Cari node berdasar ID atau nama (case-insensitive / substring fallback).
- `kx.list(): ScriptNodeHandle[]` — Daftar seluruh node di scene.
- `kx.selected(): ScriptNodeHandle[]` — Node yang sedang terpilih.
- `kx.select(items)` — Pilih satu atau array ID/nama/handle.
- `kx.group(name, items): ScriptNodeHandle` — Kelompokkan node ke `THREE.Group` (pivot di centroid).
- `kx.ungroup(groupTarget): ScriptNodeHandle[]` — Lepas anak grup ke parent luar dengan mempertahankan world transform.
- `kx.duplicate(target, offset?: Vec3Tuple, newName?): ScriptNodeHandle | null` — Gandakan node (termasuk hierarki & keyframe).
- `kx.join(primaryTarget, otherTargets): ScriptNodeHandle | null` — Gabungkan beberapa mesh menjadi satu geometri (`mergeObjectsToGeometry`).
- `kx.remove(target)` / `kx.delete(target)` / `kx.removeAll(targetOrName)` — Hapus node (bisa array atau seluruh yang cocok nama).

### C. Timeline, Playback & Keyframe Global
- `kx.setDuration(sec)` — Atur durasi timeline (`1..180` detik).
- `kx.setTime(sec)` — Lompat playhead ke detik tertentu.
- `kx.play()` / `kx.pause()` / `kx.stop()` — Kontrol pemutaran (`stop` mengembalikan playhead ke `0`).
- `kx.setLoop(enabled)` / `kx.setAutoKey(enabled)` / `kx.setMotionPath(enabled)`.
- `kx.keyframe(target, time, opts?: ScriptKeyframeOptions)` — Tambah/perbarui keyframe secara langsung.

### D. Workspace, Viewport, Lingkungan, Kamera & Brush
- `kx.setWorkspace(ws: BlenderWorkspaceId)` — Pindah ke salah satu dari 11 workspace.
- `kx.setStudioMode('animate' | 'model_edit' | 'sculpt')`
- `kx.setEditSubMode('vertex' | 'edge' | 'face')`
- `kx.setTransformMode('translate' | 'rotate' | 'scale')`
- `kx.setCameraMode('orbit' | 'director')`
- `kx.setCameraPreset('perspective' | 'front' | 'top' | 'side' | 'cinematic')`
- `kx.focus(target)` — Fokuskan kamera Orbit ke objek target.
- `kx.setCursor(x, y, z)` & `kx.getCursor(): Vec3Tuple` — Atur/baca posisi 3D Cursor.
- `kx.setEnvironment(preset: EnvironmentPreset)` — `studio_dark`, `studio_light`, `daylight_world`, `sunset_world`, `night_world`.
- `kx.setLighting(patch: Partial<SceneLightingConfig>)`
- `kx.setCompositing(patch: Partial<CompositingConfig>)` & `kx.setCompositingLook('neutral' | 'cinema_warm' | 'neon_bloom' | 'noir' | 'reset')`
- `kx.setEffects(patch: Partial<SceneEffectsConfig>)` — Termasuk `particlePreset` (`none`, `dust`, `rain`, `snow`, `sparks`, `confetti`, `bubbles`, `smoke`), `contactShadow`, `dofBlur`, `cameraShake`.
- `kx.setMirrorX(enabled)` / `kx.setSnapGrid(enabled)` / `kx.setShowGrid(enabled)` / `kx.setSafeZone(enabled)` / `kx.setZenMode(enabled)`
- `kx.setSculptBrush({ brush?, radius?, strength? })`
- `kx.setPaintBrush(patch: Partial<TexturePaintBrushConfig>)`
- `kx.setPreview(preview: ScreenPreviewId)` — `desktop`, `laptop`, `tablet`, `mobile`, `reels`, `free`.
- `kx.capturePng()` & `kx.openVideoExport()` — Unduh screenshot PNG atau buka modal Render Video.

### E. Audio (SFX, BGM), Subtitle & Utilitas
- `kx.addSfx(sfxId, startTime = 0, volume = 0.85)` — Mendukung 6 SFX prosedural (`whoosh`, `pop`, `ding`, `tick`, `impact`, `swoosh`) **serta seluruh 45 ID bundled `/sfx/*` secara otomatis**.
- `kx.addBundledSfx(sfxId, startTime = 0, volume = 0.85): boolean` — Tambah SFX katalog `DEFAULT_BUNDLED_SFX_CATALOG`.
- `kx.bundledSfxList()` — Kembalikan daftar `{ id, label, category, duration }` seluruh SFX bawaan.
- `kx.addBgm(style: 'uplifting_ambient' | 'tech_pulse', opts?)` — Tambah BGM prosedural (`startTime`, `duration`, `volume`, `autoDuck`, `duckLevel`).
- `kx.setSubtitleConfig(patch)` — Atur gaya (`karaoke_bold`, `box_modern`, `classic_outline`), ukuran font, warna, posisi Y.
- `kx.addSubtitle(startTime, endTime, text)` / `kx.setSubtitles(cues)` / `kx.clearSubtitles()`.
- `kx.resolveOverlaps({ minGap?, maxIterations? })` — Pisahkan otomatis objek root yang saling menembus memakai `Box3`.
- `kx.checkSpatialIssues()` — Audit anomali spasial (`detached_child`, `floating_root`, `sunk_below_floor`, `overlapping_objects`).
- `kx.deg(degrees)` — Konversi derajat ke radian.
- `kx.assets()` — Daftar seluruh `key` di `BUILTIN_ASSET_CATALOG`.

---

## 4. Referensi `ScriptNodeHandle` (`obj.*` — Method Chaining)

Hampir semua method mengembalikan `this` (`ScriptNodeHandle`) sehingga dapat di-chain:

- **Properti & Info**: `obj.id`, `obj.name`, `obj.assetKey`, `obj.object` (`THREE.Object3D`), `obj.meta` (`SceneNodeMeta`), `obj.getWorldPosition()`, `obj.getWorldBounds()`.
- **Transform & Penempatan Spasial (`Box3`)**:
  - `obj.setPosition(x, y, z)` / `obj.setWorldPosition(x, y, z)`
  - `obj.placeOnFloor(floorY = 0)`
  - `obj.placeOnTopOf(target, gap = 0, offset?)`
  - `obj.placeNextTo(target, side = 'right', gap = 0.25, align = 'floor')` (`side`: `'on_top' | 'under' | 'left' | 'right' | 'front' | 'back' | 'above' | 'next_to' | 'center'`)
  - `obj.setRotation(rx, ry, rz)` (radian) / `obj.setScale(x, y?, z?)`
  - `obj.setVisible(bool)` / `obj.setLocked(bool)`
  - `obj.setParent(parent, preserveWorld = true)`
  - `obj.setLookAt(target)`
  - `obj.shiftPivot('top' | 'center' | 'bottom' | Vec3Tuple)`
- **Material & Karakter & Kamera**:
  - `obj.setColor(hex)` / `obj.setMaterial(patch)` / `obj.applyMaterialPreset('chrome' | 'gold' | 'glass' | 'carbon' | 'wood' | 'neon')`
  - `obj.setAction('idle' | 'walk' | 'run' | 'wave' | 'talk' | 'point' | 'celebrate' | 'think', speed?)`
  - `obj.setCamera(target: Vec3Tuple, fov?)`
- **Animasi**:
  - `obj.keyframe(time, { position?, rotation?, scale?, opacity?, emissiveIntensity?, color?, visible?, cameraTarget?, cameraFov?, easing?, cubicBezier?: [x1,y1,x2,y2] })`
  - `obj.applyMotionPreset(preset: MotionPresetId, durationSec?)`
  - `obj.setSmoothPath(enabled)` / `obj.clearKeyframes()`
- **Modeling, Sculpting, UV, Texture Paint, Geometry Nodes, Duplikasi & Join**:
  - `obj.meshOp(op: MeshOperationId, opts?)` — Mendukung seluruh 21 operasi mesh (`faceSelector`: `'all' | 'top' | 'bottom' | 'front' | 'back' | 'left' | 'right' | number[]`).
  - `obj.sculpt(brush: 'inflate' | 'carve' | 'flatten' | 'smooth', point: Vec3Tuple, { radius?, strength?, mirrorX?, normal?, worldSpace? })`
  - `obj.projectUv('planar' | 'box' | 'cylindrical' | 'spherical')` / `obj.packUv(padding?)` / `obj.fitUv(padding?, preserveAspect?)`
  - `obj.paintFill(color)` / `obj.paintStroke(u0, v0, u1?, v1?, opts?)` / `obj.paintReset()`
  - `obj.applyGeometryNodes(cfgOrPreset)`
  - `obj.duplicate(offset?, newName?)` / `obj.joinWith(others)` / `obj.remove()`

---

## 5. Alias Gaya Blender (`bpy.*`)

- `bpy.ops.mesh.primitive_cube_add(opts)` (juga `uv_sphere`, `ico_sphere`, `cylinder`, `cone`, `torus`, `plane`, `circle`) — menerima `location` dan `size` gaya Blender.
- `bpy.ops.object.delete(target?)` / `select_all()` / `duplicate(offset?)` / `join()`
- `bpy.ops.object.mode_set({ mode: 'OBJECT' | 'EDIT' | 'SCULPT' | 'TEXTURE_PAINT' })`
- `bpy.ops.transform.translate({ value: [dx, dy, dz] })`
- `bpy.data.objects` — mengembalikan seluruh node di scene.

---

## 6. Skema Lengkap `AiScenePlan` (Jalur B)

Field tingkat root yang didukung `applyAiScenePlan`:
- **Mode & Kontrol Global**: `mode` (`replace_scene | modify_scene | chat_only`), `reply`, `projectTitle`, `duration`, `environment`, `lighting`, `effects`, `compositing` (`{ ...patch, preset }`), `geometryNodes` (scene-level), `showGrid`, `showMotionPath`, `showSafeZone`, `screenPreview`, `cameraViewMode`, `cameraPreset`, `workspace`, `studioMode`, `editSubMode`, `transformMode`, `cursor3D`, `mirrorX`, `snapGrid`, `loopPlayback`, `autoKey`, `zenMode`, `autoPlay`, `selectTargetName`, `focusSelected`.
- **Operasi Objek**:
  - `scriptCode`: skrip `kx.*`/`bpy.*`/`THREE.*`.
  - `spawnObjects[]`: properti dasar + `materialPreset`, `parentName`, `lookAtTargetName`, `pivotOffset`, `smoothPath`, `relativePlacement`, `snapToFloor`, `useCursorPosition`, `customParts`, `customSketch`, `customBanner`, `keyframes`, `motionPreset`, `meshOps`, `sculptStrokes`, `uvOp`, `paintFill`, `paintStrokes`, `geometryNodes`.
  - `updateObjects[]`: `targetId`, `targetName`, `matchAll`, `targetSelected` + seluruh field mutasi termasuk `meshOps`, `sculptStrokes`, `uvOp`, `paintFill`, `paintStrokes`, `geometryNodes`.
  - `deleteObjects[]`: hapus berdasarkan ID/nama/`targetKind`/`targetAssetKey`/`targetSelected`/`deleteAll`.
  - `duplicateObjects[]`, `joinObjects[]`, `ungroupObjects[]`.
- **Audio, Narasi, Subtitle & Studio Actions**:
  - `sfx[]`: `{ id, startTime?, volume? }` (mendukung 6 prosedural & 45 bundled `/sfx/*`).
  - `bgm[]`: `{ style?, startTime?, duration?, volume?, autoDuck?, duckLevel? }`.
  - `ttsVoiceovers[]`: `{ text, startTime?, voice?, provider?, volume? }` (disintesis otomatis via `/api/tts/generate`, default `edge_free` `id-ID-ArdiNeural`).
  - `subtitleConfig`, `subtitles[]`.
  - `actions[]`: `'undo_scene' | 'redo_scene' | 'undo_geo' | 'capture_png' | 'open_video_export'`.

---

## 7. Katalog Aset, Preset & Efek Suara

### 21 Mesh Operations (`MeshOperationId`)
`subdivide`, `solidify`, `mirror_x`, `bevel`, `smooth`, `noise`, `twist`, `taper`, `bend`, `extrude_face`, `inset_face`, `poke_face`, `subdivide_faces`, `delete_face`, `flip_normals`, `center_pivot`, `delete_vertices`, `dissolve_vertices`, `merge_vertices`, `delete_edges`, `collapse_edges`.

### Presets
- **Material (`MaterialPresetId`)**: `chrome`, `gold`, `glass`, `carbon`, `wood`, `neon`.
- **Procedural Textures (`ProceduralTextureId`)**: `none`, `brushed_metal`, `carbon_fiber`, `wood_grain`, `marble`, `grid_tech`, `checker`.
- **Geometry Nodes (`GeometryNodesPresetId`)**: `twisted_pillar`, `radial_crystal_crown`, `organic_asteroid`, `wave_ribbon_shell`.
- **Compositing (`CompositingPresetId`)**: `neutral`, `cinema_warm`, `neon_bloom`, `noir`, `reset`.
- **Motion (`MotionPresetId`)**: `turntable`, `hover_float`, `bounce_pop`, `pendulum`, `orbit_path`, `cam_cinematic_orbit`, `cam_dolly_zoom`, `cam_crane_sweep`.
- **Bundled GLB (`public/models/`)**: `littlest_tokyo.glb`, `virtual_city.glb`, `ph_forest_fern.glb`, `ph_forest_shrub.glb`, `ph_rock_cliff.glb`, `ph_rock_moss_set.glb`, `ph_stone_fire_pit.glb`, `ph_tree_trunk.glb`, `ph_wild_grass.glb`.

### Efek Suara (SFX)
- **6 Prosedural Instan**: `whoosh`, `pop`, `ding`, `tick`, `impact`, `swoosh`.
- **45 Bundled SFX (`public/sfx/`)**:
  - *UI (10)*: `ui_success_chime`, `ui_win_fanfare`, `ui_collect_coin`, `ui_typewriter_ding`, `ui_airplane_chime`, `ui_chime_bell`, `ui_bleep_notif`, `ui_save_chime`, `ui_rewind_whoosh`, `ui_riser_finale`.
  - *Action (9)*: `act_explosion_boom`, `act_explosion_blast`, `act_sonic_boom`, `act_punch_hit`, `act_metal_bat`, `act_whoosh_air`, `act_boing_spring`, `act_spring_jump`, `act_retro_jump`.
  - *Sci-Fi (8)*: `sci_laser_beam`, `sci_laser_zap`, `sci_laser_blast`, `sci_alien_scanner`, `sci_tech_beep`, `sci_portal_warp`, `sci_glitch_noise`, `sci_power_slide`.
  - *Reaction (7)*: `rx_dun_dun_duuun`, `rx_applause_crowd`, `rx_clapping_hurray`, `rx_cash_register`, `rx_whistle_referee`, `rx_alarm_clock`, `rx_wilhelm_scream`.
  - *Foley (10)*: `fol_camera_focus`, `fol_camera_shutter`, `fol_laptop_typing`, `fol_soda_can_open`, `fol_cupboard_door`, `fol_rain_thunder`, `fol_rain_steady`, `fol_strong_wind`, `fol_bubble_pop`, `fol_car_horn_doppler`.

---

## 8. Backend Express REST API (`server.ts`)

| Endpoint | Method | Fungsi & Payload Utama |
|---|---|---|
| `/api/ai/director` | `POST` | Menerima `{ prompt, scope, generationStyle?, sceneContext, history? }`, mengembalikan `{ plan: AiScenePlan, model }` menggunakan Gemini dengan key rotation & JSON repair. |
| `/api/ai/storyboard` | `POST` | Menerima `{ topic, style?, sceneCount?, durationPerScene? }`, mengembalikan daftar scene storyboard Reels/Shorts 9:16. |
| `/api/tts/providers` | `GET` | Daftar status ketersediaan provider TTS (`edge_free`, `gemini_lite`, `gemini_pro`, `openai_paid`, `elevenlabs_paid`) tanpa mengekspos secret. |
| `/api/tts/generate` | `POST` | Menerima `{ provider, text, voice?, rate?, style? }`, mengembalikan `{ audioBase64, mimeType, provider, voice }`. |
| `/api/sfx/search` | `GET` | Query `?q=...` — mencari aset audio CC0/Public Domain di Wikimedia Commons (`results[]`). |
| `/api/audio/fetch-url` | `POST` | Menerima `{ url }` — mengunduh audio eksternal melalui proxy aman (proteksi SSRF/IP privat, maks 10 MB) dan mengembalikan `{ audioBase64, mimeType }`. |
