# DESIGN.md SPJAN

Arah visual yang sudah ada di aplikasi (dibaca dari kode, bukan keputusan baru). Status: observed.

<!-- ryux-context:start -->
- **Audience**: staf operator dan admin Direktorat Pengendalian Perhutanan Sosial yang menyusun SPJ perjalanan dinas (dari CLAUDE.md).
- **Why choose it**: tidak diketahui (belum dijawab pengguna).
- **UI direction**: tugas dulu, tenang, padat data (dibaca dari halaman yang ada; belum dikonfirmasi pengguna).
- **Motion direction**: tidak diketahui.
- **Voice and tone**: Bahasa Indonesia lugas, aksi diawali kata kerja ("Unduh PDF", "Tambah pelaksana"), angka `Rp225.000` (CLAUDE.md).
<!-- ryux-context:end -->

## Visual and motion language

```yaml
direction:
  id: spjan-observed
  name: SPJAN task UI
  status: observed
  sources:
    - apps/web/src/index.css
    - apps/web/src/components/ui/field.tsx
    - apps/web/src/pages/dokumen.tsx
  type: Figtree (lokal, dari docs/STATUS.md)
  colour:
    scheme: terang dan gelap lewat token
    primary_light: oklch(0.49 0.21 264)
    background_light: oklch(0.975 0.006 255)
    primary_dark: "#ff4c83"
    background_dark: "#111126"
  shape:
    radius: [0.5rem]
  components: Field (label + kontrol + galat/hint/peringatan), PageHeader, PdfPreview, Alert, Badge, Select, InputTanggal
  signature: penanda Otomatis/Diubah manual pada isian bernilai bawaan SBM
```

## Business rules

- Decided: nilai bawaan dari PMK/SBM, batas hanya peringatan, pengguna tetap bisa mengubah manual (preferensi pengguna).
- Not decided: kelas tiket per status (default belum diverifikasi, lihat CLAUDE.md); harga tiket sebenarnya versus pagu.
