# Status SPJAN

Catatan hidup untuk melanjutkan pekerjaan tanpa mengulang berpikir. Diperbarui di akhir setiap pekerjaan bermakna.
Terakhir diperbarui: 2026-12-03 (simpan rincian galat validasi ekstraksi di database).

## Rincian teknis galat ekstraksi di database (2026-12-03, belum di-commit)

- **Masalah**: saat hasil model AI ditolak validasi (`HASIL_TIDAK_VALID`), sebab sebenarnya (isu Zod atau JSON tidak terurai) dibuang dan hanya pesan umum yang tersimpan di `ekstraksi.galat`.
- **Perbaikan**:
  - Migrasi `1791126000038_ekstraksi_galat_rinci.sql`: menambah kolom `ekstraksi.galat_rinci text null`.
  - `AiGalat` (`apps/api/src/ai/klien.ts`): menambah properti opsional `readonly rinci?: string`.
  - `ringkasGalatValidasi` (`apps/api/src/ai/skema.ts`): merangkum `ZodError` sebagai `<path>: <code> (<message>)` (maks. 10 isu, maks. 500 karakter; isu `custom` hanya `<path>: custom` tanpa `message` agar nilai input tidak pernah bocor), `SyntaxError` sebagai `"JSON tidak terurai"`, dan galat lain sebagai nama kelas/tipe saja.
  - Semua ekstraktor (`st.ts`, `tiket.ts`, `hotel.ts`, `transport.ts`, `undangan.ts`, `klasifikasi.ts`): menyimpan ringkasan dari percobaan terakhir yang gagal dan meneruskannya sebagai `rinci` saat melempar `HASIL_TIDAK_VALID` (pesan pengguna dan prompt coba ulang tetap).
  - `worker.ts`: menyimpan `galat_rinci` saat gagal/antre ulang dan mengosongkannya saat selesai. Rincian tidak ikut ke log konsol dan tidak diekspos ke API berkas.
  - `ai/openai.ts` & `ai/ollama.ts` (respons 200 tidak terbaca): mengisi `rinci` dengan sebab teknis aman (`badan respons bukan JSON`, `choices kosong`, `error=<code>` tanpa `message`, `content bertipe <tipe>` beserta `finish_reason`/`done_reason` bila ada) tanpa membocorkan pesan penyedia atau isi jawaban.
  - `ai/openai.ts` & `ai/ollama.ts` (jawaban terpotong): bila `finish_reason === "length"` (OpenAI) atau `done_reason === "length"` (Ollama) pada permintaan berskema JSON, klien mencatat pemakaian token serta log `[ai]` lalu melempar `AiGalat("HASIL_TIDAK_VALID", "Jawaban model terpotong karena terlalu panjang.", ...)` sebelum ekstraktor mencoba ulang; `HASIL_TIDAK_VALID` tidak diulang worker dan dipetakan ke 422 di rute `ekstrak-undangan`.
- **Pemeriksaan privasi skema `@spjan/shared`**: skema ekstraksi (`st-ekstraksi.ts`, `hotel-ekstraksi.ts`, `transport-ekstraksi.ts`, `undangan-ekstraksi.ts`, `berkas.ts`, `perlu-dicek.ts`) tidak memakai `.refine`/`.superRefine` dan hanya memiliki pesan statis (`"Format YYYY-MM-DD"`). Sebagai pengaman tambahan, isu `custom` selalu membuang `message`.
- **Cara membaca rincian di database**:
  `select berkas_id, kode_galat, galat_rinci from ekstraksi where status = 'gagal' order by id desc limit 20;`

## Batas jumlah pelaksana ST dinaikkan ke 100 (2026-12-03, belum di-commit)

- **Masalah**: ekstraksi AI atas Surat Tugas berisi 32 pelaksana di produksi gagal dengan `HASIL_TIDAK_VALID` setelah menunggu ~65 detik (karena kode mencoba ulang sekali dengan hasil sama).
- **Penyebab**: model membaca 32 pelaksana dengan benar, tetapi skema Zod membatasi `pelaksana` maksimal 30 item (`HasilEkstraksiStSchema` di `packages/shared/src/st-ekstraksi.ts` dan `SuratTugasPayloadSchema` di `packages/shared/src/schemas.ts`), serta `instansiBagian` di `packages/shared/src/laporan.ts` (`.max(30)`) dan potongan daftar nama pelaksana ke AI pembaca tiket di `apps/api/src/ekstraksi/tiket.ts` (`.slice(0, 60)`).
- **Perbaikan**: mengekspor konstanta bersama `MAKS_PELAKSANA = 100` dari `@spjan/shared` (`packages/shared/src/schemas.ts`) dan memakainya pada `SuratTugasPayloadSchema`, `HasilEkstraksiStSchema`, `instansiBagian` pada bagian petugas laporan (`packages/shared/src/laporan.ts`), serta potongan daftar pelaksana pada `ekstrakTiket` (`apps/api/src/ekstraksi/tiket.ts`). Menambah tes unit untuk 32 pelaksana dan penolakan 101 pelaksana.
- **Berkas diubah**: `packages/shared/src/schemas.ts`, `packages/shared/src/st-ekstraksi.ts`, `packages/shared/src/laporan.ts`, `apps/api/src/ekstraksi/tiket.ts`, `packages/shared/src/schemas.test.ts`, `packages/shared/src/st-ekstraksi.test.ts`, `apps/api/src/ekstraksi/st.test.ts`, `docs/STATUS.md`.

## Penyedia AI bawaan ke OpenRouter (2026-12-03, belum di-commit)

- Perubahan: penyedia AI bawaan diganti dari Qwen DashScope (Alibaba Model Studio) ke portal OpenRouter (`https://openrouter.ai/api/v1`, format OpenAI-compatible); Qwen tetap didukung untuk kompatibilitas lama dan Ollama tetap menjadi cadangan bila tidak ada API key.
- Env baru (`apps/api/src/config.ts`, `docker-compose.dokploy.yml`): `OPENROUTER_API_KEY` (string kosong diperlakukan `undefined`) dan `OPENROUTER_URL` (bawaan `https://openrouter.ai/api/v1`). Prioritas `LLM_URL_BAWAAN`: `OPENROUTER_URL` bila `OPENROUTER_API_KEY` ada → `QWEN_URL` bila `QWEN_API_KEY`/`DASHSCOPE_API_KEY` ada → `OLLAMA_URL`.
- Klien AI (`ai/pilih.ts`, `ai/openai.ts`): memilih API key sesuai `baseUrl` (`openrouter.ai` memakai `OPENROUTER_API_KEY`, selain itu key Qwen), mengirim header `HTTP-Referer` (`FRONTEND_ORIGIN`) dan `X-Title: SPJAN` saat ke OpenRouter, membedakan pesan galat 401/403/"belum diatur" antara OpenRouter dan Qwen/Model Studio, menambahkan penanganan 402 (saldo kredit OpenRouter habis), dan tetap menyamarkan key (termasuk pola `sk-or-...`).
- Migrasi `1791126000037_model_ai_openrouter.sql`: mengganti model bawaan hanya bila masih nilai Qwen lama (`model_teks`: `qwen-plus` → `qwen/qwen-plus`; `model_gambar`: `qwen3-vl-plus` → `qwen/qwen3-vl-235b-a22b-instruct`). Keduanya terverifikasi di `/api/v1/models` OpenRouter mendukung `response_format` dan (untuk model gambar) input gambar.
- Antarmuka & dokumentasi: `apps/web/src/components/model-ai-card.tsx` (hint, placeholder, deskripsi) dan `docs/deploy.md` diperbarui.
- Risiko deploy: migrasi `1791126000037` mengganti nama model ke format OpenRouter tanpa melihat key yang ada. Bila produksi hanya punya `QWEN_API_KEY`, pembacaan dokumen gagal; isi `OPENROUTER_API_KEY` di Dokploy sebelum deploy.
- Risiko: isi dokumen yang diekstrak/diuji dikirim ke OpenRouter lalu diteruskan ke penyedia model hilir yang dipilih (atau ke Ollama jika dipakai sebagai cadangan).

## Format SPJ APBN dan FOLU (2026-11-25)

