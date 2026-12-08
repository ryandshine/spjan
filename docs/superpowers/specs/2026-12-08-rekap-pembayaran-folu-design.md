# Desain: Rekap Pembayaran Format FOLU (dengan Nomor Rekening)

## Ringkasan
Menambahkan dokumen **Rekapitulasi Pembayaran Perjalanan Dinas** ke format **FOLU** sebagai daftar nominatif kolektif per Surat Tugas untuk keperluan transfer pembayaran ke rekening masing-masing pelaksana.

## 1. Model Data & Database

### A. Master Pegawai (`pegawai`)
Menambahkan data rekening opsional pada master pegawai agar otomatis terisi saat pegawai dipilih sebagai pelaksana:
- `nama_bank text` (`namaBank?: string | null`) — mis. `BRI`, `BNI`, `Mandiri`, `BSI`
- `no_rekening text` (`noRekening?: string | null`) — nomor rekening penerima

### B. Pelaksana SPJ (`pelaksana`)
Menambahkan kolom opsional pada `pelaksana` (terisi otomatis dari master pegawai lewat `pelaksanaDariPegawai`, dan tetap bisa diubah manual per SPJ):
- `nama_bank text` (`namaBank?: string | null`)
- `no_rekening text` (`noRekening?: string | null`)

### C. Skema & Perhitungan (`@spjan/shared`)
- `PegawaiPayloadSchema` & `PegawaiDto`: tambah `namaBank: teks(80).nullish()` dan `noRekening: teks(60).nullish()`.
- `PelaksanaPayloadSchema`, `PelaksanaInput`, `PelaksanaHasil`, `toSpjInput`, `pelaksanaKosong`, `pelaksanaDariPegawai`, `hitungPelaksana`: tambah `namaBank` dan `noRekening`.

## 2. Antarmuka Pengguna (Frontend)
1. **Master Pegawai** (`apps/web/src/components/pegawai-form.tsx` & `apps/web/src/pages/pegawai.tsx`):
   - Tambah input opsional **Nama Bank** dan **No. Rekening** di form tambah/ubah pegawai.
2. **Editor SPJ — Identitas Pelaksana** (`apps/web/src/components/st/blok-identitas-pelaksana.tsx`):
   - Saat `format === 'FOLU'`, tampilkan input opsional **Nama Bank** dan **No. Rekening** (di samping/bawah **Nomor bukti**).
   - Saat memilih pegawai dari daftar, `namaBank` dan `noRekening` ikut terisi otomatis.
3. **Halaman Dokumen** (`apps/web/src/pages/dokumen.tsx`):
   - Tambah opsi tab/unduhan **Rekap Pembayaran** saat `opsi.rekap === true` (khusus format FOLU).

## 3. Tata Letak PDF (`apps/web/src/pdf/folu/rekap.tsx`)
- **Ukuran**: A4 Landscape.
- **Header**: Logo FOLU (`LOGO_FOLU_BASE64`), judul **REKAPITULASI PEMBAYARAN PERJALANAN DINAS**, Tahun Anggaran, Kode & Nama Akun (`d.kodeAkun`, `d.namaAkun`), Nomor & Tanggal Surat Tugas (`d.st.nomor`, `d.teksTanggalSt`).
- **Kolom Tabel**:
  `No` | `Nama / NIP` | `No. Bukti` | `Tujuan & Tanggal` | `Uang Harian` | `Transport` | `Penginapan` | `Jumlah Diterima` | `Nama Bank` | `No. Rekening` | `Ket.`
  *(Catatan: jika ada pelaksana dengan `totalRepresentasi > 0`, dapat ditampilkan pada kolom atau baris rincian tambahan agar total baris tetap akurat).*
- **Footer Tabel**: Baris **Jumlah Total** per komponen biaya + total keseluruhan (`d.total`) dan **Terbilang** (`d.terbilang`).
- **Blok Tanda Tangan**:
  - Kiri: **Mengetahui / Menyetujui, Pejabat Pembuat Komitmen** (`d.folu.ppk`)
  - Tengah: **Diperiksa Oleh, Koordinator Teknis** (`d.folu.koordinator`)
  - Kanan: `[Kota], [Tanggal]` — **Pemegang Dana Operasional** (`d.folu.pemegangDana`)

## 4. Integrasi PDF Bundel
- `apps/web/src/pdf/format.ts`: tambah `rekap: false` pada `APBN` dan `rekap: true` pada `FOLU`.
- `apps/web/src/pdf/spj-document.tsx`: tambah `'rekap'` pada `JenisDokumen`; render `<RekapFoluPage d={d} />` pada `jenis === 'rekap'` dan pada `jenis === 'semua'` ketika `opsi.rekap === true`.
