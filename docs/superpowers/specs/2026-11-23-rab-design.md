# RAB Perjalanan Dinas (halaman `/rab`)

Status: rancangan, menunggu tinjauan pengguna. Belum ada kode. Tanggal: 2026-11-23.

## Tujuan

Menyusun Rencana Anggaran Biaya (RAB) perjalanan dinas dari SBM sebelum ST/SPJ dibuat, lalu mengunduhnya sebagai PDF
A4 landscape. Sumber awal: skrip `apps/web/scripts/render-rab.tsx` (RAB Riandi Eko Priantoro, Kepulauan Riau,
25-27 November 2026, total Rp6.603.000).

## Keputusan (dari tanya jawab)

1. Halaman sendiri (menu "RAB Perjalanan Dinas"), bukan jenis dokumen di halaman Dokumen ST.
2. Tidak disimpan: tanpa tabel, migrasi, atau rute API baru. Semua dihitung dan dirender di peramban.
3. Satu pelaksana atau lebih, satu tujuan dan satu rentang tanggal bersama.
4. Struktur layar: **alternatif A** (form kiri, pratinjau PDF langsung kanan). B (dua langkah dengan tombol "Buat RAB")
   dan C (tabel HTML yang bisa diedit, PDF hanya saat unduh) dipertimbangkan dan tidak dipilih. C ditolak karena membuat tata
   letak kedua selain PDF. Alasan A: efek tarif manual langsung terlihat. Evidence: Thin (satu layar pembanding di produk
   ini; ryux MCP tidak terhubung).

## Arsitektur

```
packages/shared/src/rab.ts       susunRab(form, sbm): fungsi murni -> SpjInput + hasil + baris "Dasar perhitungan" + peringatan
packages/shared/src/rab.test.ts  vitest; tes emas: kasus Riandi ke Kepri = Rp6.603.000
apps/web/src/pdf/rab.tsx         <RabDocument d={...}/> (Document A4 landscape), impor relatif (bukan alias @/)
apps/web/src/pages/rab.tsx       halaman (lazy di App.tsx, menu di app-shell.tsx)
apps/web/src/components/rab/     form-rab.tsx (isian), baris-pelaksana.tsx (bila perlu)
apps/web/scripts/render-rab.tsx  dipakai ulang: memanggil susunRab + RabDocument (cek tata letak lewat pdftoppm)
```

- `susunRab` memindahkan aturan dari skrip: tiket PP dari `paguTiket(..., 'Ekonomi')` dibagi dua (pergi dibulatkan ke atas,
  kembali ke bawah), taksi kedudukan dan taksi terminal tujuan PP, penginapan = hari - 1 malam dengan kolom hotel menurut status
  pegawai, uang harian dari SBM provinsi. Memakai `hitungSpj`; batas hanya peringatan (nilai bawaan dari SBM, pengguna bisa mengubah).
- Data masuk: `usePegawai(true)` (pegawai aktif), SBM aktif lewat `useVersiSbm`/`useSbm`. Tanpa API baru.
- Setelah mengubah `packages/shared/src`, jalankan `npm run build` di `packages/shared`.
- Hak akses: semua pengguna yang login (operator dan admin); tidak ada data tersimpan, jadi tak ada kebutuhan `izin.ts`.

## Halaman (`/rab`)

Pola: `pages/dokumen.tsx` (PageHeader `rapat`, PdfPreview, Alert peringatan, tombol Unduh PDF).

- Header: judul "RAB Perjalanan Dinas", deskripsi "Rencana anggaran biaya dari SBM. Tidak disimpan di sistem.",
  aksi utama tunggal "Unduh PDF" (RX-PR-03).
- Layar >= lg: kolom form ±360 px di kiri (lengket), pratinjau mengisi sisa lebar dan tinggi seperti Dokumen. Layar < lg:
  form di atas, pratinjau di bawah; total estimasi tampil di samping "Unduh PDF" (hanya < lg; di >= lg total cukup di PDF agar angka
  tidak tampil dua kali).