- Fitur: setiap SPJ punya format `APBN` (format lama, bawaan) atau `FOLU`. Dipilih di editor, tab Data, kartu Anggaran ("Format SPJ"); berlaku untuk ketiga pintu masuk (Isi manual, Buat dari ST, Naskah ST → SPJ) karena semuanya mendarat di editor. Daftar SPJ menandai baris FOLU (dan "FOLU" bisa dicari).
- Acuan FOLU: berkas Excel pengguna "Copy of SPJ Ade.xlsx" (sheet Rincian, SPD lembar depan, Kwitansi Penutup; tidak disimpan di repo). Logo FOLU diambil dari berkas itu (`pdf/logo-folu.ts`). PDF contoh FOLU (`npm run pdf:contoh -w web`, berkas `folu.pdf`) memakai data Excel dengan nama fiktif; totalnya Rp11.154.000, sama dengan Excel.
- Data: migrasi `1791126000036`: `surat_tugas.format` (default APBN, check), `surat_tugas.nama_akun`, dan `pengaturan.folu_*` (kode/nama akun bawaan, Pemegang Dana Operasional, PPK FOLU, Koordinator Teknis). Kolom Pengaturan baru di kartu "Format FOLU".
- Perbedaan dokumen FOLU vs APBN: tanpa SPTB dan DPR; SPD berkop FOLU Net Sink 2030 (bukan kop Kemenhut), mata anggaran = kode + nama akun, butir 10 kosong; Rincian berurutan Uang Harian, Transportasi, Penginapan, dibayar "Pemegang Dana Operasional" (bukan Bendahara Pengeluaran Pembantu), tanda tangan "Yang bepergian", keterangan kosong = "Bukti Terlampir"; Kuitansi dengan kotak TA/Nomor Bukti/Kode Akun/Nama Akun, "Lunas Dibayar Tanggal" oleh Pemegang Dana Operasional, pemeriksa "Koordinator Teknis". Tempat tanda tangan Rincian/Kuitansi FOLU = kota kedudukan pelaksana (contoh Excel: Pekanbaru); SPD tetap dikeluarkan di kota satker.
- Keputusan (asumsi, perlu dikonfirmasi pengguna): PPK FOLU kosong = PPK Pengaturan, Koordinator Teknis kosong = PPK FOLU (di Excel ketiganya orang yang sama); penandatangan FOLU hanya dari Pengaturan (tidak bisa diganti per SPJ, kartu "Pejabat yang Bertanggung Jawab" disembunyikan untuk FOLU); "Lembar ke" dibiarkan kosong seperti APBN (Excel mengisi 1); DPR tidak dicetak untuk FOLU walau ada pengeluaran riil; mengganti format mengganti kode akun hanya bila masih bawaan.
- Kode: `pdf/folu/{spd,rincian,kuitansi,umum}.tsx`, `pdf/folu/teks.ts`, `pdf/format.ts` (`DOKUMEN_FORMAT`), helper SPD dipindah ke `pdf/spd-teks.ts`; `gantiFormatSt` di `lib/st-editor.ts`; `PelaksanaHasil.uraianKegiatan` (shared) untuk "Untuk Pembayaran" FOLU.
- Verifikasi: build, lint, tes (api 230, web 76, shared 254) lolos; PDF APBN (12 halaman, tidak berubah) dan FOLU (3 halaman) dirender dan dilihat. Belum diperiksa di peramban (tanpa otomasi Chrome).

## Pesan galat 401/403 klien Qwen (2026-11-23, belum di-commit)

- Masalah: unggah ST di "Buat dari ST" gagal dengan "qwen-plus: API key ditolak (403). Periksa QWEN_API_KEY". Key sudah terisi (kalau kosong pesannya "belum diatur"); DashScope menjawab 401 `invalid_api_key` untuk key palsu, jadi 403 berarti key dikenali tetapi akses ke model ditolak (izin model, kuota gratis, wilayah). Penyebab pastinya hanya terlihat di badan respons, yang dulu dibuang.
- `ai/openai.ts`: 401 dan 403 kini dibedakan dan memuat `error.code` dan `error.message` dari layanan (maks. 160 karakter; key yang dikirim dan pola `sk-...` disamarkan). 403 tidak lagi menyuruh mengganti key. Kode galat tetap `KUNCI_DITOLAK` (tidak diulang worker). Empat tes baru di `ai/openai.test.ts`.
- Belum selesai: penyebab 403 di akun Model Studio produksi belum diketahui (menunggu badan respons dari curl dengan key asli). Perubahan kode baru terasa setelah deploy.

## RAB perjalanan dinas, halaman `/rab` (2026-11-23, belum di-commit)

- Fitur: menu "RAB Perjalanan Dinas". Form (satu atau lebih pelaksana dari pegawai aktif, provinsi/kota tujuan, tanggal berangkat/pulang, tarif tiket PP dan hotel opsional) dengan pratinjau PDF A4 landscape langsung dan tombol Unduh PDF. Tidak disimpan di server: tanpa tabel, migrasi, atau rute API baru. Spesifikasi `docs/superpowers/specs/2026-11-23-rab-design.md`, rencana `docs/superpowers/plans/2026-11-23-rab-perjalanan-dinas.md`, arah visual `DESIGN.md` (observed).
- Kode: `packages/shared/src/rab.ts` (`susunRab`, `galatRabForm`, `acuanTarifRab`; tes emas Riandi ke Kepri 25-27 November 2026 = Rp6.603.000), `apps/web/src/pdf/rab.tsx` (satu halaman per pelaksana + halaman rekapitulasi bila lebih dari satu), `pages/rab.tsx`, `components/rab/form-rab.tsx`, `lib/use-tunda.ts`. `scripts/render-rab.tsx` membuat PDF contoh (`--rombongan` untuk tiga pelaksana).
- Keputusan: tiket PP dibagi dua (pergi dibulatkan ke atas), taksi PP, malam = hari - 1, kelas tiket dan kolom hotel menurut `statusKonfigurasi`; kota kedudukan dari Pengaturan (bukan Jakarta tetap); tarif tiket/hotel manual berlaku untuk semua pelaksana; render pratinjau ditunda 400 ms dan Unduh nonaktif sampai PDF isian terbaru selesai; total estimasi tampil di bar aksi hanya di bawah `lg`.
- Risiko dan belum diputuskan: uang representasi (Eselon I/II) tidak masuk RAB (`dinasJabatan` tidak diisi); kelas tiket per status belum diverifikasi terhadap PMK; tiket memakai pagu, harga riil mengikuti bukti pembelian; placeholder tarif memakai pelaksana pertama saja saat status campuran; "Unduh PDF" nonaktif tanpa alasan di dekat tombolnya (alasan ada di panel pratinjau); galat render pratinjau tanpa "Coba lagi" (komponen `PdfPreview` bersama).
- Verifikasi: build, lint, tes (api 224, web 72, shared 254) lolos; PDF contoh dirender (1 halaman tunggal, 4 halaman rombongan) dan dilihat. Belum diperiksa di peramban (tanpa otomasi Chrome): tata letak 390 px dan fokus cincin di kolom form.

## Optimalisasi performa dan ketahanan server (2026-11-12, belum di-commit)

- Keluhan: semua halaman terasa berat, server pernah hang. Server cepat (rata-rata 15 ms), gzip dan cache Cloudflare aktif; log sebelum deploy hilang sehingga penyebab hang tidak terbukti.
- API: `pool.on("error")` (koneksi idle putus sebelumnya bisa mematikan proses), `keepAlive`, `statement_timeout` 30 dtk dan `idle_in_transaction_session_timeout` 60 dtk (pool aplikasi saja; migrasi memakai koneksi sendiri), `withTransaction` membuang klien bila rollback gagal, `scrypt` asinkron (hash lama tetap cocok, `crypto.test.ts`), `unhandledRejection` dicatat, `uncaughtException` dicatat lalu exit(1).
- Web: semua halaman `lazy()` (index 1.366 → 370 kB; Tiptap hanya di chunk `st-editor`), `ErrorBoundary` di sekitar `<Outlet />` (`kunciReset` = pathname, bukan `key`, agar simpan naskah baru tidak me-mount ulang), Google Fonts dihapus (Figtree lokal). Editor SPJ: tab Data/Pelaksana/Laporan dipasang saat pertama dibuka lalu tetap terpasang; Bukti selalu terpasang (efek penyegar usulan). `memo` pada BuktiPanel, FotoDokumentasiPanel, LaporanEditor, TabPelaksanaSt dengan callback stabil (usulan membaca `st` lewat ref).
- Sisa: `hasil.pelaksana` berubah tiap ketikan sehingga tab Pelaksana yang pernah dibuka tetap ikut render; invalidasi `['st']` masih luas; rute `ekstrak-undangan` tanpa batas konkurensi.

