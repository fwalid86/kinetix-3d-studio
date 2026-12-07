# Roadmap Pengembangan — Kinetix 3D Studio

Dokumen ini merangkum fitur yang sudah selesai dibangun serta rencana pengembangan berikutnya untuk mendukung produksi animasi 3D **Facebook Reels & YouTube Shorts** (konten edukasi, storytelling, dan penjelasan peristiwa).

---

## Status Fitur yang Sudah Selesai

- [x] **AI Director & Script-to-3D**: Membuat proyek/scene baru atau menambah objek 3D/2D + keyframe animasi secara otomatis.
- [x] **Rotasi API Key Otomatis & Fallback Model**: Rotasi server-side untuk `GEMINI_API_KEYS` / `GEMINI_API_KEY_N` (serta OpenAI & ElevenLabs TTS) saat terkena limit `429` atau error otorisasi, plus fallback otomatis ke model cadangan.
- [x] **Multi-Provider Voiceover (TTS) & Audio Timeline**: Edge Neural TTS (gratis unlimited), Gemini TTS, OpenAI TTS, ElevenLabs TTS, serta upload audio lokal dengan sinkronisasi timeline.
- [x] **Subtitle Animasi & 9:16 Safe-Zone**: Gaya `karaoke_bold`, `box_modern`, dan `classic_outline` dengan auto-sync, burn-in saat export, dan panduan area aman Reels/Shorts.
- [x] **Aset Explainer 3D & Gestur Karakter**: 6 aset explainer 3D (panah, pin lokasi, rute melengkung, grafik batang, lencana centang, globe bumi) dan 8 gestur karakter (`idle`, `walk`, `run`, `wave`, `talk`, `point`, `celebrate`, `think`).
- [x] **Partikel 3D & Camera Shake**: Efek `dust`, `rain`, `snow`, `sparks`, `confetti` serta guncangan kamera sinematik deterministik.
- [x] **Multi-Scene Storyboard & Export Gabungan**: Generator storyboard AI, putar berurutan (`Putar Semua`), dan export gabungan 1 video MP4/WebM lengkap dengan audio, subtitle, dan transisi fade hitam antar-scene.
- [x] **Kontrol Kamera Sinema Interaktif**: Orbit/pan/zoom mouse dan navigasi keyboard (`WASD` / panah / `Q-E` + `Shift`) langsung saat mode Kamera Sinema aktif.
- [x] **Pustaka Aset Pribadi (`★ Pustaka`)**: Simpan, cari, pakai ulang, dan export/import (`.kinetix-asset.json`) objek 3D lintas proyek.
- [x] **Multi-Select Objek & Aksi Massal**: Pilih banyak objek (`Shift`/`Ctrl`+klik, checkbox Scene, `Ctrl+A`, `Esc`), transform bareng lewat 1 gizmo pusat, keyframe massal (`I` / Auto-Key), tampil/sembunyi, kunci, duplikat (`Ctrl+D`), gabung mesh, dan hapus (`Del`).

---

## Rencana Fitur Berikutnya (Prioritas)

### 1. Undo / Redo Scene Global (`Prioritas Tinggi` — ✅ Selesai)
**Tujuan:** Memperluas undo/redo (`Ctrl+Z` / `Ctrl+Y`) yang saat ini baru mencakup geometri mesh agar melindungi seluruh aktivitas editing scene.
- [x] Riwayat snapshot untuk transform objek (posisi, rotasi, skala) termasuk hasil multi-select.
- [x] Undo/redo untuk tambah, hapus, duplikat, ubah visibilitas/kunci, dan perubahan material (dengan cache objek 3D agar model AI/import/sculpt kembali utuh).
- [x] Undo/redo untuk perubahan properti & keyframe terkait plus tombol cepat di header.
- [x] Batas riwayat efisien (40 langkah) agar pemakaian memori tetap ringan.