- Isian (`Field`, penanda wajib/otomatis yang sudah ada):
  - **Pelaksana** (wajib): daftar baris, tiap baris memilih pegawai aktif (nama, NIP, jabatan, status golongan terisi otomatis); "Tambah pelaksana"; hapus baris bila > 1. Memakai blok pemilih pegawai yang ada bila cocok, jika tidak `Select` biasa.
  - **Provinsi tujuan** (wajib): `Select` dari SBM. **Kota tujuan** (wajib): input dengan `saranKota`.
  - **Berangkat**, **Pulang** (wajib): `InputTanggal`; pulang >= berangkat.
  - **Tarif tiket pergi-pulang** dan **Tarif hotel per malam** (opsional): placeholder = pagu SBM, tanda Otomatis/Diubah manual, "Kembalikan ke SBM".
  - Kota kedudukan bawaan Jakarta (asumsi, dapat diubah di perencanaan bila Pengaturan punya padanannya).
- Aturan terbuka yang tampil di layar dengan label: "Tiket memakai pagu SBM; harga sebenarnya mengikuti bukti pembelian".
- Debounce render pratinjau ±400 ms setelah perubahan; validasi per isian setelah disentuh (tanpa galat merah saat dimuat pertama).

## Keadaan (RX-EC-01)

| Tampilan | Memuat | Kosong | Galat | Berhasil |
|---|---|---|---|---|
| Pegawai / SBM | "Memuat..." | "Belum ada pegawai aktif. Tambahkan di menu Pegawai." | `Alert` + "Coba lagi" | terisi |
| Pratinjau | "Menyiapkan pratinjau..." | "Isi pelaksana, tujuan, dan tanggal untuk melihat RAB." | pesan + "Coba lagi" | PDF landscape |
| Unduh | nonaktif + alasan | form belum valid | teks galat dekat tombol | berkas terunduh |
| Peringatan (tak memblokir) | | | pagu tiket tidak ada, tarif melebihi SBM: `Alert` kuning | |

Nama berkas: `<tanggal>_RAB_<tujuan>_<nama atau jumlah pelaksana>.pdf` (mengikuti `buatNamaFileDokumen`).

## PDF

A4 landscape. Judul, identitas pelaksana, tabel (No, Uraian, Volume, Satuan, Harga Satuan, Jumlah, Keterangan), subtotal per kelompok
(transportasi, uang harian, penginapan), total, terbilang, dasar perhitungan. Beberapa pelaksana: satu blok tabel per orang
dengan subtotal, lalu total keseluruhan. Hanya baris kecil yang `wrap={false}`; kepala tabel tidak `fixed` (tiap pelaksana punya halaman sendiri). Font Liberation Sans lewat `daftarkanFont`.

## Pengujian

- `packages/shared`: vitest untuk `susunRab` (tes emas Kepri 6.603.000, pagu tiket tidak ada, tarif manual melebihi SBM,
  beberapa pelaksana, tanggal sama = 1 hari 0 malam).
- Web: tsc, eslint, build; render contoh lewat skrip + `pdftoppm`, termasuk kasus panjang (banyak pelaksana) dan lebar 390 px.
- Tidak ada tes frontend (konvensi proyek).

## Di luar lingkup

Penyimpanan RAB, daftar/riwayat, beberapa tujuan per orang, tombol RAB di halaman Dokumen ST, ekspor selain PDF.

## Risiko dan pertanyaan terbuka

- Render PDF di peramban berat; debounce dan `memo` pada dokumen.
- Kelas tiket Ekonomi untuk semua status adalah asumsi (lihat catatan `statusKonfigurasi` di CLAUDE.md).
- Kota kedudukan bawaan Jakarta belum dikonfirmasi.
- Alur kerja: tidak ada commit, push, atau deploy tanpa persetujuan di tiap gerbang.