## Validasi dan penjaga perubahan editor naskah ST (2026-11-11, belum di-commit)

- `st-naskah-editor.tsx` mengikuti pola editor SPJ: validasi `NaskahStPayloadSchema` (langsung setelah percobaan simpan pertama gagal), galat di tiap isian, ringkasan di `BannerGalatSimpan`, galat server di banner (bukan toast), `usePenjagaPerubahan` + `DialogTinggalkanHalaman`, deskripsi header sesuai keadaan, tombol Simpan nonaktif tanpa perubahan. "Lanjutkan ke SPJ" ditolak bila ada perubahan belum disimpan (SPJ dibuat dari naskah tersimpan).
- Pesan galat naskah dibuat lokal (`pesanIsuNaskah`/`petaGalatNaskah`, berbahasa Indonesia untuk teks/angka/daftar), karena `pesanValidasi`/`petaGalat` bersama belum punya label naskah dan meneruskan teks bawaan zod (Inggris) untuk batas panjang. Editor SPJ masih punya kekurangan yang sama untuk galat panjang teks.
- Penamaan (keputusan pengguna): modul naskah = "Naskah Surat Tugas" (menu = judul), data perjalanan dinas = "SPJ" di semua teks antarmuka (daftar, editor, toast, dialog, tempat sampah, log audit, pengguna). "Surat tugas"/"ST" tetap untuk surat aslinya (nomor, tanggal, PDF ST, tahap "Data surat tugas", bagian laporan). Pesan galat API (mis. `izin.ts` BUKAN_PEMILIK "Surat tugas ini dibuat oleh...") belum diganti.
- Pencarian daftar naskah: nomor (kecuali SRIKANDI, yang masih `${nomor_naskah}`), maksud, lokasi, pembuat, mode srikandi/manual. Nama pelaksana belum bisa dicari: `NaskahStRingkasDto` hanya membawa `jumlahPelaksana`.
- Tersisa dari tinjauan UI: alur naskah ST → SPJ (tiga pintu masuk), warna mentah, ukuran judul bagian.

## Pembagian tiket rombongan (2026-11-11)

- Masalah yang ditemukan di data nyata: satu booking diunggah sekali per penumpang, sehingga biaya tiket dobel; total yang dibaca model kadang hanya harga pergi; penumpang pulang bisa berbeda dari penumpang pergi.
- `petakanTransportKeUsulan`: berkas dengan kode booking, penumpang, dan jadwal sama = salinan (dihitung dari satu berkas wakil, sebaiknya yang harga per arahnya lengkap; `salinanBookingTiket` untuk keterangan di panel bukti). Total = jumlah harga per arah bila lebih besar dari `tarif`. Satu arah per booking dihitung sekali per orang lintas berkas.
- `segmen[].penumpangArah` (opsional, isian rusak diabaikan): bila ada dan harga tiap arah tertera, harga arah dibagi ke penumpang arah itu saja. Prompt tiket meminta total semua arah, harga per arah, dan penumpangArah. Hasil baca lama perlu "Ulangi pembacaan" agar penumpangArah terisi.
- Data ST yang sudah tersimpan tidak diubah; biaya tiket dobel perlu dirapikan manual.
- `rincianPenumpang` (opsional; isian rusak diabaikan): AI membaca dan memperkirakan jatah tiap penumpang per arah (`dasar`: tertera/dibagi_rata/perkiraan) dan memilih nama pelaksana dari daftar pelaksana ST yang dikirim worker (`namaPelaksana`). Bila ada, dipakai apa adanya dan didahulukan atas pembagian kode; kode hanya memeriksa (jumlah vs total tiket, perkiraan = "Perlu dicek", satu arah per orang per booking sekali). Nama pelaksana ST kini ikut terkirim ke penyedia model.
- Baca ulang berkas yang sudah selesai: tombol ulangi di panel bukti kini juga untuk status selesai. `EkstraksiDto.bacaUlang` (ada ekstraksi selesai sebelumnya) dibawa ke item usulan; usulan baca ulang tidak diterapkan otomatis (`sinkronkanSemuaUsulanOtomatis` dan efek di `st-editor.tsx`), hanya manual.

## Tarif uang harian manual (2026-11-11)

- `etape.uangHarianTarif` (migrasi `1791126000034`, null = SBM). `hitungSpj` memakai tarif manual untuk uang harian penuh dan 60% (fullboard tetap SBM; tambahan lain lewat tabel manual). Melebihi SBM = peringatan `UANG_HARIAN_MELEBIHI_SBM`, tidak diblokir. Provinsi tanpa SBM tetap dihitung bila tarif manual diisi.
- UI: isian "Tarif per hari" di blok uang harian per tujuan (placeholder = SBM, tanda Otomatis/Diubah manual, "Kembalikan ke SBM"). Mengubah centang dalam kota > 8 jam mengosongkan tarif manual dan tarif lain.
- `etape.uangHarianTarifLain` (jsonb, migrasi `1791126000035`): kartu "Tarif lain" bertanggal di blok uang harian; tanggal lain memakai tarif utama (manual/SBM). Kartu pertama yang memuat tanggal menang. Satu tarif = satu baris rincian; hari 60% = 60% dari tarif kartunya; status per hari tetap didahulukan. Peringatan menunjuk isian lewat `lib/periksa.ts` (`-uang-harian`).

## Model AI ke Qwen Singapura (2026-11-10)

- Klien baru `ai/openai.ts` (format OpenAI `chat/completions`, header Bearer). `ai/pilih.ts` memilih klien dari alamat: berakhiran `/vN` atau memuat `compatible-mode` = OpenAI, selain itu Ollama.
- Env `QWEN_API_KEY` (atau `DASHSCOPE_API_KEY`) dan `QWEN_URL` (bawaan `https://dashscope-intl.aliyuncs.com/compatible-mode/v1`). Bila ada key, alamat bawaan memakai Qwen; tanpa key tetap `OLLAMA_URL`.
- Migrasi `1791126000031`: `llm_url` dikosongkan, `model_teks = qwen-plus`, `model_gambar = qwen-vl-max`. Bisa diganti di Pengaturan > Model AI.
- Migrasi `1791126000032`: model gambar `qwen3-vl-plus` (bila masih `qwen-vl-max`). Permintaan ke DashScope mengirim `enable_thinking: false` (JSON hanya didukung tanpa mode berpikir).
- Belum pasti: dokumentasi menyebut `max_tokens` sebaiknya tidak diisi saat JSON aktif; bila jawaban terpotong/ditolak, hapus `max_tokens`.
- Foto unggahan (JPG/PNG/WebP) dikirim ke model sebagai salinan JPEG q85, sisi terpanjang 2000 px (`kecilkanFoto`, sharp); berkas asli tidak diubah.
- Kode galat baru `KUNCI_DITOLAK` (401/403/key kosong, tidak diulang) dan `BATAS_PERMINTAAN` (429, diulang sekali oleh worker).
- Pemakaian token per pekerjaan ekstraksi (migrasi `1791126000033`: `token_masuk`, `token_keluar`, `jumlah_panggilan`), dijumlahkan lintas klasifikasi, ekstraksi, dan coba ulang, termasuk yang gagal. Kartu "Pemakaian model AI" di Pengaturan (`GET /api/model-ai/pemakaian`, admin), 12 bulan per model, tanpa rupiah. Naskah ST dengan AI belum tercatat.
- `perluDicek` (opsional, isian rusak diabaikan) di skema ST/hotel/tiket/transport/undangan: kolom yang ditebak/buram menurut model, plus etape ST yang disalin sistem. Ditampilkan sebagai baris di daftar `peringatan` usulan yang sudah ada (`pesanPerluDicek`). Undangan belum punya tampilan peringatan.
- Kuitansi hotel salinan (berkas lain dengan hotel dan tarif sama yang malamnya sudah tercakup kartu kuitansi; di luar tanggal perjalanan: jumlah malam sama) tidak dibuatkan kartu baru (`salinanKuitansi` di `lib/st-editor.ts`); usulannya tetap ditandai diterapkan. Kartu kembar lama tidak dibersihkan otomatis.
- Unggah ulang berkas identik yang pembacaan terakhirnya gagal = masuk antrean lagi; Buat dari ST punya tombol "Ulangi pembacaan".
- Skema JSON disisipkan ke prompt dan diminta `response_format: json_object` (tidak semua model Qwen mendukung `json_schema`).
- Belum dicoba dengan key asli: setelah deploy, tekan "Uji model teks" dan "Uji model gambar" di Pengaturan.