### 2. Musik Latar (BGM) Auto-Ducking & Efek Suara (SFX) (`Prioritas Tinggi` — ✅ Selesai)
**Tujuan:** Membuat audio Reels/Shorts terasa lebih hidup dan seimbang tanpa perlu pindah ke aplikasi editor lain.
- [x] Penanda jenis klip audio di timeline: `Voiceover`, `BGM`, dan `SFX`.
- [x] Fitur **Auto-Ducking**: volume `BGM` otomatis mengecil halus (dengan *attack/release*) saat klip `Voiceover` aktif, baik di preview maupun saat export video.
- [x] Pustaka **SFX ringan bawaan** (*whoosh*, *pop*, *ding*, *tick*, *impact*, *swoosh*) yang dapat disisipkan 1 klik di posisi playhead (dibangkitkan secara prosedural via PCM WAV client-side tanpa aset eksternal berat).

### 3. Label Callout 3D (Billboard) & Counter Angka Animasi (`Prioritas Menengah-Tinggi` — ✅ Selesai)
**Tujuan:** Mempercepat pembuatan visual data, fakta unik, dan narasi sejarah di video vertikal 9:16.
- [x] Objek **Callout / Label 3D** berbasis tekstur kanvas tajam dengan opsi *Always Face Camera (Billboard)* dan panah penunjuk ke objek target.
- [x] Objek **Counter Angka Animasi** (nilai awal → nilai akhir, prefix/suffix seperti `Rp`, `%`, `jt`, tahun `1945 → 2026`, serta easing).
- [x] Dukungan render & export bersih (sinkron dengan waktu timeline `t`).

### 4. Group / Ungroup Hierarki Tanpa Gabung Mesh (`Prioritas Menengah` — ✅ Selesai)
**Tujuan:** Mengelompokkan beberapa objek untuk dianimasikan bersama tanpa menyatukan geometri atau merusak material masing-masing.
- [x] Aksi **Group** (`Ctrl+G`) dari multi-select untuk membuat node induk (`group`) di tab Scene.
- [x] Aksi **Ungroup** (`Ctrl+Shift+G`) untuk melepas anggota grup kembali ke posisi/rotasi/skala dunia masing-masing.
- [x] Dukungan expand/collapse hierarki di Scene Outliner serta simpan/muat proyek & storyboard.

### 5. Preset Hook & Template Reels 9:16 Siap Pakai (`Prioritas Menengah` — ✅ Selesai)
**Tujuan:** Memangkas waktu setup awal agar pengguna bisa langsung mengisi naskah dan merender.
- [x] Template **Timeline Sejarah** (jalur rute/marker tahun + kamera sweeping).
- [x] Template **3 Fakta Cepat** (presenter lip-sync + grafik batang + lencana + callout).
- [x] Template **Perbandingan Kiri-Kanan / Before-After** (panggung split + panah 3D + label).
- [x] Template **Zoom Peta / Globe** (globe 3D + pin lokasi + jalur lengkung + counter jarak).

### 6. Variasi Transisi Storyboard & Lip-Sync Sederhana (`Prioritas Opsional` — ✅ Selesai)
**Tujuan:** Meningkatkan dinamika potongan antar-scene dan ekspresi karakter narator.
- [x] Pilihan transisi antar-scene saat export gabungan storyboard: *Potong*, *Fade Hitam*, *Flash Putih*, *Geser Kiri*, dan *Zoom Cut*.
- [x] Pengaturan durasi transisi (`0.15s – 0.6s`).
- [x] **Lip-Sync / Head-Bob Otomatis**: amplitudo audio voiceover deterministik untuk menggerakkan kepala/rahang karakter `realistic_human` secara sinkron di preview dan export.

---

## Urutan Eksekusi Fase 1 (Semua Selesai ✅)

