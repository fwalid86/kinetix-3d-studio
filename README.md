# Kinetix 3D Studio

Studio editor **Three.js + React + Express** lengkap untuk animasi 3D keyframe, pemodelan 2D & 3D bergaya Blender, AI 3D Director, produksi video pendek **Reels / YouTube Shorts 9:16**, audio/voiceover multi-provider, dan export video MP4/WebM.

---

## Arsitektur Utama

- **Frontend (`src/`)**: React 19 + TypeScript + Tailwind CSS v4 + Three.js (`0.187.0`).
  - `src/App.tsx`: Orkestrasi state studio, 11 workspace, timeline, undo/redo global, AI plan executor, multi-scene storyboard, dan export.
  - `src/components/`: UI modular untuk viewport 3D (`ViewportCanvas`), toolbar workspace (`WorkspaceBar`, `WorkspaceToolbar`), sidebar aset & outliner (`AssetSidebar`), inspector (`InspectorSidebar`), timeline (`TimelineDock`), editor khusus (`SketchPad2D`, `UvEditorModal`, `TexturePaintPanel`, `ShadingNodeEditor`, `CompositingPanel`, `GeometryNodesPanel`, `RenderingPanel`, `BezierGraphEditor`, `ScriptEditorPanel`), serta modal AI/audio/proyek (`AiDirectorModal`, `AiPromptModal`, `AudioSubtitlePanel`, `StoryboardPanel`, `ExportModal`, `ProjectModal`, `PluginModal`, `HomeScreen`).
  - `src/engine/`: Mesin animasi (`animationEngine.ts`, `characterAnimation.ts`), pemodelan & pahat (`modelerGeometry.ts`, `geometryNodesEngine.ts`, `uvEditorEngine.ts`, `texturePaintEngine.ts`), aset & dunia (`realisticModels.ts`, `realisticTree.ts`, `worldModels.ts`, `explainerWidgets.ts`, `proceduralTextures.ts`, `spatialPlacement.ts`), scripting (`scriptEngine.ts`), AI (`aiDirectorClient.ts`, `aiPromptExporter.ts`), audio/SFX/subtitle (`audioSubtitleEngine.ts`, `proceduralSfx.ts`, `defaultSfxPack.ts`), penyimpanan & export (`projectStorage.ts`, `projectZipBundle.ts`, `videoExporter.ts`, `assetLoaders.ts`, `personalAssetLibrary.ts`, `pluginSystem.ts`, `sampleProjects.ts`).
- **Backend (`server.ts`)**: Express + Vite middleware (dev) / static dist (prod) pada port `3000`.
  - `POST /api/ai/director`: AI 3D Director menggunakan `@google/genai` (`gemini-4-hydrogen` dengan fallback `gemini-3.1-flash-lite`) + rotasi API key otomatis saat limit `429`/error otorisasi.
  - `POST /api/ai/storyboard`: Generator storyboard multi-scene Reels/Shorts dari topik atau naskah.
  - `GET /api/tts/providers` & `POST /api/tts/generate`: Multi-provider TTS (Edge Neural TTS gratis unlimited, Gemini Flash/Lite TTS, OpenAI TTS, ElevenLabs).
  - `GET /api/sfx/search` & `POST /api/audio/fetch-url`: Pencarian SFX CC0/Public Domain dari Wikimedia Commons & proxy audio aman dengan validasi SSRF/IP.
- **Aset Bundled (`public/`)**:
  - `public/models/`: 9 model GLB siap pakai (`littlest_tokyo.glb`, `virtual_city.glb`, `ph_forest_fern.glb`, `ph_forest_shrub.glb`, `ph_rock_cliff.glb`, `ph_rock_moss_set.glb`, `ph_stone_fire_pit.glb`, `ph_tree_trunk.glb`, `ph_wild_grass.glb`) + decoder Draco (`public/draco/`).
  - `public/sfx/`: 45+ efek suara dalam 5 kategori (`ui`, `action`, `scifi`, `reaction`, `foley`).

---

## Daftar Fitur Lengkap