## Normalisasi ekstraksi multi-segmen tiket dan densitas teks PDF (2026-11-09)

- `ekstrakTiket` (`tiket.ts`): menambahkan fungsi `normalisasiHasilTiket` untuk menangani respon model AI dalam format JSON array (mis. dokumen gabungan tiket pergi-pulang Whoosh atau multi-tiket). Segmen perjalanan digabung, total tarif dijumlahkan, kode booking disatukan, dan item non-tiket disaring. Prompt tiket diperjelas agar mengabaikan struk ojek/taksi yang tercampur.
- `bacaIsi` (`baca-berkas.ts`): menaikkan `MAKS_HALAMAN_BACA` dari 3 menjadi 8 halaman dan menambahkan deteksi densitas teks (`MIN_TEKS_PER_HALAMAN = 60`). Dokumen tangkapan layar/screenshot dengan teks caption pendek tetap dirender sebagai gambar agar terbaca model vision.
- `transport.ts` & `hotel.ts`: mengirimkan seluruh gambar halaman dokumen ke model vision dan menambahkan fungsi normalisasi hasil array/objek.
- `skema.ts`: parser `uraikanJsonAi` diperkuat agar dapat membaca array maupun objek JSON yang disertai teks di luar code block.

## Navigasi lewat alamat halaman (2026-11-02)

- `useParamUrl`: tab, pelaksana, bagian, sub bukti, dokumen, dan tab SBM ada di query string, jadi bertahan saat refresh dan bekerja dengan back/forward. Perubahan dalam satu klik digabung menjadi satu entri riwayat. Perubahan isi yang belum disimpan tetap hilang saat refresh (peramban memperingatkan).

## Kabupaten kepulauan at cost (2026-11-02)

- `KAB_KEPULAUAN_AT_COST` (`pagu.ts`): kabupaten di luar tabel PMK, sekarang Sangihe, Siau Tagulandang Biaro, dan Talaud, masuk saran kota. Biaya kapal lewat `TIKET_KAPAL` dengan catatan at cost. Tabel SBM tidak diubah.
- 2026-11-12: ditambah Kepulauan Riau (Kota Batam, Kab. Karimun, Lingga, Natuna, Kepulauan Anambas); tabel transport darat PMK untuk Kepri hanya memuat Kab. Bintan. `paguTiket` kini mencocokkan kota lewat `samaKota`, jadi "Kota Batam" tetap menemukan rute JAKARTA-BATAM.

## Arah taksi tempat kedudukan (2026-11-02)

- Kolom `biaya.arah` (migrasi `1791126000030`): pergi, pulang, pp. Teks tanpa nama bandara atau kota untuk semua kedudukan. Data lama: jumlah 2 atau lebih dibaca pulang-pergi. Uraian yang diketik tetap dipakai (mis. ke stasiun/pelabuhan).

## Kartu penginapan setara (2026-11-01, belum di-commit)

- `etape.hotelPerKartu` (migrasi `1791126000029`): semua penginapan jadi kartu bertanggal di `hotelTambahan` dengan `sumber`, `diubah`, `berkasId`, `malamKuitansi`. Satu kuitansi = satu kartu. ST bentuk lama tetap dihitung cara lama sampai diedit; `keBentukKartu` mengonversi tanpa mengubah total (diuji), kecuali jumlah malam manual yang melebihi tanggal perjalanan.
- Peringatan `MALAM_BELUM_TERISI` hanya untuk bentuk kartu.

## Daftar penginapan per tujuan (2026-11-01, belum di-commit)

- Form tanpa isian "0 malam" sebagai jalan pintas: pilihan "Tidak menginap", hitungan "N dari M malam terisi", jumlah malam manual di Pengaturan lanjutan, label "Ditanggung pihak lain" palsu dihapus. ST lama 0 malam dengan rincian manual bisa dipindah ke daftar (`pindahkanPenginapanManual`) bila jumlah malam pas; tanggal diisi berurutan.
- `etape.hotelTambahan` (jsonb, migrasi `1791126000028`): tempat menginap lain dengan malam terpilih. Hotel utama otomatis mencakup sisa malam; satu malam tidak terhitung dua kali (prioritas: pihak lain, tempat lain, hotel utama). Tabel rincian manual (`PENGINAPAN_LAIN`) tetap ada untuk biaya tanpa tanggal dan ST lama. Hasil scan hotel kedua belum otomatis menjadi tempat lain.
- Tarif fullboard pindah ke `sbm.uangHarianFullboard`; migrasi melengkapi versi tersimpan. `sbm-2026.ts` dan skrip pembuatnya disesuaikan bersama.
- Catatan sewa roda 4: di atas pagu dan di atas 150% (PMK 32/2025 angka 35).

## Perbaikan penginapan dan provinsi (2026-11-01, sudah di-push)

- Peringatan `MALAM_BERLEBIH` bila total malam melebihi lama perjalanan. Tanggal pihak lain tidak otomatis terpilih saat dicentang.
- Hasil baca ST: tujuan yang bukan provinsi SBM tidak lagi masuk kolom provinsi; form memberi peringatan untuk nilai lama.
- Panel Data Belum Lengkap di halaman Dokumen diringkas per masalah.

## Malam penginapan ditanggung pihak lain (2026-11-01, belum di-commit)

- Kolom `etape.hotelPihakLainDates` (migrasi `1791126000027`). Malam terpilih mengurangi malam dibayar; Rincian mencetak tanggal yang dibayar dan catatan jumlah malam pihak lain. Terpisah dari tanggal uang harian pihak lain (ada tombol samakan). Isian jumlah malam manual tetap ada; tombol "Set 0 malam" dihapus.

## Fullboard dan menu Transport sesuai PMK (2026-11-01, belum di-commit)

- Uang harian fullboard satu tarif Rp130.000 (`UANG_HARIAN_FULLBOARD`, PMK 32/2025 Lampiran 31.2) menggantikan tarif per jabatan. Masih konstanta di kode, belum data SBM per versi. Hasil ST dihitung saat dibuka, jadi ST lama Eselon II ke atas dengan fullboard ikut berubah.
- Menu Transport: tambah Transpor Kegiatan, Sewa Kendaraan (3 kelas), Airport Tax. Tarif bawaan dari SBM dan tetap bisa diubah.

## Tiket kereta dan kapal laut (2026-11-01, belum di-commit)

- Jenis biaya baru `TIKET_KERETA` dan `TIKET_KAPAL` (menu Transport, tanpa pagu SBM). Ekstraksi membaca `moda`; hasil lama tanpa moda disimpulkan dari nama operator (`tentukanModaTiket`). Bus tetap `KERETA_BUS_LAIN`. Tiket kereta/kapal pulang-pergi jadi dua baris berjenis sama. SPD: alat angkut memuat "Laut" bila ada tiket kapal.

## Kabupaten dikunjungi per tujuan (2026-11-01, belum di-commit)

- Kolom opsional `etape.kabupaten` (migrasi `1791126000026`), hanya narasi; hitungan tetap. Isian tag di `etape-form.tsx`.
- `daftarTujuan` (`hitung.ts`) dipakai rute kuitansi dan SPD: `Jakarta - Kota Manado (Kab. A, Kab. B)`; kota sama dengan kedudukan: `Kota Manado - Kab. A, Kab. B`; tujuan berturut-turut di kota sama digabung. Uraian BBM/E-Toll ikut memakai kabupaten.
- `samaKota` (`teks.ts`): `Manado` = `Kota Manado`, titik akhir diabaikan, `Kota Bogor` berbeda dengan `Kab. Bogor`.
- Peringatan baru `TIKET_KOTA_SAMA` (tidak memblokir). Laporan (`laporan-susun.ts`) dan teks "Untuk Pembayaran" sengaja tidak memuat kabupaten.

## Uraian taksi tempat kedudukan (2026-10-31)

- `uraianBiaya` (`packages/shared/src/hitung.ts`): akhiran "(PP)" pada `TAKSI_KEDUDUKAN` hanya muncul bila `qty >= 2`; qty 1 atau kosong = sekali jalan, tanpa "(PP)". Uraian yang diketik pengguna tidak diubah. Taksi baru dari tombol tambah punya `qty: 1`, jadi pengguna menaikkan ke 2 bila pulang-pergi. Berlaku juga untuk ST yang sudah ada (mengikuti `qty` tersimpan).

## Rute kuitansi: asal dan tujuan sama (2026-10-31, sudah di-push dan di-deploy, commit 02db93c)