1. ~~**Tahap 4**: Undo/Redo Scene Global + Group/Ungroup Hierarki.~~ ✅
2. ~~**Tahap 5**: BGM Auto-Ducking + SFX Prosedural Bawaan.~~ ✅
3. ~~**Tahap 6**: Label Callout 3D (Billboard) + Counter Angka Animasi.~~ ✅
4. ~~**Tahap 7**: Preset Template Reels 9:16 + Variasi Transisi Storyboard & Lip-Sync Sederhana.~~ ✅

---

## Rencana Pengembangan Fase 2 (Tahap 8–11 — Semua Selesai ✅)

### 7. Stabilitas, Auto-Save Draft & Audit Undo/Redo (`Tahap 8` — ✅ Selesai)
**Tujuan:** Melindungi hasil kerja pengguna dan memastikan Undo/Redo memulihkan seluruh jenis aset tanpa error.
- [x] **Auto-Save Berkala & Recovery**: Simpan draft otomatis ke `localStorage` setiap 45 detik saat scene tidak kosong + tombol cepat pulihkan/abaikan draft (workspace awal tetap kosong).
- [x] **Audit Restore Undo/Redo**: Pulihkan properti spesifik lampu (`color`, `intensity`, `distance`, `angle`, `penumbra`, `castShadow`), kamera (`fov`, `cameraTarget`), serta amankan material non-PBR & widget bertekstur kanvas (`callout_3d`, `counter_3d`, `flow_arrow_3d`, `banner_2d`).

### 8. Animasi Lanjutan: Smooth Path, Material Keyframe & Partikel Baru (`Tahap 9` — ✅ Selesai)
**Tujuan:** Membuat gerakan objek, transisi warna/cahaya, dan efek atmosfer lebih hidup.
- [x] **Smooth Spline Motion Path (Catmull-Rom) untuk Semua Objek**: Toggle jalur lengkung halus pada objek dengan ≥ 3 keyframe + visualisasi garis kurva akurat di viewport.
- [x] **Keyframing Warna, Opacity & Emissive**: Interpolasi halus `color`, `opacity`, dan `emissiveIntensity` antar keyframe saat preview, scrub, dan export video.
- [x] **Preset Partikel 3D Baru**: Tambah preset `bubbles` (gelembung air naik) dan `smoke` (asap/uap lembut).

### 9. Widget Explainer Flow Arrow & Batch TTS Subtitle (`Tahap 10` — ✅ Selesai)
**Tujuan:** Mempercepat pembuatan explainer edukasi (aliran air/listrik/data) dan narasi suara otomatis.
- [x] **Animated Flow Arrow (`flow_arrow_3d`)**: Panah/garis alur 3D dengan animasi chevron/titik/putus-putus mengalir deterministik mengikuti waktu timeline `t` (bisa atur panjang, tebal, warna, kecepatan, dan gaya di Inspector).
- [x] **Batch TTS dari Semua Subtitle (1-Klik)**: Generate voiceover TTS otomatis untuk seluruh cue subtitle dan menempatkan setiap klip tepat di waktu mulai (`startTime`) cue-nya.

### 10. Upgrade Timeline, Script Editor & Export ETA (`Tahap 11` — ✅ Selesai)
**Tujuan:** Meningkatkan produktivitas editing animasi dan penulisan script.
- [x] **Timeline Zoom, Snap & Copy/Paste Keyframe**: Kontrol zoom timeline (`1x–3x`), snap ke grid/cue subtitle, dan salin/tempel keyframe ke posisi playhead.
- [x] **Script Editor Pro**: Tambah API `kx.addFlowArrow`, `kx.setSubtitles`, keyframe material (`color`/`opacity`/`emissiveIntensity`), `smoothPath`, + highlight baris error otomatis saat eksekusi gagal.
- [x] **Estimasi Sisa Waktu Export (ETA)**: Tampilkan perkiraan sisa durasi render saat export video offline.

---

## Rencana Pengembangan Fase 3 (Tahap 12 — ✅ Selesai)

