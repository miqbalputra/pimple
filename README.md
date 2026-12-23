# Pimple Popper: Ultra-Realistic

Game simulasi ekstraksi jerawat berbasis web dengan fisika sebum elastis, sistem scoring combo, dan progresifitas pemain. Dibangun dengan **Vite + TypeScript + Canvas 2D** — tanpa aset eksternal, semua visual dan audio di-generate secara procedural.

## Fitur

### Gameplay
- **Press & Hold Extraction** — tekan dan tahan pada jerawat; jarak kursor ke pusat jerawat mengontrol tekanan (lebih dekat = lebih keras)
- **Sweet Spot Pressure** — jaga tekanan di zona hijau agar sebum terus keluar; terlalu keras = kulit rusak & berdarah, terlalu pelan = ekstraksi terhenti
- **Pressure Drift** — tekanan berfluktuasi perlahan (skala dengan resistansi jerawat), memaksa koreksi aktif
- **Verlet Rope Physics** — strand sebum disimulasikan dengan Verlet integration: melengkung, bergoyang, terpengaruh gravitasi
- **Combo Multiplier** — hingga x5 untuk tekanan stabil berkelanjutan
- **Intact Root Bonus** — +50% jika akar jerawat terangkat utuh
- **Rupture & Damage System** — lepas tekanan terlalu awal = sebum putus (poin ×0.5); over-squeeze = damage (poin ×0.25 + penalti)
- **Multi-touch Pinch** — dua jari untuk menjepit di mobile

### 5 Jenis Jerawat (data-driven)
| Tipe | Rarity | Kesulitan | Poin/mm | Karakteristik |
|------|--------|-----------|---------|---------------|
| Blackhead | Common | Mudah | 10 | Sumbatan silinder padat kuning-hitam |
| Whitehead | Common | Mudah | 15 | Cairan krem, pop cepat |
| Pustule | Uncommon | Sedang | 25 | Nanah kuning + gumpalan lemak |
| Cystic | Rare | Sulit | 50 | Ribbon berlapis sangat panjang |
| Dilated Pore of Winer | Legendary | Boss | 100 | "Cacing" raksasa, jackpot |

Semua parameter (warna, viskositas, sweet spot, kecepatan, suara, poin) dikonfigurasi di `src/config/pimpleTypes.ts` — menambah jenis baru cukup dengan menambah entry data.

### Realisme
- **Animasi tangan procedural**: tangan masuk dari pojok layar, mengambil alat (efek *grab flourish*), menusuk/menjepit jerawat dengan animasi *poke*, lalu memeras secara ritmis saat sebum keluar; tangan mengikuti input dengan smoothing + tremor alami dan retract saat selesai. Setiap alat (pinset, jarum, loop, pro extractor, jari) punya pose genggaman berbeda
- **Tekstur kulit procedural**: multi-octave value noise, ribuan pori berkelompok organik, garis dermatoglyphic, vellus hair, specular sheen — di-pre-render ke offscreen canvas
- **Shading jerawat spherical** dengan subsurface-scattering feel, peradangan irregular multi-lobe, specular highlight
- **Strand sebum glossy** dengan warna berlapis per tipe, bayangan, dan tip bulbous
- **Efek dinamis**: blanching saat ditekan, garis tegangan, kemerahan berdenyut saat damage, bercak darah, crater yang sembuh perlahan
- **Audio ASMR procedural** (Web Audio API): pop, squelch berkelanjutan dengan LFO, chime sukses, thud damage — tanpa file audio
- **Haptic feedback** mobile via `navigator.vibrate()`

### Progresi
- **5 alat ekstraksi** di toko: Jari, Pinset Presisi, Loop Extractor, Jarum Steril, Pro Extractor X — masing-masing mengubah sweet spot, kecepatan, dan resistansi damage
- **Level pemain** (membuka tipe jerawat baru), **koin**, **high score**
- **14 achievements**, **koleksi jerawat** dengan statistik
- **Save otomatis** ke localStorage

## Menjalankan

```bash
npm install
npm run dev      # development server
npm run build    # production build ke dist/
npm run preview  # preview production build
```

## Arsitektur

```
src/
├── config/          # Data-driven configuration
│   ├── pimpleTypes.ts   # 5 tipe jerawat: visual, fisika, scoring, audio
│   └── tools.ts         # 5 alat ekstraksi
├── engine/          # Game engine (terpisah dari UI)
│   ├── GameEngine.ts    # Core loop, pressure dynamics, state machine
│   ├── Renderer.ts      # Canvas rendering: kulit, jerawat, sebum, damage
│   ├── HandRenderer.ts  # Animasi tangan + alat (enter/grab/poke/squeeze/retract)
│   ├── Physics.ts       # Verlet rope untuk strand sebum
│   └── InputHandler.ts  # Mouse + multi-touch input
├── audio/
│   └── AudioEngine.ts   # Web Audio API synthesis + haptic
├── game/
│   ├── Pimple.ts        # Entitas jerawat & state machine
│   ├── ScoringSystem.ts # Combo, bonus, penalti, rating
│   └── SaveManager.ts   # localStorage persistence & achievements
├── ui/
│   └── UIManager.ts     # HUD, screens, shop, koleksi
├── main.ts              # Entry point (wiring)
└── style.css
```

Engine berkomunikasi dengan UI melalui callback (`GameCallbacks`) — logika simulasi terpisah dari komponen UI sesuai prinsip Event Bus / State Bridge.

## Kontrol

| Platform | Aksi |
|----------|------|
| Desktop | Klik & tahan dekat jerawat; gerakkan mouse lebih dekat/jauh untuk mengatur tekanan |
| Mobile | Satu jari tekan-tahan, atau dua jari pinch untuk tekanan ekstra |

**Tips**: Jaga tekanan di zona hijau pada pressure bar. Perhatikan drift — koreksi posisi mouse secara aktif. Lepas tekanan hanya setelah ekstraksi selesai.