- **Masalah**: `rute` di `hitungPelaksana` (`packages/shared/src/hitung.ts`) membuang kota yang sama berturut-turut, termasuk antara kedudukan dan etape pertama, sehingga baris "Perjalanan Dari" di kuitansi hanya menampilkan satu kota bila kedudukan sama dengan tujuan. Pengguna sempat mengakalinya dengan menambah titik di akhir nama kota (`Kab. Bolaang Mongondow.`), contohnya ST.366/BPSMANADO/TU/PSL.04.02/B/10/2026.
- **Perbaikan**: duplikat hanya digabung antar etape; kedudukan dan etape pertama selalu dicantumkan. Hasil: `Kab. Bolaang Mongondow - Kab. Bolaang Mongondow`. Separator tetap " - " (belum diganti "ke").
- **Pembersihan data**: titik akhir pada kota di ST lama dihapus pengguna lewat aplikasi (bukan SQL langsung, agar pengunci ST final dan audit tetap berlaku).
- **Keputusan**: perhitungan dalam kota untuk kota sama di luar Jabodetabek **tidak dilanjutkan**. Mesin tetap menghitung uang harian luar kota dan memberi peringatan `TARIF_HOTEL_KOSONG` saat kedudukan sama dengan tujuan; penanda `dalamKota8Jam` otomatis hanya untuk Jabodetabek dan perjalanan 1 hari.

## Ekstraksi Surat Tugas Multi-Lembar (3 Lembar di Awal) & Normalisasi Etape (2026-10-27)

- **Pembaca Berkas 3 Lembar di Awal (`apps/api/src/ekstraksi/baca-berkas.ts`)**:
  - `pdftotext` kini membatasi konversi halaman dengan parameter `["-f", "1", "-l", "3"]` agar fokus membaca naskah penugasan & lampiran personil pada 3 lembar awal tanpa terganggu lampiran tambahan berlebih di lembar berikutnya.
  - `pdftoppm` untuk dokumen PDF pindaian (scan) dikembalikan merender maksimal 3 lembar (`MAKS_HALAMAN_BACA = 3`).
- **Penanganan Etape Baris Gabungan / Tabel Lampiran (`apps/api/src/ekstraksi/st.ts`)**:
  - Pada format tabel lampiran dinas (seperti `ST.206.pdf`), kolom tanggal/tujuan sering kali digabung (merged cells) atau hanya ditulis pada personil pertama di kelompoknya, menyebabkan model AI mengembalikan `etape: []` untuk personil berikutnya sehingga gagal validasi Zod (`min(1)`).
  - Ditambahkan instruksi ketat pada `PROMPT_ST` dan normalisasi fallback otomatis pada hasil JSON sebelum skema Zod: personil dengan etape kosong otomatis mewarisi etape/jadwal perjalanan dari baris sebelumnya atau nilai bawaan naskah utama Surat Tugas.
  - Menambahkan dukungan pindaian gambar (`isi.gambar`) pada ekstraksi Surat Tugas dengan `modelGambar`.
- Lulus seluruh pengujian unit (195 api, 47 web, 157 shared) dan verifikasi sukses langsung pada dokumen `ST.206.pdf`.

## Refactoring Alur Stepper & Binding OCR SPJ (2026-10-22, belum di-commit)

- **Restrukturisasi Urutan Tahapan (Macro Stepper)**:
  - Urutan 4 tahapan sidebar & tab kini mencerminkan alur kerja administrasi riil:
    - **Tahap 1: Data Surat Tugas** (`data`): Identitas ST, MAK/Akun, Tahun Anggaran, dan Penandatangan.
    - **Tahap 2: Bukti Pengeluaran & Lampiran** (`bukti`): Upload tiket, invoice hotel, kuitansi, dan foto dokumentasi kegiatan (sub-tab `bukti` dan `foto`). Sub-tab duplikat usulan hotel & transport dihilangkan karena telah diintegrasikan langsung ke tahap Pelaksana.
    - **Tahap 3: Pelaksana & Rincian Biaya** (`pelaksana`): Verifikasi personel, perjalanan, hotel, uang harian, dan tiket transportasi.
    - **Tahap 4: Laporan & Berkas Cetak** (`laporan`): Penyusunan laporan pelaksanaan perjalanan dinas serta akses pratinjau & unduh berkas cetak (SPTB, SPD, Kuitansi Rampung).
- **Integrasi Data Bukti ke Rincian Pelaksana (Auto-Fill & Binding)**:
  - Dibuat `WidgetBuktiHotel` (`apps/web/src/components/st/widget-bukti-hotel.tsx`) pada sub-tab "Penginapan" di tiap etape/tujuan untuk menampilkan invoice hotel hasil OCR dengan 1-klik "Gunakan Bukti Hotel Ini (Auto-Fill)" yang mengisi nama hotel, tarif riil per malam, dan jumlah malam.
  - Dibuat `WidgetBuktiTransport` (`apps/web/src/components/st/widget-bukti-transport.tsx`) pada sub-tab "Biaya" di atas tabel transportasi untuk menampilkan tiket pesawat/kereta/taksi hasil OCR dengan 1-klik "Gunakan Bukti Tiket Ini untuk [Pelaksana]" yang otomatis memasukkan baris biaya transportasi.
- **Logika Status & Validasi Indikator**:
  - Dibuat modul kalkulasi murni `apps/web/src/lib/progres-spj.ts` (`hitungProgresSpj`): menghitung persentase murni kelengkapan seluruh 4 tahap secara presisi, dengan aturan mutlak: persentase tidak boleh mencapai 100% bila masih ada peringatan aktif.
  - Ditambahkan progress bar global "Kelengkapan SPJ" di sidebar (`LangkahSt`) dan counter alert validasi spesifik per tahap (`{t.jumlahPerlu} isian`) pada tiap butir langkah stepper, menggantikan counter alert global di header yang membingungkan.
- **Navigasi Bawah Konsisten (Bottom Action Buttons)**:
  - Tahap 1: "Lanjut ke Bukti Pengeluaran →"
  - Tahap 2: "← Sebelumnya: Data ST" | "Lanjut ke Pelaksana & Biaya →"
  - Tahap 3: "← Sebelumnya: Bukti Pengeluaran" | "Lanjut ke Laporan →" (bergerak linier antar sub-tab Perjalanan → Penginapan → Biaya)
  - Tahap 4: "← Sebelumnya: Pelaksana & Biaya" | "Selesai & Unduh Berkas" (mengarahkan ke `/st/:id/dokumen`).
- Lulus `npm run lint` & `npm run build` monorepo serta seluruh unit test (188 api, 41 web, 143 shared).

## Penamaan File Unduhan Dokumen & Naskah ST (2026-10-22, belum di-commit)

- **Standardisasi format nama file unduhan**:
  - **Dokumen SPJ (`apps/web/src/pages/dokumen.tsx`)**:
    - Format: `{YYYY-MM-DD}_{JenisDokumen}_{NamaPelaksana?}_{NomorST}.pdf`
    - Contoh hasil:
      - SPTB: `2026-10-05_SPTB_ST_123_BPPS_2026.pdf`
      - SPD: `2026-10-05_SPD_Dwiki_Faiz_Sarvianto_ST_123_BPPS_2026.pdf`
      - Kuitansi: `2026-10-05_Kuitansi_Dwiki_Faiz_Sarvianto_ST_123_BPPS_2026.pdf`
      - Rincian Biaya: `2026-10-05_Rincian_Biaya_Dwiki_Faiz_Sarvianto_ST_123_BPPS_2026.pdf`
      - DPR: `2026-10-05_DPR_Dwiki_Faiz_Sarvianto_ST_123_BPPS_2026.pdf`
      - Laporan Perjalanan Dinas: `2026-10-05_Laporan_Perjalanan_Dinas_ST_123_BPPS_2026.pdf`
      - Semua Berkas SPJ: `2026-10-05_Semua_Berkas_SPJ_ST_123_BPPS_2026.pdf`
  - **Naskah Surat Tugas DOCX (`apps/api/src/routes/naskah-st.ts`, `st-naskah-editor.tsx`, `st-naskah-list.tsx`)**:
    - Format: `{YYYY-MM-DD}_Surat_Tugas_{NomorST}.docx` (atau jika draft: `{YYYY-MM-DD}_Surat_Tugas_Draft_{Lokasi}.docx`).
    - Pratinjau: `{YYYY-MM-DD}_Pratinjau_Surat_Tugas_{NomorST}.docx`.
- Lulus `npm run lint` dan seluruh unit test.