### 11. Graph Editor, Multi-Keyframe, Autocomplete & Contact Shadow/DOF (`Tahap 12` — ✅ Selesai)
**Tujuan:** Memberikan kontrol animasi, scripting, dan kualitas visual setara studio pro.
- [x] **Graph Editor Visual (Cubic-Bezier Kustom)**: Editor SVG interaktif dengan 2 titik kontrol (*handle*) yang bisa diseret (mendukung *overshoot/anticipation*) + preset cepat (`Snap`, `Back Out`, `Smooth`, `Slow Start`).
- [x] **Multi-Select & Drag Banyak Keyframe di Timeline**: Pilih banyak keyframe (`Shift`/`Ctrl`+klik), geser bersamaan dengan snap, ubah easing/hapus massal, serta salin/tempel grup keyframe.
- [x] **Popup Autocomplete Script Editor**: Saran otomatis saat mengetik `kx.` / `kinetix.` / `bpy.` lengkap dengan navigasi keyboard (`↑`/`↓`, `Enter`/`Tab`, `Esc`).
- [x] **Contact Shadow & Cinematic Soft Focus (DOF)**: Bayangan kontak radial lembut di bawah panggung/objek + opsi *Depth of Field / Vignette* sinematik ringan (aman di software WebGL & tersinkron saat export).

---

## Rencana Pengembangan Fase 4 (Workspace Pro Ala Blender & Ekosistem Aset — ✅ Selesai)

### 12. 11 Workspace ala Blender & Node Editor (`Tahap 13` — ✅ Selesai)
- [x] **Workspace Bar & Context Toolbar**: 11 tab ruang kerja khusus (`Layout`, `Modeling`, `Sculpting`, `UV Editing`, `Texture Paint`, `Shading`, `Animation`, `Rendering`, `Compositing`, `Geometry Nodes`, `Scripting`) dengan toolbar kontekstual otomatis.
- [x] **UV Editor & Texture Paint**: Proyeksi UV (`Planar`, `Box`, `Cylindrical`, `Spherical`), `Pack Islands`, `Fit 0..1`, serta kuas lukis tekstur langsung di mesh 3D maupun kanvas UV 2D (+ export PNG).
- [x] **Shading Node Editor & Compositor Nodes**: Panel node material PBR lengkap + post-processing (`Bloom`, `Exposure`, `Contrast`, `Saturation`, `Temperature`, `Vignette`, `DOF`) lengkap dengan preset look.
- [x] **Geometry Nodes Prosedural**: Generator non-destruktif berbasis node (`Subdivide`, `Noise`, `Twist`, `Taper`, `Bend`, `Radial Array`, `Solidify`, `Smooth`).
- [x] **Rendering Workspace**: Pratinjau render studio terintegrasi, kontrol pencahayaan matahari/key/rim/fog, serta download PNG & export video.

### 13. Explainer Data Lanjutan, Akurasi Spasial `Box3` & Paket Aset Bundled (`Tahap 14` — ✅ Selesai)
- [x] **Diagram Lingkar 3D (`pie_chart_3d` / `kx.addPieChart`)**: Widget pie/donut animasi yang menggambar dan menyorot setiap segmen statistik secara bergantian.
- [x] **Mesin Penempatan Spasial Presisi (`spatialPlacement.ts`)**: Kalkulasi `Box3` dunia (`placeOnFloor`, `placeOnTopOf`, `placeNextTo`, `relativePlacement`, `worldBounds`) untuk AI Director dan Scripting API.
- [x] **Paket Aset GLB & 45+ SFX Bundled**: 9 model GLB siap pakai (`littlest_tokyo.glb`, `virtual_city.glb`, aset alam fotogrametri + Draco decoder) dan 45+ SFX bawaan (`ui`, `action`, `scifi`, `reaction`, `foley`), plus dukungan bundel proyek `.zip`.