### 1. 11 Workspace ala Blender (`WorkspaceBar` & `WorkspaceToolbar`)
1. **Layout**: Object Mode, gizmo Transform (`G` geser, `R` putar, `S` skala), 3D Cursor (`Shift+Klik Kanan`, `Shift+C`), multi-select (`Shift`/`Ctrl`+klik, `Ctrl+A`), Group/Ungroup (`Ctrl+G` / `Ctrl+Shift+G`), `lookAtTarget`, penggeseran pivot, dan 5 preset lingkungan (`studio_dark`, `studio_light`, `daylight_world`, `sunset_world`, `night_world`).
2. **Modeling**: Edit Mode sub-elemen (`vertex`, `edge`, `face`), extrude (`E`), inset, poke, subdivide, bevel, solidify, mirror X, smooth, noise, twist, taper, bend, delete/dissolve/merge/collapse, flip normals, gabung mesh, dan **SketchPad 2D → 3D** (`tube`, `wall`, `polygon`, `lathe`).
3. **Sculpting**: Kuas pahat organik (`inflate`, `carve`, `flatten`, `smooth`) dengan ukuran radius, kekuatan kuas, dan simetri Mirror X.
4. **UV Editing**: Proyeksi UV (`Planar`, `Box`, `Cylindrical`, `Spherical`), `Pack Islands`, `Fit 0..1`, serta transformasi UV (geser, putar, skala).
5. **Texture Paint**: Lukis langsung di atas model 3D maupun kanvas UV 2D (`draw`, `erase`, `fill`, radius, opacity, hardness, overlay UV) dan unduh tekstur PNG.
6. **Shading**: Shader Node Editor PBR interaktif (`color`, `roughness`, `metalness`, `clearcoat`, `transmission`, `opacity`, `emissive`, `wireframe`, `flatShading`, `doubleSided`) + 7 tekstur prosedural (`none`, `brushed_metal`, `carbon_fiber`, `wood_grain`, `marble`, `grid_tech`, `checker`) + preset material cepat (Chrome, Emas, Kaca, Carbon, Kayu, Neon).
7. **Animation**: Timeline keyframe hingga 180 detik, Zoom (`1x–3x`), Snap ke grid/subtitle, multi-select & drag keyframe, copy/paste keyframe, **Graph Editor Cubic-Bezier** SVG interaktif (dengan overshoot/anticipation), **Smooth Catmull-Rom Path**, keyframe material (`color`, `opacity`, `emissiveIntensity`, `visible`), Auto-Key, dan 8 preset gerak cepat (`turntable`, `hover_float`, `bounce_pop`, `pendulum`, `orbit_path`, `cam_cinematic_orbit`, `cam_dolly_zoom`, `cam_crane_sweep`).
8. **Rendering**: Pratinjau render langsung, kontrol kamera Orbit vs Director (dengan navigasi `WASD`/`Q-E` + `Shift`), pencahayaan lengkap (key, hemisphere, rim, sun elevation/azimuth, fog, shadows), download PNG, dan export video.
9. **Compositing**: Post-Processing Node Editor (`Use Nodes`, `Bloom`, `Exposure`, `Contrast`, `Saturation`, `Temperature`, `Vignette`, `DOF`) + preset look (`Netral Studio`, `Sinema Emas`, `Bloom Neon`, `Noir Kontras`).
10. **Geometry Nodes**: Jaringan node prosedural non-destruktif untuk bentuk dasar (`cube`, `sphere`, `cylinder`, `cone`, `torus`, `plane`) dengan modifier berantai (`Subdivide`, `Noise`, `Twist`, `Taper`, `Bend`, `Radial Array`, `Solidify`, `Smooth`).
11. **Scripting**: Editor kode sandbox (`kx.*`, `kinetix.*`, `bpy.*`, `THREE.*`, `math`, `print`) dengan popup autocomplete, preset siap pakai, penyimpanan script lokal, dan penyorotan baris error otomatis.

### 2. Katalog Aset, Karakter & Widget Explainer
- **Aset 3D Realistik & Dunia**: `realistic_human` (dengan 8 gestur: `idle`, `walk`, `run`, `wave`, `talk`, `point`, `celebrate`, `think` + **Lip-Sync** audio voiceover), `cinema_camera`, `drone_quad`, `luxury_clock`, `mech_arm`, `sports_coupe`, `studio_lamp`, `realistic_tree_hd`, `pine_diorama`, `stage_plinth`, `world_terrain`, `modern_villa`, `city_tower`, `lighthouse`, `wooden_cabin`, `sailboat`, `street_lamp`, `wind_turbine`.
- **Aset Explainer 3D & Widget 2D/3D Dinamis**: `explainer_arrow_3d`, `explainer_callout_pin`, `explainer_route_arc`, `explainer_chart_bars`, `explainer_check_badge`, `explainer_earth_globe`, `banner_2d`, `callout_3d` (billboard label), `counter_3d` (counter angka animasi), `flow_arrow_3d` (panah aliran chevron/dots/dashed), `pie_chart_3d` (diagram pie/donut animasi), serta primitif 3D & bentuk 2D.
- **Partikel & Efek Atmosfer**: `none`, `dust`, `rain`, `snow`, `sparks`, `confetti`, `bubbles`, `smoke`, Contact Shadow, DOF, dan Camera Shake.