## Refactoring Navigasi dan UX/UI Editor SPJ (2026-10-22, belum di-commit)

- **Alur linier tombol aksi bawah (`NavigasiLangkah`)**:
  - Di Tahap 2 (Pelaksana), tombol bawah kini bergerak linier antar sub-tab:
    - Tab "Perjalanan" → "Lanjut ke Penginapan" (kembali: "Sebelumnya: Data Surat Tugas" / Pelaksana sebelumnya).
    - Tab "Penginapan" → "Lanjut ke Rincian Biaya" (kembali: "Sebelumnya: Perjalanan"). Tidak lagi melompati Biaya.
    - Tab "Biaya" → "Lanjut ke Bukti & Usulan" (pindah ke Tahap 3) serta tombol opsional "Lanjut ke Pelaksana X" bila ada personel berikutnya (kembali: "Sebelumnya: Penginapan").
- **Kontekstualisasi peringatan/pagu SBM**:
  - Peringatan selisih biaya tiket transport (mis. "Tiket PP melebihi pagu SBM...") dipisahkan berdasarkan domain: HANYA tampil di sub-tab "Perjalanan" (di bawah Tujuan Perjalanan) dan ringkasan akhir tab "Biaya", dan dihilangkan dari sub-tab "Penginapan".
- **Penyesuaian indikator kelengkapan personel**:
  - Badge di samping nama pelaksana pada header kartu (`PelaksanaCard`) dan daftar samping/baris (`DaftarPelaksanaSt`) diubah dari "Lengkap" menjadi **"Data Pelaksana Lengkap"** untuk memperjelas bahwa kelengkapan tersebut adalah untuk data personel bersangkutan, bukan keseluruhan dokumen SPJ.
- Lulus `npm run lint` & `npm run build` monorepo serta seluruh unit test (188 api, 39 web, 143 shared).


## Perapian kode web (2026-10-21, belum di-commit)

- Hanya struktur, tanpa mengubah perilaku. `st-naskah-editor.tsx` 998 → ±685 baris: pratinjau lembar dipindah ke `components/st/naskah-pratinjau.tsx`; kartu pilihan format → `PilihanFormat`; geser pelaksana memakai `lib/geser.ts`; label mentah → `Field`.
- `lib/api.ts`: penguraian galat yang ditulis tiga kali jadi satu (`bacaJson`, `unggahBerkas`, `requestBlob`); unduh DOCX naskah lewat `api.naskahSt.docx`. `lib/unduh.ts` (`unduhBlob`) dipakai editor naskah dan `dokumen.tsx`.
- `penginapan-kartu.tsx` 582 → 436 baris: logika dan tampilan paket rapat / uang harian pihak lain yang kembar dijadikan `lib/use-tanggal-terpilih.ts` + `components/st/bagian-tanggal.tsx`.
- Lulus tsc, eslint, build, tes (web 39, shared 143). Dicoba di Chromium (API + database sementara): editor naskah (pratinjau, lampiran >3 pelaksana, simpan, muat ulang, unduh DOCX pratinjau dan tersimpan) dan editor SPJ (tambah/hapus pelaksana, penginapan: paket rapat dan uang harian pihak lain, tambah biaya, dialog pegawai baru, banner galat simpan); tanpa galat konsol. Tidak dicoba: mode gelap, layar sempit, ST terkunci/hanya lihat.
- `pelaksana-card.tsx` 412 → 213 baris: `blok-identitas-pelaksana.tsx` (termasuk dialog pegawai baru) dan `blok-transportasi.tsx`. `pages/st-editor.tsx` 486 → 430: `navigasi-langkah.tsx`, `banner-st.tsx`, dan hook `lib/use-daftar-pelaksana.ts` (kunci stabil, pelaksana aktif, tambah/hapus).
- Belum disentuh: komponen `Editor` di `st-editor.tsx` masih ±350 baris (simpan/kunci/hapus/usulan) dan `apps/api` selain `docx/generator.ts` belum ditinjau.

## Surat Tugas: versi 1 (≤ 3 pelaksana) dan versi 2 (> 3 pelaksana, belum di-commit)

- **Versi 1 = format sekarang** (`docx/generator.ts`): pelaksana ditulis langsung di bagian "Kepada" ("Nama / Jabatan", bernomor). Dipakai untuk 1-3 pelaksana.
- **Versi 2 = format `ST_CILOTO.docx`** (ST.189/PPS/PEMPS/PSL.04.02/B/08/2026, diberikan pengguna 2026-10-20; berkas ada di folder unggahan sesi, bukan di repo): bagian "Kepada" hanya berisi **"DAFTAR TERLAMPIR"**; daftar nama pindah ke halaman 2 sebagai **lampiran**:
  - Halaman 1 tetap lengkap: Menimbang, Dasar, Memberi Tugas, Untuk, tanggal, tanda tangan (Direktur), tembusan.
  - Halaman 2: nomor halaman "-2-", judul "Lampiran Surat Tugas" + "Nomor : …" dan "Tanggal : …", judul "DAFTAR PELAKSANA TUGAS", tabel 3 kolom **NO | NAMA/NIP | JABATAN** (nama di baris atas, "NIP. …" di baris bawahnya; non-PNS "NIP. -"), lalu blok tanda tangan Direktur diulang.
  - Margin contoh (atas 1138, kanan 1138, bawah 1530, kiri 1699 dxa) berbeda dari generator; **tidak dipakai** (lihat keputusan di bawah).
- **Keputusan pengguna (2026-10-20):** versi 2 aktif otomatis bila pelaksana **lebih dari 3** (`AMBANG_LAMPIRAN_PELAKSANA`, `pakaiLampiranPelaksana` di `packages/shared/src/naskah-st.ts`); margin, font, kop, dan jarak **tetap mengikuti generator versi 1**, bukan contoh `ST_CILOTO.docx` (margin kiri 3 cm tidak dipakai). Tanpa opsi manual dan tanpa kolom/migrasi baru.
- Dikerjakan: `docx/generator.ts` (Kepada = "DAFTAR TERLAMPIR"; halaman baru via `pageBreakBefore`; nomor halaman field `PAGE` "-N-"; "Lampiran Surat Tugas" + Nomor + Tanggal; tabel NO | NAMA/NIP | JABATAN dengan baris judul berulang dan baris tak terpotong; tanda tangan diulang tanpa baris tanggal; tembusan hanya di halaman 1) dan pratinjau di `st-naskah-editor.tsx` (lembar kedua "-2-"). Nomor/tanggal pratinjau kini memakai satu sumber (`nomorPratinjau`, `tanggalPratinjau`).
- Diperiksa lewat render LibreOffice: 3 pelaksana 1 halaman, 4 pelaksana 2 halaman, 40 pelaksana 4 halaman (baris judul tabel berulang). Belum diperiksa di Word dan di peramban.
- **Jarak halaman 1 adaptif & Jaminan QR TTE 3x3 cm SRIKANDI** (`tata-letak-st.ts` di shared & `docx/generator.ts`, 2026-10-25): tanda tangan dan tembusan harus tetap di halaman 1 dan memiliki ruang vertikal minimal **3 cm × 3 cm** (~1.701 dxa) untuk stempel QR TTE SRIKANDI (BSrE) tanpa menabrak teks nama/jabatan pejabat. Jarak tanda tangan `ruangTtd` dijaga minimal 750 dxa (gap vertikal total ≥ 3,1 cm). Bila dengan ruang QR 3x3 cm isi naskah (1 s.d. 3 pelaksana) tidak muat di halaman 1, sistem **secara 100% otomatis** memindahkan daftar pelaksana ke Halaman 2 sebagai "DAFTAR TERLAMPIR" menggunakan tabel lampiran resmi yang sudah disiapkan. Pratinjau live editor (`naskah-pratinjau.tsx`) menampilkan kotak tanda tangan presisi 3×3 cm dan status badge otomatis (1 Halaman / Lampiran Otomatis / Lampiran >3 Pelaksana).
- Keterbatasan: baris terakhir tabel diberi keep-with-next agar tanda tangan tidak sendirian di satu halaman; Word menghormatinya, LibreOffice tidak (pada daftar yang pas memenuhi satu halaman, tanda tangan bisa terdampar sendirian). NIP lampiran ditulis apa adanya dari data pelaksana (tidak diformat ulang).

## Isi naskah ST dari surat undangan (sudah di-push, commit 5f30249)

- Di editor `/st-naskah`, kartu "Isi dari surat undangan" menerima PDF/JPG/PNG/WEBP (seret-lepas atau pilih berkas, maks 10 MB). AI membaca dokumen dan mengusulkan maksud tugas, lokasi, tanggal mulai/selesai, dan dasar spesifik ("Undangan {penyelenggara} Nomor {nomor} tanggal {tanggal}"). Pelaksana tidak diisi AI.
- Alur: `POST /api/naskah-st/ekstrak-undangan` (multipart, sinkron; berkas **tidak disimpan**) → `{ model, hasil }`. Usulan dihitung di web oleh fungsi murni `usulanDariUndangan`/`terapkanUsulan` (`packages/shared/src/undangan-ekstraksi.ts`). Panel usulan memberi kotak centang per field; hanya field kosong/bawaan yang tercentang awal, field yang sudah Anda isi harus dicentang sendiri. Panel hilang setelah Terapkan/Batal.
- Backend: `ekstraksi/undangan.ts` (pola `ekstrakTiket`: teks → `modelTeks`, gambar/scan → `modelGambar` halaman pertama, retry sekali). Galat AI dipetakan: model belum diatur 409, berkas tak terbaca/hasil tak valid 422, lainnya 502. Aksi `st.ekstrak_undangan` dicatat di audit tanpa isi berkas. `@fastify/multipart` didaftarkan di plugin `naskahStRoutes` sendiri (terenkapsulasi per plugin).
- Deploy: `apps/web/nginx.conf.template` punya location khusus `= /api/naskah-st/ekstrak-undangan` dengan `proxy_read_timeout`/`proxy_send_timeout` 300 dtk (panggilan AI sinkron bisa >60 dtk, batas bawaan nginx). Rute `/api/` lain tetap bawaan. Ini jalur AI sinkron pertama di permintaan pengguna; bila memakai proxy lain di depan (Traefik), pastikan timeout-nya tidak lebih pendek.
- Spec/rencana: `docs/superpowers/specs/2026-10-20-isi-st-dari-undangan-design.md`, `docs/superpowers/plans/2026-10-20-isi-st-dari-undangan.md`.
- Tes lulus: api 168, web 39, shared 141; build dan lint bersih. **Belum dilihat di peramban.**
- Risiko/utang: mutu bergantung pada model AI yang diatur admin (scan buram bisa meleset); undangan scan multi-halaman hanya halaman pertama; belum ada pembaca .docx; drop berkas tipe tak didukung baru ditolak server; `tanggalUndangan` tak divalidasi kalender sebelum diformat.

## Fitur Pembuat Naskah Surat Tugas (ST / SPT) (belum di-commit)

- Fitur menu baru **"Buat Surat Tugas"** di sidebar (`/st-naskah`) untuk drafting naskah penugasan resmi sebelum perjalanan dinas dilaksanakan, serta pembaruan label menu lama `/` menjadi **"SPJ Perjalanan Dinas"** untuk memperjelas batas peran administrasi.
- Dokumen acuan: `CONTOH SPT.docx` dijadikan master template di `apps/api/assets/template-spt.docx`.
- Mesin pembangkit DOCX (`apps/api/src/docx/generator.ts` via JSZip & DOMParser @xmldom/xmldom): menghasilkan berkas Word presisi dengan kop resmi logo Kementerian Kehutanan, tipografi Bookman Old Style 11pt, margin A4 dinas, tabel borderless konsideran Menimbang & Dasar, penomoran otomatis pelaksana & diktum Untuk, serta variabel SRIKANDI `${nomor_naskah}`, `${tanggal_naskah}`, `${ttd_pengirim}`.
- Model data & skema: tabel `naskah_st` dan `naskah_st_pelaksana` (migrasi `1791126000021_naskah_st.sql`), tipe dan skema Zod di `@spjan/shared`, helper `naskah-st.ts` (hitung hari, terbilang hari, rentang tanggal, nilai bawaan DIPA & dasar hukum).
- Endpoint API `/api/naskah-st`: CRUD, GET `/:id/docx`, POST `/preview-docx`, dan integrasi 1-klik `POST /:id/buat-spj` yang otomatis membuat entri SPJ lengkap dengan nomor, tanggal, maksud kegiatan, lokasi, dan daftar pelaksana.
- Antarmuka pengguna:
  - `st-naskah-list.tsx`: daftar surat tugas dengan badge Srikandi/Manual, jumlah personil, tombol unduh DOCX, dan tombol cepat "Buat SPJ".
  - `st-naskah-editor.tsx`: editor 2-kolom dengan live preview lembar naskah dinas resmi A4, pemilihan cepat pelaksana dari master data Pegawai SPJAN, pengaturan urutan tim, pembebanan anggaran, dan tembusan.
- Tes lulus: api 158 tests, shared 129 tests; lint & build bersih di semua workspace.

- Perapian format DOCX (2026-10-20, belum di-commit): `generator.ts` kini mempertahankan hanya kop + garis dari template dan membangun ulang badan surat (tabel label|titik dua|isi lebar tetap, butir bernomor dengan tab dan indentasi gantung, blok tanda tangan tanpa paragraf kosong/spasi pengisi, tanda baca dasar/tembusan diseragamkan, pelaksana ditulis "Nama / Jabatan"). 2 pelaksana muat 1 halaman; makin banyak pelaksana, blok tanda tangan + tembusan pindah utuh ke halaman 2. Diperiksa lewat render LibreOffice, belum di Word. Berkas `Surat-Tugas-_nomor_naskah_ (3).docx` di root adalah keluaran lama (margin kiri 1701), bukan hasil generator sekarang.
- Kop dan margin DOCX dikembalikan ke format ST.265 / CONTOH SPT (belum di-commit): template `assets/template-spt.docx` = salinan asli `CONTOH SPT.docx`; margin atas 1,0 / kiri 1,78 / kanan 2,0 / bawah 2,5 cm; logo 2,80 cm (x 1,99 cm); kop Figtree Bold 14/14/15 pt (Permenhut 1/2025 Pasal 56 ayat 3; ST.265 memakai Cambria 14/14/16); garis ganda 19,8 cm; isi Bookman Old Style 11 pt dengan jarak baris tetap 12,9 pt; label di x 1,78 cm, titik dua di 4,28 cm, butir di 4,98 cm, blok tanda tangan di 9,78 cm. Posisi hasil render cocok dengan ST.265 dalam ±0,02 cm. Selisih dengan Permenhut 1/2025 yang dibiarkan mengikuti ST.265: Bookman 12 pt dan margin kiri min. 3 cm. Aturan tidak menyebut ukuran logo dalam cm (hanya "disesuaikan dengan ukuran kertas dan jumlah baris nomenklatur"); 2,80 cm diambil dari ST.265. Kertas A4 (11906 x 16838 dxa). Pratinjau di `st-naskah-editor.tsx` belum disesuaikan (masih logo 2,65 cm dan Figtree).


## Tujuan

Aplikasi multi-pengguna untuk menyusun SPJ perjalanan dinas (SPTB, Rincian Biaya, Kuitansi) Direktorat Pengendalian Perhutanan Sosial.
Arsitektur dan aturan hitung: `docs/superpowers/specs/2026-10-04-spjan-design.md`. Aturan teknis: `CLAUDE.md`.

## Sudah selesai (semua sudah di-push ke `main`)

- Form ST: penginapan, paket rapat, bar bawah, tabel transportasi, kartu uang harian dan penginapan (kontras WCAG).
- Pembagian tarif tiket multi-penumpang (`transport-ekstraksi.ts`) dan AI pembaca tiket yang tahan beragam format.
- Kunci/buka kunci ST final (`status draft|final`, 409 `ST_TERKUNCI`).
- Multi-pengguna: peran admin/operator, konfirmasi password, log audit, tempat sampah.
- Akun pengguna dibuat dari data pegawai (username = NIP).
- Tes terakhir lulus: api 143, web 30, shared 119.

## Sedang dikerjakan (belum di-commit)

- Layout baru halaman editor ST (`/st/:id`), berdasarkan desain Figma `zKfnzgtXa9TYsFRrfvj4v3` (4 layar):
  navigasi langkah dan daftar pelaksana ada di sidebar aplikasi (`langkah-st.tsx`, `daftar-pelaksana-st.tsx`; dipasang lewat portal ke slot `SlotSidebarContext` milik `AppShell`, state tetap di editor; di bawah `md` tampil sebagai baris tab di halaman), panel Ringkasan di kanan (`ringkasan-st.tsx`, menggantikan `BarBawahSt` dan `BannerPeriksa` yang dihapus),
  aksi simpan/dokumen/tandai selesai pindah ke header (`aksi-header-st.tsx`), tombol Kembali/Lanjut di bawah tiap langkah.