### 3. AI Director, Storyboard Multi-Scene & Otomasi Studio Penuh
- **AI Director (`AiDirectorModal`)**: Mengendalikan seluruh **11 Workspace** dan toolbar studio baik melalui **Jalur A (`scriptCode`: `kx.*` / `obj.*` / `bpy.*`)** maupun **Jalur B (`AiScenePlan` JSON)** — mulai dari modeling/21 `meshOps`, sculpt, UV projection/pack/fit, texture paint, shader PBR/material presets, Geometry Nodes prosedural, Compositing look & post-processing, keyframe `cubicBezier`/material & motion presets, pencahayaan & partikel, hingga penempatan SFX (6 prosedural + 45 bundled), BGM auto-ducking, TTS voiceover otomatis, subtitle, `capture_png`, dan `open_video_export`. Dilengkapi terminal riwayat prompt (`↑`/`↓`, pencarian `Ctrl+R`).
- **Storyboard Multi-Scene (`StoryboardPanel`)**: Membuat naskah multi-scene Reels/Shorts dengan AI, generate 3D per scene, putar berurutan (`Putar Semua`), dan export gabungan 1 video dengan transisi (`none`, `fade_black`, `white_flash`, `slide_left`, `zoom_cut`).
- **Prompt AI Eksternal (`AiPromptModal`)**: Menghasilkan konteks proyek lengkap (`.kinetix3d.json`) atau panduan API Scripting (`kx.*`) untuk ditempel ke AI eksternal.

### 4. Audio, TTS, SFX & Subtitle
- **Voiceover TTS**: Edge Neural TTS (gratis unlimited), Gemini Flash / Flash Lite TTS, OpenAI TTS, dan ElevenLabs, plus **Batch TTS 1-klik** dari seluruh cue subtitle.
- **BGM & Auto-Ducking**: Musik latar prosedural (`generateProceduralBgm`) + auto-ducking otomatis saat voiceover aktif.
- **SFX Lengkap**: 6 SFX prosedural (`whoosh`, `pop`, `ding`, `tick`, `impact`, `swoosh`), 45+ SFX bundled (`public/sfx/`), pencarian SFX online Wikimedia Commons, dan import audio lokal/URL.
- **Subtitle & Safe-Zone**: Gaya `karaoke_bold`, `box_modern`, `classic_outline` dengan burn-in saat export video dan panduan area aman Reels/Shorts 9:16.

### 5. Pustaka, Plugin, Import & Export
- **21+ Sample Project** siap pakai di Home Screen & Project Modal.
- **Pustaka Aset Pribadi**: Simpan dan ekspor/impor aset lintas proyek (`.kinetix-asset.json`).
- **Sistem Plugin**: Tambah plugin aset komposit kustom via JSON atau JavaScript (`window.KinetixPluginAPI`).
- **Import / Export**:
  - Import 3D: `.glb`, `.gltf`, `.obj`, `.fbx`, `.stl`, `.svg`.
  - Export 3D: `.glb`, `.obj`, `.stl`.
  - Export Video: `.mp4` (via `mp4-muxer`) / `.webm` (24/30/60 FPS, 720p/1080p/Match Preview, dengan audio, burn-in subtitle, dan estimasi sisa waktu/ETA).
  - Project & Auto-Save: Simpan ke `localStorage`, Auto-Save berkala 45 detik, export/import `.kinetix3d.json` dan `.zip` multi-file (`projectZipBundle.ts`).

---

## Dokumentasi API & Menjalankan Secara Lokal

- **Referensi API Lengkap**: Lihat [docs/STUDIO_API_REFERENCE.md](docs/STUDIO_API_REFERENCE.md) untuk daftar lengkap API `kx.*`, `obj.*`, `bpy.*`, skema `AiScenePlan`, pemetaan seluruh toolbar 11 workspace, katalog aset/SFX/preset, dan endpoint REST backend.
- **Variabel Lingkungan (`.env`)**: `GEMINI_API_KEYS` (wajib untuk AI Director, Storyboard & Gemini TTS), serta opsional `OPENAI_API_KEY` dan `ELEVENLABS_API_KEY`. Edge Neural TTS dan seluruh fitur editor 3D bekerja langsung tanpa API key.
- **Perintah**: `npm install` → `npm run dev` (dev server port `3000`) atau `npm run build && npm start` (produksi).