- Langkah Data: dua kartu (Identitas surat, Anggaran) + Pejabat (terlipat). Langkah Pelaksana: daftar pelaksana + satu pelaksana terbuka dengan sub-tab Perjalanan/Penginapan/Biaya
  (Perjalanan = identitas + tujuan; Biaya = transportasi + uang harian). Langkah Bukti & usulan: sub-tab Bukti/Usulan hotel/Usulan transport/Foto dokumentasi.
- Pengunciannya dipindah dari satu `<fieldset disabled>` ke `KelompokIsian` per panel, supaya tombol navigasi tetap hidup pada ST terkunci.
- Beda dengan mockup Figma: mockup memuat isian "Dasar penugasan", "Tujuan & waktu", "Provinsi" di langkah 1 yang tidak ada di model data (tujuan dan tanggal ada per pelaksana di sub-tab Perjalanan).
- Lulus tsc, eslint, build. **Belum dilihat di peramban**; periksa tampilan dan alur (simpan, tandai selesai, buka kunci, "perlu dilengkapi" menuju isian, ST terkunci) sebelum commit.

## Palet warna baru (belum di-commit)

- Palet hijau diganti biru (acuan: desain Stitch proyek `5727215774991893270`), hanya warna: token di `apps/web/src/index.css`, tombol Simpan, kotak Total SPTB (latar primer), chip fullboard.
- Isian wajib yang belum lengkap (`Field` dengan `warning`) kini bertanda merah (border, latar, pesan); ringkasan "Perlu dilengkapi" tetap kuning. Belum dilihat di peramban.

## Mode gelap (belum di-commit)

- Dua mode: terang (palet biru, bawaan) dan gelap (Vibrant Neon Dark dari DESIGN.md Stitch). Token gelap ada di blok `.dark` `apps/web/src/index.css`; kelas `dark` dipasang pada `<html>` oleh `lib/tema.ts` (disimpan di `localStorage` kunci `spjan.tema`, bawaan terang; `index.html` memasangnya lebih awal agar tidak berkedip).
- Tombol sun/moon (`components/tombol-tema.tsx`) di footer sidebar (di samping zoom) dan di header ponsel. Hanya warna yang dipindah; font DESIGN.md (Sora/Space Grotesk) sengaja tidak dipakai. PDF tetap terang.
- Belum dilihat di peramban; periksa kontras tiap halaman dalam mode gelap (kelas slate/amber/sky bawaan yang memakai varian `dark:` belum diselaraskan satu per satu dengan palet neon).

## Pembersihan kode (belum di-commit)

- Logika turunan kartu pelaksana (ubah tujuan/biaya, tambah tiket/taksi/transport Jakarta, hapus tujuan, batas hotel) dipindah dari `pelaksana-card.tsx` ke fungsi murni `lib/pelaksana-ubah.ts` (+ tes). Seret-lepas berkas dipusatkan di `lib/use-seret-lepas.ts` (dipakai bukti, foto dokumentasi, buat-dari-st).
- Panel bersarang diratakan (kartu penginapan, kotak Opsi Tambahan/paket rapat/hotel 30%, kartu uang harian, kartu putus-putus ganda di buat-dari-st); warna slate/amber/gray bawaan di sana diganti token tema.
- Dihapus: `ekstraktorKlasifikasi` (api, tak terpakai). Fixture tes shared dilengkapi agar `npm run lint` hijau.
- Skrip `apps/api/scripts/probe-*.ts` dan `buat-akun-massal*` sengaja dipertahankan (alat manual yang dirujuk di docs).

## Biaya mobil: BBM dan E-Toll (belum di-commit)

- Jenis biaya baru `BBM_KENDARAAN` ("BBM kendaraan (PP)") dan `TOL_ETOLL` ("E-Toll (PP)") di `@spjan/shared` (`types.ts`, urutan 53/54 di `hitung.ts` **dan** `st-model.ts`, tertaut ke tujuan lewat `etapeIndex`). Uraian otomatis "BBM|E-Toll dari {asal} ke {tujuan} PP" (asal = kedudukan atau tujuan sebelumnya); boleh ditimpa lewat kolom uraian. Tidak ada pagu SBM: tarif = nominal di kuitansi, qty 1.
- Menu "Tambah Biaya" memuat dua opsi baru; `biayaTiketPergi` digeneralisasi menjadi `biayaPerTujuan(x, jenis)`.
- Belum: pembaca AI (`transport-ekstraksi`) belum mengenali kuitansi BBM/E-Toll; ceklis DPR tidak otomatis.

## Uang harian "dalam kota > 8 jam" (belum di-commit)

- Bug: menambah/mengubah biaya "Transport Jakarta ke kota sekitar" (`lib/pelaksana-ubah.ts`) menandai tujuan sebagai `dalamKota8Jam` tanpa memeriksa lama perjalanan, sehingga perjalanan 3 hari pun dihitung dengan tarif dalam kota (Rp150.000, bukan luar kota).
- Perbaikan: mesin hitung (`hitung.ts`) hanya memakai tarif dalam kota bila perjalanannya sehari; penanda otomatis di UI juga hanya untuk perjalanan sehari; kotak centang dalam kota hanya tampil untuk perjalanan sehari. Kota asal tidak perlu ditanya: asal = kota kedudukan (Pengaturan).
- Dampak: ST lama yang tersimpan dengan penanda ini dan lebih dari sehari kini terhitung luar kota (total naik).

## Uang harian ditanggung pihak lain (belum di-commit)

- Fitur untuk menonaktifkan uang harian (lumpsum) pada tanggal-tanggal tertentu yang telah dibayarkan oleh pihak lain / panitia (agar tidak terjadi pembayaran ganda sesuai PMK 113/2012).
- Data model: kolom `tanpa_uang_harian_dates text[]` pada tabel `etape` (migrasi `1791126000020_etape_tanpa_uang_harian.sql`), `tanpaUangHarianDates: string[]` pada `EtapeInput` dan `EtapePayload`.
- Perhitungan: tanggal dalam `tanpaUangHarianDates` dikeluarkan dari perhitungan lumpsum/uang saku, keterangan tanggal di rincian biaya hanya mencantumkan tanggal yang dibayarkan kantor, dan dicatat di `catatan` pelaksana. Bila seluruh hari dinonaktifkan, uang harian menjadi Rp0.
- UI: Pemilih tanggal interaktif di kartu Penginapan (Opsi Tambahan) dengan opsi pilih semua/reset, badge jumlah hari pihak lain di `EtapeForm`, serta ringkasan informatif pada kartu Uang Harian di sub-tab Biaya.

## Keputusan dan alasannya

- Satu orang satu akun; admin bisa semuanya; operator hanya melihat ST buatannya atau yang memuat namanya sebagai pelaksana (ST lain tersembunyi, 404), dan hanya pembuat/admin yang mengubah/mengunci/menghapus; pelaksana lain hanya lihat dan unduh. Alasan: ST orang lain bukan kepentingannya; hindari perubahan tak sengaja. Catatan: berkas yang belum tertaut ke ST (unggahan sebelum ST dibuat) belum dibatasi.
- Hapus ST/berkas = tempat sampah; hapus permanen dan pulihkan khusus admin. Hapus dan buka kunci meminta password sendiri.
- Pemisahan data per unit dan alur persetujuan buka kunci/SSO **ditunda** atas permintaan pengguna ("4 dan 5 jangan dulu").
- Jangan tampilkan data yang sama di dua tempat UI (lihat memori `feedback-cek-duplikasi-ui`).
- Verifikasi UI tanpa otomasi Chrome: tsc, eslint, build, tes.

## Risiko dan utang yang diketahui

- Pengaturan global belum di-snapshot saat ST dikunci (SBM sudah di-pin per ST).
- Status "diterapkan" usulan tiket multi-penumpang hanya diingat selama halaman terbuka.
- Username tidak ikut berubah saat NIP pegawai diubah.
- Tempat sampah tidak dibersihkan otomatis.
- Log audit tidak mencatat perubahan ST biasa.
- Tampilan UI terbaru belum diverifikasi di peramban.

## Belum dilakukan

- **Deploy belum pernah dijalankan** (perlu persetujuan eksplisit). Setelah deploy: semua pengguna harus login ulang; ekstraksi ulang berkas 23 di produksi agar tarif terbagi dua.
