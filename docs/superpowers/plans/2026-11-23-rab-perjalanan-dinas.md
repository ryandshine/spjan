# RAB Perjalanan Dinas Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Halaman `/rab` di SPJAN: form singkat (satu atau lebih pelaksana, satu tujuan, rentang tanggal, tarif tiket/hotel opsional) dengan pratinjau PDF landscape langsung dan tombol "Unduh PDF"; tanpa penyimpanan.

**Architecture:** Logika hitung murni di `packages/shared/src/rab.ts` (`susunRab`, `galatRabForm`, `acuanTarifRab`) memakai `hitungSpj`; dokumen PDF di `apps/web/src/pdf/rab.tsx`; halaman `apps/web/src/pages/rab.tsx` memakai SBM aktif dan pegawai aktif yang sudah ada. Tanpa API, tabel, atau migrasi baru.

**Tech Stack:** TypeScript strict, vitest (shared), React 19, `@react-pdf/renderer`, TanStack Query, Tailwind 4, komponen `components/ui` tulisan tangan.

**Spec:** `docs/superpowers/specs/2026-11-23-rab-design.md` (struktur layar: alternatif A). Arah visual: `DESIGN.md`.

## Global Constraints

- TypeScript strict dengan `noUncheckedIndexedAccess`; impor relatif memakai akhiran `.js` (di `packages/shared`).
- `packages/shared` murni: tanpa akses DB/jaringan, tanpa `Date.now()`.
- Semua angka rupiah bulat. Teks keluaran Bahasa Indonesia; format `Rp225.000` (`formatRp`/`rupiah`).
- File `apps/web/src/pdf/*.tsx` memakai impor relatif (bukan alias `@/`) agar skrip Node bisa menjalankannya.
- Tidak ada tes frontend (konvensi proyek): verifikasi web lewat `tsc`, `eslint`, build, render PDF contoh, dan pemeriksa UI.
- Nilai bawaan dari PMK/SBM; batas hanya peringatan; pengguna tetap bisa mengubah manual.
- Jangan tampilkan data yang sama di dua tempat (total hanya di bar aksi layar sempit; di layar lebar cukup di PDF).
- **Jangan commit, push, atau deploy tanpa persetujuan eksplisit pengguna di tiap gerbang.** Semua langkah "Commit" di bawah berarti: minta persetujuan dulu; bila disetujui, pesan memakai Conventional Commits dan diakhiri `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- Setelah mengubah `packages/shared/src`, jalankan `npm run build` di `packages/shared`.

## File Structure

```
packages/shared/src/rab.ts            Create  susunRab, galatRabForm, acuanTarifRab + tipe
packages/shared/src/rab.test.ts       Create  vitest (tes emas Kepri 6.603.000)
packages/shared/src/index.ts          Modify  export * from "./rab.js"
apps/web/src/pdf/rab.tsx              Create  <RabDocument rab form />, A4 landscape
apps/web/scripts/render-rab.tsx       Modify  tipis: susunRab + RabDocument (+ --rombongan)
apps/web/src/lib/use-tunda.ts         Create  useTunda(nilai, ms) (debounce)
apps/web/src/components/rab/form-rab.tsx   Create  isian form
apps/web/src/pages/rab.tsx            Create  halaman
apps/web/src/App.tsx                  Modify  rute lazy `rab`
apps/web/src/components/app-shell.tsx Modify  menu "RAB Perjalanan Dinas"
docs/STATUS.md                        Modify  catatan pekerjaan
```

Keputusan UI untuk semua tugas web (hasil `finding-patterns`, referensi: `apps/web/src/pages/dokumen.tsx`, level 7 karena dipilih sendiri):
- Halaman dibungkus `div` biasa; header memakai `PageHeader` dengan `rapat`; pratinjau memakai `PdfPreview` dengan tinggi `h-[calc(100vh-11.5rem)] min-h-[560px]`; peringatan memakai `Alert variant="warning"`.
- Isian memakai `Field` (label tertaut `htmlFor`, `mode="wajib"` / `mode="otomatis"`, `error`, `hint`); angka rupiah memakai `RupiahInput` (`components/st/rupiah-input.tsx`, `awalan`); tanggal `InputTanggal`; pilihan `Select` bawaan; saran kota memakai `<datalist>` dari `saranKota` seperti `etape-form.tsx`.
- Toast lewat `sonner` (`toast`), `Toaster` sudah dipasang di `main.tsx`.
- Jangan disalin dari referensi: pemilih dokumen `Segmen/ItemSegmen`, `useParamUrl`, pengambilan foto dokumentasi, `buatNamaFileDokumen` (terikat ST).

---

### Task 1: Logika hitung `susunRab` (shared)

**Files:**
- Create: `packages/shared/src/rab.ts`
- Create: `packages/shared/src/rab.test.ts`
- Modify: `packages/shared/src/index.ts` (tambah `export * from "./rab.js";`)

**Interfaces:**
- Consumes: `hitungSpj(input: SpjInput, sbm: Sbm): SpjHasil`, `paguTiket(sbm, asal, tujuan, kelas)`, `tarifTerminal(sbm, provinsi)`, `norm`, `proper`, `formatRp`, `parseTanggal`, `selisihHari`, `rentangSptb`, `STATUS_LABEL`.
- Produces (dipakai Task 2 dan 4):
  - `interface RabPelaksanaForm { nama: string; nip: string; jabatan: string; status: StatusKode | null }`
  - `interface RabForm { kotaKedudukan: string; provinsiKedudukan: string; provinsiTujuan: string; kotaTujuan: string; berangkat: string; pulang: string; pelaksana: RabPelaksanaForm[]; tarifTiketPp: number | null; tarifHotel: number | null }`
  - `interface RabHasil { spj: SpjInput; hasil: SpjHasil; tahunAnggaran: number; lamaHari: number; malam: number; tanggalTeks: string; dasar: string[]; peringatan: string[] }`
  - `type GalatRab = Partial<Record<"pelaksana" | "provinsiTujuan" | "kotaTujuan" | "berangkat" | "pulang", string>>`
  - `susunRab(form: RabForm, sbm: Sbm, dasarHukum?: string): RabHasil`
  - `galatRabForm(form: RabForm): GalatRab`
  - `acuanTarifRab(form: RabForm, sbm: Sbm): { paguTiketPp: number | null; tarifHotelSbm: number | null }`
  - `pelaksanaRabKosong(): RabPelaksanaForm`

- [ ] **Step 1: Tulis tes yang gagal**

`packages/shared/src/rab.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { SBM_2026 } from "./data/sbm-2026.js";
import { acuanTarifRab, galatRabForm, pelaksanaRabKosong, susunRab, type RabForm, type RabPelaksanaForm } from "./rab.js";
import { formatRp } from "./teks.js";

const riandi: RabPelaksanaForm = {
  nama: "Riandi Eko Priantoro, S.Kom.",
  nip: "198404212023211020",
  jabatan: "Pranata Komputer Ahli Pertama",
  status: "ESELON_IV_GOL_III_II_I",
};
const resa: RabPelaksanaForm = {
  nama: "R Resa Adam Gunawan, S.T.",
  nip: "199508222023211008",
  jabatan: "Surveyor Pemetaan Ahli Pertama",
  status: "ESELON_IV_GOL_III_II_I",
};

const kepri: RabForm = {
  kotaKedudukan: "Jakarta",
  provinsiKedudukan: "D.K.I. JAKARTA",
  provinsiTujuan: "Kepulauan Riau",
  kotaTujuan: "Batam",
  berangkat: "2026-11-25",
  pulang: "2026-11-27",
  pelaksana: [riandi],
  tarifTiketPp: null,
  tarifHotel: null,
};

describe("susunRab - kasus emas Kepulauan Riau", () => {
  it("Riandi, Batam, 25-27 November 2026: total 6.603.000", () => {
    const r = susunRab(kepri, SBM_2026, "PMK 32 Tahun 2025");
    const h = r.hasil.pelaksana[0]!;
    expect(r.lamaHari).toBe(3);
    expect(r.malam).toBe(2);
    expect(r.tanggalTeks).toBe("25 s.d. 27 November 2026");
    expect(r.tahunAnggaran).toBe(2026);
    expect(h.totalTransport).toBe(3_909_000);
    expect(h.totalUangHarian).toBe(1_110_000);
    expect(h.totalPenginapan).toBe(1_584_000);
    expect(h.total).toBe(6_603_000);
    expect(r.hasil.total).toBe(6_603_000);
    expect(r.peringatan).toEqual([]);
    expect(r.dasar.length).toBeGreaterThanOrEqual(5);
    expect(r.dasar.join(" ")).toContain("PMK 32 Tahun 2025");
  });

  it("tarif tiket manual menggantikan pagu dan melebihi pagu = peringatan", () => {
    const r = susunRab({ ...kepri, tarifTiketPp: 4_000_000 }, SBM_2026);
    expect(r.hasil.pelaksana[0]!.totalTransport).toBe(4_000_000 + 500_000 + 318_000);
    expect(r.peringatan.some((p) => p.includes("melebihi pagu SBM") && p.includes(formatRp(3_091_000)))).toBe(true);
  });

  it("tarif hotel manual dipakai untuk semua malam", () => {
    const r = susunRab({ ...kepri, tarifHotel: 1_000_000 }, SBM_2026);
    expect(r.hasil.pelaksana[0]!.totalPenginapan).toBe(2_000_000);
  });

  it("rute tiket tidak ada di SBM: baris tiket dilewati dan ada peringatan", () => {
    const r = susunRab({ ...kepri, kotaTujuan: "Kota Tidak Ada" }, SBM_2026);
    expect(r.hasil.pelaksana[0]!.total).toBe(500_000 + 318_000 + 1_110_000 + 1_584_000);
    expect(r.peringatan.some((p) => p.includes("tidak ada di SBM"))).toBe(true);
  });

  it("dua pelaksana dengan status sama: total dua kali lipat, peringatan diberi nama", () => {
    const r = susunRab({ ...kepri, pelaksana: [riandi, resa], tarifTiketPp: 4_000_000 }, SBM_2026);
    expect(r.spj.pelaksana).toHaveLength(2);
    expect(r.hasil.total).toBe(2 * (4_000_000 + 500_000 + 318_000 + 1_110_000 + 1_584_000));
    expect(r.peringatan.some((p) => p.startsWith(`${riandi.nama}: `))).toBe(true);
  });

  it("satu hari tanpa menginap: 0 malam, tidak ada biaya penginapan", () => {
    const r = susunRab({ ...kepri, pulang: "2026-11-25" }, SBM_2026);
    expect(r.lamaHari).toBe(1);
    expect(r.malam).toBe(0);
    expect(r.hasil.pelaksana[0]!.totalPenginapan).toBe(0);
  });
});

describe("acuanTarifRab", () => {
  it("memberi pagu tiket PP dan tarif hotel SBM dari pelaksana pertama", () => {
    expect(acuanTarifRab(kepri, SBM_2026)).toEqual({ paguTiketPp: 3_091_000, tarifHotelSbm: 792_000 });
  });

  it("tanpa pelaksana atau kota: kosong", () => {
    expect(acuanTarifRab({ ...kepri, pelaksana: [], kotaTujuan: "" }, SBM_2026)).toEqual({ paguTiketPp: null, tarifHotelSbm: null });
  });
});

describe("galatRabForm", () => {
  it("form lengkap: tanpa galat", () => {
    expect(galatRabForm(kepri)).toEqual({});
  });

  it("form kosong: semua isian wajib bergalat", () => {
    const galat = galatRabForm({ ...kepri, provinsiTujuan: "", kotaTujuan: "", berangkat: "", pulang: "", pelaksana: [pelaksanaRabKosong()] });
    expect(Object.keys(galat).sort()).toEqual(["berangkat", "kotaTujuan", "pelaksana", "provinsiTujuan", "pulang"]);
  });

  it("pulang sebelum berangkat", () => {
    expect(galatRabForm({ ...kepri, berangkat: "2026-11-27", pulang: "2026-11-25" }).pulang).toBe("Tanggal pulang tidak boleh sebelum berangkat.");
  });
});
```

- [ ] **Step 2: Jalankan tes, pastikan gagal**

Run: `cd packages/shared && npx vitest run src/rab.test.ts`
Expected: FAIL (modul `./rab.js` belum ada).

- [ ] **Step 3: Tulis implementasi minimal**

`packages/shared/src/rab.ts`:

```ts
import { hitungSpj } from "./hitung.js";
import { paguTiket, tarifTerminal } from "./pagu.js";
import { formatRp, norm, parseTanggal, proper, rentangSptb, selisihHari } from "./teks.js";
import { STATUS_LABEL, type BiayaInput, type KodePeringatan, type PelaksanaInput, type Sbm, type SpjHasil, type SpjInput, type StatusKode } from "./types.js";

export interface RabPelaksanaForm {
  nama: string;
  nip: string;
  jabatan: string;
  status: StatusKode | null;
}

export interface RabForm {
  kotaKedudukan: string;
  /** Kunci provinsi tempat kedudukan, mis. "D.K.I. JAKARTA". */
  provinsiKedudukan: string;
  provinsiTujuan: string;
  kotaTujuan: string;
  /** YYYY-MM-DD */
  berangkat: string;
  /** YYYY-MM-DD */
  pulang: string;
  pelaksana: RabPelaksanaForm[];
  /** Tarif tiket pergi-pulang per orang; null = pagu SBM. */
  tarifTiketPp: number | null;
  /** Tarif hotel per malam; null = tarif SBM menurut status pegawai. */
  tarifHotel: number | null;
}

export interface RabHasil {
  spj: SpjInput;
  hasil: SpjHasil;
  tahunAnggaran: number;
  lamaHari: number;
  malam: number;
  /** "25 s.d. 27 November 2026" */
  tanggalTeks: string;
  /** Baris "Dasar perhitungan" untuk dokumen. */
  dasar: string[];
  /** Peringatan tidak memblokir (pagu tidak ada, tarif melebihi SBM, dst.). */
  peringatan: string[];
}

export type GalatRab = Partial<Record<"pelaksana" | "provinsiTujuan" | "kotaTujuan" | "berangkat" | "pulang", string>>;

export const pelaksanaRabKosong = (): RabPelaksanaForm => ({ nama: "", nip: "", jabatan: "", status: null });

/** Peringatan mesin hitung yang berlaku untuk RAB (nomor SPD, nomor ST, dan kartu penginapan tidak relevan). */
const KODE_RELEVAN: ReadonlySet<KodePeringatan> = new Set<KodePeringatan>([
  "TANGGAL_SALAH",
  "STATUS_PEGAWAI_KOSONG",
  "NIP_KOSONG",
  "TARIF_HOTEL_KOSONG",
  "HOTEL_MELEBIHI_BATAS",
  "TIKET_KOTA_SAMA",
  "TUJUAN_KOSONG",
  "UANG_HARIAN_MELEBIHI_SBM",
]);

/** Kelas tiket, pagu tiket PP, dan tarif hotel SBM untuk satu status pegawai. */
function acuanStatus(status: StatusKode | null, form: RabForm, sbm: Sbm) {
  const konf = status ? sbm.statusKonfigurasi[status] : undefined;
  const kelas = konf?.kelasTiket ?? "Ekonomi";
  const pagu = form.kotaTujuan.trim() ? paguTiket(sbm, form.kotaKedudukan, form.kotaTujuan, kelas) : null;
  const hotel = konf ? (sbm.penginapan[norm(form.provinsiTujuan)]?.[konf.kolomHotel - 1] ?? null) : null;
  return { kelas, pagu, hotel };
}

/** Nilai acuan (placeholder isian tarif): pelaksana pertama. */
export function acuanTarifRab(form: RabForm, sbm: Sbm): { paguTiketPp: number | null; tarifHotelSbm: number | null } {
  const a = acuanStatus(form.pelaksana[0]?.status ?? null, form, sbm);
  return { paguTiketPp: form.pelaksana[0] ? a.pagu : null, tarifHotelSbm: a.hotel };
}

export function galatRabForm(form: RabForm): GalatRab {
  const galat: GalatRab = {};
  if (form.pelaksana.length === 0 || form.pelaksana.some((p) => p.nama.trim() === "")) galat.pelaksana = "Pilih pegawai untuk setiap pelaksana.";
  if (form.provinsiTujuan.trim() === "") galat.provinsiTujuan = "Pilih provinsi tujuan.";
  if (form.kotaTujuan.trim() === "") galat.kotaTujuan = "Isi kota tujuan.";
  const a = parseTanggal(form.berangkat);
  const b = parseTanggal(form.pulang);
  if (!a) galat.berangkat = "Isi tanggal berangkat.";
  if (!b) galat.pulang = "Isi tanggal pulang.";
  else if (a && selisihHari(a, b) < 0) galat.pulang = "Tanggal pulang tidak boleh sebelum berangkat.";
  return galat;
}

/** Menyusun RAB satu tujuan untuk satu pelaksana atau lebih. Form diasumsikan lolos `galatRabForm`. */
export function susunRab(form: RabForm, sbm: Sbm, dasarHukum = ""): RabHasil {
  const tujuan = norm(form.provinsiTujuan);
  const a = parseTanggal(form.berangkat);
  const b = parseTanggal(form.pulang);
  const lamaHari = a && b ? Math.max(selisihHari(a, b) + 1, 0) : 0;
  const malam = Math.max(lamaHari - 1, 0);
  const taksiKedudukan = tarifTerminal(sbm, form.provinsiKedudukan);
  const taksiTujuan = tarifTerminal(sbm, form.provinsiTujuan);

  const rincian = form.pelaksana.map((p) => {
    const acuan = acuanStatus(p.status, form, sbm);
    const tiketPp = form.tarifTiketPp ?? acuan.pagu;
    const biaya: BiayaInput[] = [];
    if (tiketPp !== null) {
      biaya.push({ jenis: "TIKET_PERGI", tarif: Math.ceil(tiketPp / 2), etapeIndex: 0 });
      biaya.push({ jenis: "TIKET_KEMBALI", tarif: Math.floor(tiketPp / 2) });
    }
    if (taksiKedudukan !== undefined) biaya.push({ jenis: "TAKSI_KEDUDUKAN", tarif: taksiKedudukan, qty: 2 });
    if (taksiTujuan !== undefined) biaya.push({ jenis: "TAKSI_TERMINAL", provinsi: tujuan, tarif: taksiTujuan, qty: 2 });
    const input: PelaksanaInput = {
      nama: p.nama,
      nip: p.nip,
      jabatan: p.jabatan,
      status: p.status,
      etape: [
        {
          provinsi: tujuan,
          kota: form.kotaTujuan,
          kegiatan: `Perjalanan dinas ke Provinsi ${proper(form.provinsiTujuan)}`,
          berangkat: form.berangkat,
          pulang: form.pulang,
          hotelNama: "Hotel",
          hotelTarif: form.tarifHotel ?? acuan.hotel,
        },
      ],
      biaya,
    };
    return { input, acuan, tiketPp };
  });

  const spj: SpjInput = {
    nomorSt: "",
    tanggalSt: form.berangkat,
    kotaKedudukan: form.kotaKedudukan,
    provinsiKedudukan: form.provinsiKedudukan,
    pelaksana: rincian.map((r) => r.input),
  };
  const hasil = hitungSpj(spj, sbm);

  const peringatan = new Set<string>();
  const banyak = form.pelaksana.length > 1;
  hasil.pelaksana.forEach((h, i) => {
    const r = rincian[i]!;
    const awalan = banyak ? `${h.nama}: ` : "";
    if (form.tarifTiketPp === null && r.acuan.pagu === null) {
      peringatan.add(`${awalan}Pagu tiket ${form.kotaKedudukan} ke ${form.kotaTujuan} tidak ada di SBM; isi tarif tiket manual.`);
    }
    if (form.tarifTiketPp !== null && r.acuan.pagu !== null && form.tarifTiketPp > r.acuan.pagu) {
      peringatan.add(`${awalan}Tarif tiket ${formatRp(form.tarifTiketPp)} melebihi pagu SBM ${formatRp(r.acuan.pagu)}.`);
    }
    for (const w of h.peringatan) if (KODE_RELEVAN.has(w.kode)) peringatan.add(`${awalan}${w.pesan}`);
  });
  if (taksiKedudukan === undefined) peringatan.add(`Pagu taksi di ${form.kotaKedudukan} tidak ada di SBM; biaya taksi tempat kedudukan tidak dihitung.`);
  if (taksiTujuan === undefined) peringatan.add(`Pagu taksi di Provinsi ${proper(form.provinsiTujuan)} tidak ada di SBM; biaya taksi tujuan tidak dihitung.`);

  const label = dasarHukum ? `SBM ${sbm.tahunAnggaran} (${dasarHukum})` : `SBM ${sbm.tahunAnggaran}`;
  const dasar: string[] = [];
  const uangHarian = sbm.uangHarian[tujuan]?.luarKota;
  if (uangHarian !== undefined) dasar.push(`Uang harian: ${label}, luar kota, Provinsi ${proper(form.provinsiTujuan)}, ${formatRp(uangHarian)} per hari.`);
  const statusUnik = [...new Set(rincian.map((r, i) => `${form.pelaksana[i]!.status ?? ""}|${r.acuan.hotel ?? ""}`))];
  const hotelTeks = statusUnik
    .map((k) => {
      const [status, tarif] = k.split("|");
      const nama = status ? STATUS_LABEL[status as StatusKode] : "status belum diisi";
      return tarif ? `${nama} ${formatRp(Number(tarif))}` : nama;
    })
    .join("; ");
  dasar.push(
    form.tarifHotel !== null
      ? `Penginapan: tarif per malam diisi manual ${formatRp(form.tarifHotel)} (pagu ${label}, Provinsi ${proper(form.provinsiTujuan)}: ${hotelTeks}).`
      : `Penginapan: pagu ${label} Provinsi ${proper(form.provinsiTujuan)} per malam: ${hotelTeks}.`,
  );
  const pagu0 = rincian[0]?.acuan;
  dasar.push(
    form.tarifTiketPp !== null
      ? `Tiket pesawat: tarif pergi-pulang diisi manual ${formatRp(form.tarifTiketPp)}; harga sebenarnya mengikuti bukti pembelian.`
      : pagu0?.pagu != null
        ? `Tiket pesawat: pagu tiket pergi-pulang ${form.kotaKedudukan}-${form.kotaTujuan} kelas ${pagu0.kelas.toLowerCase()} ${formatRp(pagu0.pagu)}; harga sebenarnya mengikuti bukti pembelian.`
        : "Tiket pesawat: pagu tidak tersedia di SBM; harga sebenarnya mengikuti bukti pembelian.",
  );
  dasar.push(`Taksi: tarif pagu ${label} untuk tempat kedudukan dan tujuan, pergi-pulang.`);
  dasar.push("Angka di atas adalah rencana (estimasi) dan dapat berubah menurut harga riil saat pelaksanaan.");

  return {
    spj,
    hasil,
    tahunAnggaran: sbm.tahunAnggaran,
    lamaHari,
    malam,
    tanggalTeks: a && b ? rentangSptb(a, b) : "",
    dasar,
    peringatan: [...peringatan],
  };
}
```

Tambahkan ke `packages/shared/src/index.ts` setelah baris `export * from "./hitung.js";`:

```ts
export * from "./rab.js";
```

- [ ] **Step 4: Jalankan tes, pastikan lolos**

Run: `cd packages/shared && npx vitest run src/rab.test.ts && npm run lint`
Expected: PASS semua. Bila ada tes yang gagal karena perilaku mesin (mis. peringatan tambahan yang tak terduga untuk 1 hari), baca keluaran mesin, perbaiki **kode** bila itu bug RAB, dan perbarui tes hanya bila harapan tes yang keliru; catat di laporan.

- [ ] **Step 5: Build shared dan jalankan seluruh tes shared**

Run: `cd packages/shared && npm run build && npm run test`
Expected: PASS, tidak ada tes lama yang rusak.

- [ ] **Step 6: Commit (hanya dengan persetujuan pengguna)**

```bash
git add packages/shared/src/rab.ts packages/shared/src/rab.test.ts packages/shared/src/index.ts
git commit -m "feat(shared): tambah susunRab untuk RAB perjalanan dinas"
```

---

### Task 2: Dokumen PDF `RabDocument` dan skrip render

**Files:**
- Create: `apps/web/src/pdf/rab.tsx`
- Modify: `apps/web/scripts/render-rab.tsx` (ganti isi seluruhnya)

**Interfaces:**
- Consumes (dari Task 1): `RabHasil`, `RabForm`, `susunRab`, `pelaksanaRabKosong`; dari shared juga `BarisBiaya`, `PelaksanaHasil`, `formatAngka`; dari `./fonts`: `PDF_FONT`, `daftarkanFont`.
- Produces: `RabDocument({ rab, form }: { rab: RabHasil; form: RabForm })` mengembalikan elemen `<Document>` (A4 landscape) siap `pdf(...)` atau `renderToFile`.

Aturan tata letak (skill `react-pdf-layout`): tanpa `fixed` pada kepala tabel (tiap pelaksana punya halaman sendiri); `wrap={false}` hanya pada baris dan blok total+terbilang; blok "Dasar perhitungan" mengalir bebas; tidak ada `flex`/tinggi tetap pada `Text` yang bertumpuk.

- [ ] **Step 1: Tulis `apps/web/src/pdf/rab.tsx`**

```tsx
import { Document, Page, StyleSheet, Text, View } from '@react-pdf/renderer'
import { formatAngka, proper, type BarisBiaya, type PelaksanaHasil, type RabForm, type RabHasil } from '@spjan/shared'

import { PDF_FONT } from './fonts'

const B = '0.75pt solid #000'
const KOL = { no: 30, vol: 46, sat: 56, harga: 92, jumlah: 100, ket: 190 }
const s = StyleSheet.create({
  page: { paddingTop: 34, paddingBottom: 34, paddingHorizontal: 42, fontFamily: PDF_FONT, fontSize: 10, lineHeight: 1.25 },
  judul: { textAlign: 'center', fontWeight: 700, fontSize: 13 },
  subjudul: { textAlign: 'center', fontSize: 10.5, marginTop: 2, marginBottom: 12 },
  info: { flexDirection: 'row' },
  infoLabel: { width: 110 },
  infoTitik: { width: 12 },
  baris: { flexDirection: 'row' },
  sel: { paddingHorizontal: 5, paddingVertical: 3, borderLeft: B },
  kanan: { textAlign: 'right' },
  tengah: { textAlign: 'center' },
})

function Sel({ lebar, rata, children, tebal }: { lebar?: number; rata?: 'kanan' | 'tengah'; children?: React.ReactNode; tebal?: boolean }) {
  return (
    <View style={[s.sel, lebar ? { width: lebar } : { flex: 1 }]}>
      <Text style={[rata === 'kanan' ? s.kanan : {}, rata === 'tengah' ? s.tengah : {}, tebal ? { fontWeight: 700 } : {}]}>{children}</Text>
    </View>
  )
}

function KepalaTabel() {
  const x = { fontWeight: 700 as const }
  return (
    <View style={[s.baris, { borderTop: B, borderBottom: B, borderRight: B, backgroundColor: '#e6e6e6' }]}>
      <View style={{ width: KOL.no, borderLeft: B, paddingVertical: 4 }}><Text style={[s.tengah, x]}>No.</Text></View>
      <Sel tebal rata="tengah">Uraian</Sel>
      <Sel lebar={KOL.vol} tebal rata="tengah">Volume</Sel>
      <Sel lebar={KOL.sat} tebal rata="tengah">Satuan</Sel>
      <Sel lebar={KOL.harga} tebal rata="tengah">Harga Satuan (Rp)</Sel>
      <Sel lebar={KOL.jumlah} tebal rata="tengah">Jumlah (Rp)</Sel>
      <Sel lebar={KOL.ket} tebal rata="tengah">Keterangan</Sel>
    </View>
  )
}

/** Teks baris hasil hitung ditujukan untuk SPJ ("Bukti terlampir"); untuk rencana disesuaikan. */
function untukRencana(b: BarisBiaya): BarisBiaya {
  const taksi = b.uraian.startsWith('Taksi')
  return {
    ...b,
    uraian: b.uraian || 'Uang harian luar kota',
    satuan: b.satuan ?? (taksi ? 'PP' : 'tiket'),
    keterangan: b.keterangan.replace(/,?\s*Bukti terlampir/, '').trim() || (b.uraian.startsWith('Tiket') ? 'Pagu SBM, ekonomi' : taksi ? 'Pagu SBM' : ''),
  }
}

function BarisData({ no, b: asli }: { no: string; b: BarisBiaya }) {
  const b = untukRencana(asli)
  const volume = b.qty ?? 1
  const harga = b.qty ? (b.tarif ?? 0) : b.jumlah
  return (
    <View style={[s.baris, { borderBottom: B, borderRight: B }]} wrap={false}>
      <View style={{ width: KOL.no, borderLeft: B, paddingHorizontal: 5, paddingVertical: 3 }}><Text style={s.tengah}>{no}</Text></View>
      <Sel>{b.uraian || '-'}</Sel>
      <Sel lebar={KOL.vol} rata="tengah">{volume}</Sel>
      <Sel lebar={KOL.sat} rata="tengah">{b.satuan ?? 'tiket'}</Sel>
      <Sel lebar={KOL.harga} rata="kanan">{formatAngka(harga)}</Sel>
      <Sel lebar={KOL.jumlah} rata="kanan">{formatAngka(b.jumlah)}</Sel>
      <Sel lebar={KOL.ket}>{b.keterangan}</Sel>
    </View>
  )
}

function Judul({ no, teks, jumlah }: { no: string; teks: string; jumlah: number }) {
  return (
    <View style={[s.baris, { borderBottom: B, borderRight: B, backgroundColor: '#f3f3f3' }]} wrap={false}>
      <View style={{ width: KOL.no, borderLeft: B, paddingHorizontal: 5, paddingVertical: 3 }}><Text style={[s.tengah, { fontWeight: 700 }]}>{no}</Text></View>
      <Sel tebal>{teks}</Sel>
      <Sel lebar={KOL.vol} />
      <Sel lebar={KOL.sat} />
      <Sel lebar={KOL.harga} />
      <Sel lebar={KOL.jumlah} rata="kanan" tebal>{formatAngka(jumlah)}</Sel>
      <Sel lebar={KOL.ket} />
    </View>
  )
}

function BarisJumlah({ teks, jumlah }: { teks: string; jumlah: number }) {
  return (
    <View style={[s.baris, { borderBottom: B, borderRight: B, backgroundColor: '#e6e6e6' }]}>
      <View style={{ width: KOL.no + KOL.vol + KOL.sat + KOL.harga, borderLeft: B, paddingHorizontal: 5, paddingVertical: 4, flexGrow: 1 }}>
        <Text style={[s.kanan, { fontWeight: 700 }]}>{teks}</Text>
      </View>
      <Sel lebar={KOL.jumlah} rata="kanan" tebal>{formatAngka(jumlah)}</Sel>
      <Sel lebar={KOL.ket} />
    </View>
  )
}

function kelompok(p: PelaksanaHasil) {
  return [
    { judul: 'Biaya transportasi', baris: p.transport, jumlah: p.totalTransport },
    { judul: 'Uang harian', baris: [...p.uangHarian, ...p.representasi], jumlah: p.totalUangHarian + p.totalRepresentasi },
    { judul: 'Biaya penginapan', baris: p.penginapan, jumlah: p.totalPenginapan },
  ].filter((k) => k.baris.length > 0)
}

function Info({ baris }: { baris: [string, string][] }) {
  return (
    <View style={{ marginBottom: 10 }}>
      {baris.map(([label, nilai]) => (
        <View key={label} style={s.info}>
          <Text style={s.infoLabel}>{label}</Text>
          <Text style={s.infoTitik}>:</Text>
          <Text style={{ flex: 1 }}>{nilai}</Text>
        </View>
      ))}
    </View>
  )
}

function Dasar({ dasar }: { dasar: string[] }) {
  return (
    <View style={{ marginTop: 12 }}>
      <Text style={{ fontWeight: 700, marginBottom: 2 }}>Dasar perhitungan</Text>
      {dasar.map((t, i) => (
        <Text key={i}>{i + 1}. {t}</Text>
      ))}
    </View>
  )
}

function Kepala({ rab }: { rab: RabHasil }) {
  return (
    <>
      <Text style={s.judul}>RENCANA ANGGARAN BIAYA PERJALANAN DINAS</Text>
      <Text style={s.subjudul}>Direktorat Pengendalian Perhutanan Sosial · Tahun Anggaran {rab.tahunAnggaran}</Text>
    </>
  )
}

/** RAB perjalanan dinas, A4 landscape. Satu halaman per pelaksana; bila lebih dari satu, ditutup halaman rekapitulasi. */
export function RabDocument({ rab, form }: { rab: RabHasil; form: RabForm }) {
  const pelaksana = rab.hasil.pelaksana
  const banyak = pelaksana.length > 1
  const tujuan: [string, string][] = [
    ['Tujuan', `Provinsi ${proper(form.provinsiTujuan)} (dihitung ${form.kotaTujuan})`],
    ['Tanggal pelaksanaan', `${rab.tanggalTeks} (${rab.lamaHari} hari, ${rab.malam} malam)`],
    ['Tempat kedudukan', form.kotaKedudukan],
  ]
  const judulBerkas = `RAB Perjalanan Dinas ${proper(form.provinsiTujuan)}${banyak ? '' : ` - ${pelaksana[0]?.nama ?? ''}`}`

  return (
    <Document title={judulBerkas} author="SPJAN" language="id">
      {pelaksana.map((p, i) => (
        <Page key={i} size="A4" orientation="landscape" style={s.page}>
          <Kepala rab={rab} />
          <Info
            baris={[
              [banyak ? `Pelaksana ${i + 1}` : 'Nama pelaksana', p.nama],
              ['NIP', p.nip],
              ['Jabatan', p.jabatan],
              ...tujuan,
            ]}
          />
          <KepalaTabel />
          {kelompok(p).map((k, j) => (
            <View key={k.judul}>
              <Judul no={String.fromCharCode(65 + j)} teks={k.judul} jumlah={k.jumlah} />
              {k.baris.map((b, n) => (
                <BarisData key={n} no={String(n + 1)} b={b} />
              ))}
            </View>
          ))}
          <View wrap={false}>
            <BarisJumlah teks={banyak ? `JUMLAH ${p.nama.toUpperCase()}` : 'TOTAL ESTIMASI BIAYA'} jumlah={p.total} />
            {banyak ? null : (
              <Text style={{ marginTop: 6 }}>
                <Text style={{ fontWeight: 700 }}>Terbilang : </Text>
                {p.terbilang}
              </Text>
            )}
          </View>
          {banyak ? null : <Dasar dasar={rab.dasar} />}
        </Page>
      ))}
      {banyak ? (
        <Page size="A4" orientation="landscape" style={s.page}>
          <Kepala rab={rab} />
          <Text style={{ fontWeight: 700, marginBottom: 6 }}>Rekapitulasi</Text>
          <Info baris={tujuan} />
          <View style={[s.baris, { borderTop: B, borderBottom: B, borderRight: B, backgroundColor: '#e6e6e6' }]}>
            <View style={{ width: KOL.no, borderLeft: B, paddingVertical: 4 }}><Text style={[s.tengah, { fontWeight: 700 }]}>No.</Text></View>
            <Sel tebal rata="tengah">Nama pelaksana</Sel>
            <Sel lebar={KOL.jumlah} tebal rata="tengah">Jumlah (Rp)</Sel>
          </View>
          {pelaksana.map((p, i) => (
            <View key={i} style={[s.baris, { borderBottom: B, borderRight: B }]} wrap={false}>
              <View style={{ width: KOL.no, borderLeft: B, paddingHorizontal: 5, paddingVertical: 3 }}><Text style={s.tengah}>{i + 1}</Text></View>
              <Sel>{p.nama}</Sel>
              <Sel lebar={KOL.jumlah} rata="kanan">{formatAngka(p.total)}</Sel>
            </View>
          ))}
          <View wrap={false}>
            <View style={[s.baris, { borderBottom: B, borderRight: B, backgroundColor: '#e6e6e6' }]}>
              <View style={{ width: KOL.no, borderLeft: B, paddingVertical: 4 }} />
              <Sel tebal rata="kanan">TOTAL ESTIMASI BIAYA</Sel>
              <Sel lebar={KOL.jumlah} rata="kanan" tebal>{formatAngka(rab.hasil.total)}</Sel>
            </View>
            <Text style={{ marginTop: 6 }}>
              <Text style={{ fontWeight: 700 }}>Terbilang : </Text>
              {rab.hasil.terbilang}
            </Text>
          </View>
          <Dasar dasar={rab.dasar} />
        </Page>
      ) : null}
    </Document>
  )
}
```

- [ ] **Step 2: Ganti isi `apps/web/scripts/render-rab.tsx`**

```tsx
// Membuat RAB perjalanan dinas contoh (Kepulauan Riau, 25-27 November 2026) sebagai PDF A4 landscape.
// Pakai: npx tsx --tsconfig tsconfig.scripts.json scripts/render-rab.tsx [berkasKeluaran.pdf] [--rombongan]
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { renderToFile } from '@react-pdf/renderer'

import { SBM_2026, susunRab, type RabForm, type RabPelaksanaForm } from '@spjan/shared'

import { daftarkanFont } from '../src/pdf/fonts'
import { RabDocument } from '../src/pdf/rab'

const aku = path.dirname(fileURLToPath(import.meta.url))
const args = process.argv.slice(2)
const rombongan = args.includes('--rombongan')
const keluar = path.resolve(args.find((a) => !a.startsWith('--')) ?? '/tmp/rab-kepri.pdf')
daftarkanFont(path.resolve(aku, '../public/fonts'))

const riandi: RabPelaksanaForm = {
  nama: 'Riandi Eko Priantoro, S.Kom.',
  nip: '198404212023211020',
  jabatan: 'Pranata Komputer Ahli Pertama',
  status: 'ESELON_IV_GOL_III_II_I',
}
const tambahan: RabPelaksanaForm[] = [
  { nama: 'R Resa Adam Gunawan, S.T.', nip: '199508222023211008', jabatan: 'Surveyor Pemetaan Ahli Pertama', status: 'ESELON_IV_GOL_III_II_I' },
  { nama: 'Pejabat Contoh Dengan Nama Yang Sangat Panjang Sekali Untuk Menguji Pembungkusan Baris, M.Si., M.Sc.', nip: '197001011990011001', jabatan: 'Direktur Pengendalian Perhutanan Sosial', status: 'ESELON_II' },
]

const form: RabForm = {
  kotaKedudukan: 'Jakarta',
  provinsiKedudukan: 'D.K.I. JAKARTA',
  provinsiTujuan: 'Kepulauan Riau',
  kotaTujuan: 'Batam',
  berangkat: '2026-11-25',
  pulang: '2026-11-27',
  pelaksana: rombongan ? [riandi, ...tambahan] : [riandi],
  tarifTiketPp: null,
  tarifHotel: null,
}

const rab = susunRab(form, SBM_2026, 'PMK 32 Tahun 2025')
await renderToFile(<RabDocument rab={rab} form={form} />, keluar)
console.log('ditulis', keluar, 'total', rab.hasil.total, 'peringatan', rab.peringatan)
```

- [ ] **Step 3: Render kasus tunggal dan bandingkan dengan RAB yang sudah disetujui**

Run: `cd apps/web && npx tsx --tsconfig tsconfig.scripts.json scripts/render-rab.tsx /tmp/rab/uji-tunggal.pdf && pdfinfo /tmp/rab/uji-tunggal.pdf | grep -E "Pages|Page size" && pdftoppm -r 80 -png /tmp/rab/uji-tunggal.pdf /tmp/rab/ut`
Expected: `total 6603000`, `Pages: 1`, `Page size: 841.89 x 595.28 pts`. Lihat `/tmp/rab/ut-1.png`: tabel A/B/C, total 6.603.000, terbilang "Enam Juta Enam Ratus Tiga Ribu Rupiah", 5 baris dasar perhitungan tidak terpotong.

- [ ] **Step 4: Render kasus rombongan (kasus panjang)**

Run: `cd apps/web && npx tsx --tsconfig tsconfig.scripts.json scripts/render-rab.tsx /tmp/rab/uji-rombongan.pdf --rombongan && pdfinfo /tmp/rab/uji-rombongan.pdf | grep Pages && pdftoppm -r 70 -png /tmp/rab/uji-rombongan.pdf /tmp/rab/ur`
Expected: 4 halaman (3 pelaksana + rekapitulasi); nama panjang membungkus di sel tanpa menimpa kolom lain; tidak ada judul kelompok terdampar sendirian di dasar halaman; halaman rekapitulasi memuat total keseluruhan, terbilang, dan dasar perhitungan. Bila ada tumpang tindih atau baris terpecah, perbaiki sesuai `react-pdf-layout` dan render ulang.

- [ ] **Step 5: Lint dan typecheck web**

Run: `cd apps/web && npx tsc -b && npx eslint src/pdf/rab.tsx scripts/render-rab.tsx`
Expected: tanpa galat.

- [ ] **Step 6: Commit (hanya dengan persetujuan pengguna)**

```bash
git add apps/web/src/pdf/rab.tsx apps/web/scripts/render-rab.tsx
git commit -m "feat(web): dokumen PDF RAB landscape dan skrip render"
```

---

### Task 3: Kalibrasi pemeriksa UI (sekali, sebelum halaman dibangun)

**Files:** tidak ada di repositori. Salinan kerja di scratchpad sesi.

**Interfaces:** Consumes: skill `ui-consistency:verifying` dan `../verifying/calibration.md` di folder skill itu. Produces: pernyataan "pemeriksa melihat" atau "pemeriksa buta untuk X" yang dipakai Task 4 langkah pemeriksaan.

- [ ] **Step 1:** Baca `calibration.md` pada skill `ui-consistency:verifying`, lalu salin `apps/web/src/pages/dokumen.tsx` ke direktori kosong di scratchpad (di luar repo) dan tanamkan satu perbedaan sengaja: ganti `<PageHeader ... rapat .../>` menjadi tag `<h1>` biasa dengan kelas kustom.
- [ ] **Step 2:** Jalankan pemeriksa (agen terpisah yang memegang skill `ui-consistency:verifying`) terhadap salinan itu dengan checklist halaman Dokumen; agen ini **bukan** agen yang menulis `pages/rab.tsx`.
- [ ] **Step 3:** Bila perbedaan tertanam tidak dilaporkan, **berhenti** dan laporkan ke pengguna bahwa pemeriksa buta untuk posisi itu. Bila dilaporkan, catat "terkalibrasi" dan simpan id agen pemeriksa untuk Task 4.

---

### Task 4: Halaman `/rab`

**Files:**
- Create: `apps/web/src/lib/use-tunda.ts`
- Create: `apps/web/src/components/rab/form-rab.tsx`
- Create: `apps/web/src/pages/rab.tsx`
- Modify: `apps/web/src/App.tsx` (rute `rab`, impor lazy)
- Modify: `apps/web/src/components/app-shell.tsx` (menu `NAV`)

**Interfaces:**
- Consumes (Task 1 dan 2): `RabForm`, `RabPelaksanaForm`, `GalatRab`, `susunRab`, `galatRabForm`, `acuanTarifRab`, `pelaksanaRabKosong`, `RabDocument`; dari proyek: `usePegawai(true)`, `useVersiSbm()`, `useSbm(id)`, `usePengaturan()`, `PdfPreview`, `PageHeader`, `Field`, `Select`, `Input`, `InputTanggal`, `RupiahInput`, `Alert`, `Button`, `saranKota`, `rupiah`, `pesanGalat`, `unduhBlob`, `daftarkanFont`, `toast`.
- Produces: komponen default `RabPage`, rute `/rab`, menu "RAB Perjalanan Dinas".

**Checklist halaman (dibawa tugas ini; baca ulang sebelum menulis, jangan dari ingatan):**
1. Pembungkus `div`; `PageHeader` `title="RAB Perjalanan Dinas"` `rapat` `description="Rencana anggaran biaya dari SBM. Tidak disimpan di sistem."`; aksi utama tunggal "Unduh PDF" (ikon `DownloadIcon`); satu `h1` dari `PageHeader`.
2. Isian lewat `Field` dengan `htmlFor` tertaut; wajib = `mode="wajib"`; tarif opsional = `mode="otomatis"` dengan `otomatisAktif` dan `onKembaliOtomatis`.
3. Galat isian tampil hanya setelah isian disentuh (blur); tidak ada merah saat dimuat pertama; pesan dari `galatRabForm`.
4. Tarif memakai `RupiahInput awalan`; placeholder = nilai SBM dari `acuanTarifRab` (`formatAngka`), kosong saat acuan tidak ada.
5. Tanggal memakai `InputTanggal` (label "Tanggal berangkat"/"Tanggal pulang"); saran kota memakai `<datalist>` dari `saranKota(sbm, provinsi)`.
6. Peringatan tidak memblokir lewat `Alert variant="warning"` di atas pratinjau; aturan terbuka diberi label: hint tarif tiket "Pagu SBM; harga sebenarnya mengikuti bukti pembelian."
7. Pratinjau lewat `PdfPreview` di wadah `h-[calc(100vh-11.5rem)] min-h-[560px]`; keadaan kosong = panel teks netral yang menyebut isian yang kurang; memuat = "Memuat..."; galat pegawai/SBM = `Alert variant="destructive"` + tombol "Coba lagi".
8. Unduh nonaktif sampai PDF untuk isian terbaru selesai dirender (turunan, bukan setState di efek); sukses = `toast.success('RAB diunduh')`.
9. Total estimasi hanya di bar aksi layar sempit (`lg:hidden`), format `rupiah()`.
10. Layout: `lg:grid-cols-[22rem_minmax(0,1fr)]`; kolom form lengket di `lg`; di bawah `lg` form di atas, pratinjau di bawah; tanpa scroll horizontal di 390 px.
11. Pegawai yang sudah terpilih di baris lain dinonaktifkan di `Select` baris lain; hapus baris hanya bila lebih dari satu; tombol ikon punya `aria-label`.
12. Teks tombol diawali kata kerja: "Unduh PDF", "Tambah pelaksana", "Hapus pelaksana N", "Coba lagi".

**Jangan disalin dari referensi:** `Segmen`/`ItemSegmen`, `useParamUrl`, pemuat foto dokumentasi, `buatNamaFileDokumen`, pemilih pelaksana per dokumen.

- [ ] **Step 1: `apps/web/src/lib/use-tunda.ts`**

```ts
import { useEffect, useState } from 'react'

/** Nilai yang menyusul `nilai` setelah `ms` milidetik tanpa perubahan (mengurangi render ulang PDF saat mengetik). */
export function useTunda<T>(nilai: T, ms = 400): T {
  const [tunda, setTunda] = useState(nilai)
  useEffect(() => {
    const t = window.setTimeout(() => setTunda(nilai), ms)
    return () => window.clearTimeout(t)
  }, [nilai, ms])
  return tunda
}
```

- [ ] **Step 2: `apps/web/src/components/rab/form-rab.tsx`**

```tsx
import { PlusIcon, Trash2Icon } from 'lucide-react'
import { acuanTarifRab, formatAngka, norm, pelaksanaRabKosong, proper, type GalatRab, type PegawaiDto, type RabForm, type Sbm } from '@spjan/shared'

import { RupiahInput } from '@/components/st/rupiah-input'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { InputTanggal } from '@/components/ui/input-tanggal'
import { Select } from '@/components/ui/select'
import { saranKota } from '@/lib/saran-kota'

export type KunciIsian = keyof GalatRab

/** Isian RAB: pelaksana, tujuan dan tanggal, tarif opsional. Galat hanya tampil untuk isian yang sudah disentuh. */
export function FormRab({
  form,
  onUbah,
  pegawai,
  sbm,
  galat,
  tersentuh,
  onSentuh,
}: {
  form: RabForm
  onUbah: (patch: Partial<RabForm>) => void
  pegawai: PegawaiDto[]
  sbm: Sbm
  galat: GalatRab
  tersentuh: Partial<Record<KunciIsian, boolean>>
  onSentuh: (k: KunciIsian) => void
}) {
  const tampil = (k: KunciIsian) => (tersentuh[k] ? galat[k] : undefined)
  const acuan = acuanTarifRab(form, sbm)
  const provinsi = Object.keys(sbm.uangHarian).sort((a, b) => a.localeCompare(b, 'id'))

  function pilihPegawai(indeks: number, id: string) {
    const g = pegawai.find((x) => x.id === Number(id))
    const baru = g ? { nama: g.nama, nip: g.nip, jabatan: g.jabatan, status: g.status } : pelaksanaRabKosong()
    onUbah({ pelaksana: form.pelaksana.map((p, i) => (i === indeks ? baru : p)) })
  }

  return (
    <div className="grid gap-5">
      <fieldset className="grid gap-3">
        <legend className="mb-1 text-sm font-medium">Pelaksana</legend>
        {form.pelaksana.map((p, i) => {
          const nilai = pegawai.find((g) => g.nip === p.nip && p.nip !== '')?.id ?? ''
          const dipakaiLain = new Set(form.pelaksana.filter((_, j) => j !== i).map((x) => x.nip))
          return (
            <div key={i} className="flex items-end gap-2">
              <Field
                label={`Pelaksana ${i + 1}`}
                htmlFor={`rab-pel-${i}`}
                mode="wajib"
                error={i === 0 ? tampil('pelaksana') : undefined}
                className="min-w-0 flex-1"
              >
                <Select id={`rab-pel-${i}`} value={nilai} onChange={(e) => pilihPegawai(i, e.target.value)} onBlur={() => onSentuh('pelaksana')}>
                  <option value="">Pilih pegawai</option>
                  {pegawai.map((g) => (
                    <option key={g.id} value={g.id} disabled={dipakaiLain.has(g.nip)}>
                      {g.nama}
                    </option>
                  ))}
                </Select>
              </Field>
              {form.pelaksana.length > 1 ? (
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  aria-label={`Hapus pelaksana ${i + 1}`}
                  onClick={() => onUbah({ pelaksana: form.pelaksana.filter((_, j) => j !== i) })}
                >
                  <Trash2Icon className="size-4" aria-hidden />
                </Button>
              ) : null}
            </div>
          )
        })}
        <Button type="button" variant="outline" className="justify-self-start" onClick={() => onUbah({ pelaksana: [...form.pelaksana, pelaksanaRabKosong()] })}>
          <PlusIcon className="size-4" aria-hidden /> Tambah pelaksana
        </Button>
      </fieldset>

      <fieldset className="grid gap-3">
        <legend className="mb-1 text-sm font-medium">Tujuan dan tanggal</legend>
        <Field label="Provinsi tujuan" htmlFor="rab-prov" mode="wajib" error={tampil('provinsiTujuan')}>
          <Select
            id="rab-prov"
            value={norm(form.provinsiTujuan)}
            onChange={(e) => onUbah({ provinsiTujuan: e.target.value, kotaTujuan: '' })}
            onBlur={() => onSentuh('provinsiTujuan')}
          >
            <option value="">Pilih provinsi</option>
            {provinsi.map((k) => (
              <option key={k} value={k}>
                {proper(k)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Kota tujuan" htmlFor="rab-kota" mode="wajib" error={tampil('kotaTujuan')}>
          <Input
            id="rab-kota"
            list="rab-list-kota"
            value={form.kotaTujuan}
            onChange={(e) => onUbah({ kotaTujuan: e.target.value })}
            onBlur={() => onSentuh('kotaTujuan')}
          />
          <datalist id="rab-list-kota">
            {saranKota(sbm, form.provinsiTujuan).map((nama) => (
              <option key={nama} value={nama} />
            ))}
          </datalist>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Berangkat" htmlFor="rab-brkt" mode="wajib" error={tampil('berangkat')}>
            <InputTanggal id="rab-brkt" label="Tanggal berangkat" nilai={form.berangkat} onUbah={(iso) => { onUbah({ berangkat: iso ?? '' }); onSentuh('berangkat') }} />
          </Field>
          <Field label="Pulang" htmlFor="rab-plg" mode="wajib" error={tampil('pulang')}>
            <InputTanggal id="rab-plg" label="Tanggal pulang" nilai={form.pulang} onUbah={(iso) => { onUbah({ pulang: iso ?? '' }); onSentuh('pulang') }} />
          </Field>
        </div>
      </fieldset>

      <fieldset className="grid gap-3">
        <legend className="mb-1 text-sm font-medium">Tarif (opsional)</legend>
        <Field
          label="Tiket pergi-pulang per orang"
          htmlFor="rab-tiket"
          mode="otomatis"
          otomatisAktif={form.tarifTiketPp === null}
          onKembaliOtomatis={() => onUbah({ tarifTiketPp: null })}
          hint="Pagu SBM; harga sebenarnya mengikuti bukti pembelian."
        >
          <RupiahInput
            id="rab-tiket"
            awalan
            value={form.tarifTiketPp}
            onChange={(v) => onUbah({ tarifTiketPp: v })}
            placeholder={acuan.paguTiketPp !== null ? formatAngka(acuan.paguTiketPp) : ''}
          />
        </Field>
        <Field
          label="Hotel per malam"
          htmlFor="rab-hotel"
          mode="otomatis"
          otomatisAktif={form.tarifHotel === null}
          onKembaliOtomatis={() => onUbah({ tarifHotel: null })}
          hint="Berlaku untuk semua pelaksana."
        >
          <RupiahInput
            id="rab-hotel"
            awalan
            value={form.tarifHotel}
            onChange={(v) => onUbah({ tarifHotel: v })}
            placeholder={acuan.tarifHotelSbm !== null ? formatAngka(acuan.tarifHotelSbm) : ''}
          />
        </Field>
      </fieldset>
    </div>
  )
}
```

- [ ] **Step 3: `apps/web/src/pages/rab.tsx`**

```tsx
import '../pdf/polyfill-buffer'
import { useCallback, useMemo, useState } from 'react'
import { DownloadIcon } from 'lucide-react'
import { toast } from 'sonner'
import { galatRabForm, pelaksanaRabKosong, proper, susunRab, type RabForm } from '@spjan/shared'

import { FormRab, type KunciIsian } from '@/components/rab/form-rab'
import { PageHeader } from '@/components/page-header'
import { PdfPreview } from '@/components/pdf-preview'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { pesanGalat, rupiah } from '@/lib/format'
import { usePegawai, usePengaturan, useSbm, useVersiSbm } from '@/lib/queries'
import { unduhBlob } from '@/lib/unduh'
import { useTunda } from '@/lib/use-tunda'
import { daftarkanFont } from '@/pdf/fonts'
import { RabDocument } from '@/pdf/rab'

daftarkanFont(`${window.location.origin}/fonts`)

const NAMA_KUNCI: Record<KunciIsian, string> = {
  pelaksana: 'pelaksana',
  provinsiTujuan: 'provinsi tujuan',
  kotaTujuan: 'kota tujuan',
  berangkat: 'tanggal berangkat',
  pulang: 'tanggal pulang',
}

const slug = (t: string) => t.trim().replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '')

export default function RabPage() {
  const pegawai = usePegawai(true)
  const versi = useVersiSbm()
  const idAktif = versi.data?.find((v) => v.aktif)?.id
  const sbm = useSbm(idAktif)
  const pengaturan = usePengaturan()

  const [ubahan, setUbahan] = useState<Partial<RabForm>>({})
  const [tersentuh, setTersentuh] = useState<Partial<Record<KunciIsian, boolean>>>({})
  const [hasilBlob, setHasilBlob] = useState<{ untuk: unknown; blob: Blob } | null>(null)

  // Kedudukan dari Pengaturan; isian lain dimulai kosong. Hanya perubahan pengguna yang disimpan di `ubahan`.
  // `form` harus stabil antar render (useMemo): objek baru tiap render membuat `useTunda` menjadwalkan ulang tanpa henti.
  const form = useMemo<RabForm>(
    () => ({
      kotaKedudukan: pengaturan.data?.kotaKedudukan ?? 'Jakarta',
      provinsiKedudukan: pengaturan.data?.provinsiKedudukan ?? 'D.K.I. JAKARTA',
      provinsiTujuan: '',
      kotaTujuan: '',
      berangkat: '',
      pulang: '',
      pelaksana: [pelaksanaRabKosong()],
      tarifTiketPp: null,
      tarifHotel: null,
      ...ubahan,
    }),
    [pengaturan.data, ubahan],
  )
  const ubah = useCallback((patch: Partial<RabForm>) => setUbahan((u) => ({ ...u, ...patch })), [])
  const sentuh = useCallback((k: KunciIsian) => setTersentuh((t) => (t[k] ? t : { ...t, [k]: true })), [])

  const galat = useMemo(() => galatRabForm(form), [form])
  const kurang = (Object.keys(galat) as KunciIsian[]).map((k) => NAMA_KUNCI[k])
  const formTunda = useTunda(form)
  const rab = useMemo(
    () => (sbm.data && Object.keys(galatRabForm(formTunda)).length === 0 ? susunRab(formTunda, sbm.data.data, sbm.data.versi.dasarHukum) : null),
    [formTunda, sbm.data],
  )
  const dokumen = useMemo(() => (rab ? <RabDocument rab={rab} form={formTunda} /> : null), [rab, formTunda])
  const simpanBlob = useCallback((blob: Blob) => setHasilBlob({ untuk: dokumen, blob }), [dokumen])
  const siapUnduh = dokumen !== null && hasilBlob?.untuk === dokumen

  function unduh() {
    if (!siapUnduh || !hasilBlob) return
    const tujuan = slug(proper(formTunda.provinsiTujuan))
    const pertama = slug(formTunda.pelaksana[0]?.nama ?? '')
    const nama = `${formTunda.berangkat}_RAB_${tujuan}_${pertama}${formTunda.pelaksana.length > 1 ? '_dkk' : ''}.pdf`
    unduhBlob(hasilBlob.blob, nama)
    toast.success('RAB diunduh')
  }

  const galatData = pegawai.isError ? pegawai.error : versi.isError ? versi.error : sbm.isError ? sbm.error : null
  const memuat = pegawai.isPending || versi.isPending || (idAktif !== undefined && sbm.isPending)
  const adaPegawai = (pegawai.data?.length ?? 0) > 0

  return (
    <div>
      <PageHeader
        title="RAB Perjalanan Dinas"
        rapat
        description="Rencana anggaran biaya dari SBM. Tidak disimpan di sistem."
        actions={
          <>
            {rab ? <span className="text-sm tabular-nums lg:hidden">Total {rupiah(rab.hasil.total)}</span> : null}
            <Button onClick={unduh} disabled={!siapUnduh}>
              <DownloadIcon /> Unduh PDF
            </Button>
          </>
        }
      />
      {galatData ? (
        <Alert variant="destructive" className="mb-4">
          <p>{pesanGalat(galatData)}</p>
          <Button
            variant="outline"
            className="mt-2"
            onClick={() => {
              void pegawai.refetch()
              void versi.refetch()
              void sbm.refetch()
            }}
          >
            Coba lagi
          </Button>
        </Alert>
      ) : memuat ? (
        <p className="text-sm text-muted-foreground">Memuat...</p>
      ) : !adaPegawai ? (
        <Alert className="mb-4">Belum ada pegawai aktif. Tambahkan di menu Pegawai.</Alert>
      ) : sbm.data ? (
        <div className="grid gap-4 lg:grid-cols-[22rem_minmax(0,1fr)]">
          <aside className="lg:sticky lg:top-4 lg:max-h-[calc(100vh-7rem)] lg:self-start lg:overflow-y-auto lg:pr-1">
            <FormRab form={form} onUbah={ubah} pegawai={pegawai.data ?? []} sbm={sbm.data.data} galat={galat} tersentuh={tersentuh} onSentuh={sentuh} />
          </aside>
          <section className="grid min-w-0 content-start gap-3">
            {rab && rab.peringatan.length > 0 ? (
              <Alert variant="warning" className="py-2">
                <p className="font-medium">Periksa dulu sebelum dicetak</p>
                <ul className="mt-1 list-disc pl-5 text-sm">
                  {rab.peringatan.map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                </ul>
              </Alert>
            ) : null}
            <div className="h-[calc(100vh-11.5rem)] min-h-[560px]">
              {dokumen ? (
                <PdfPreview dokumen={dokumen} onSiap={simpanBlob} />
              ) : (
                <div className="flex h-full items-center justify-center rounded-lg border bg-card p-6 text-center text-sm text-muted-foreground">
                  <p>Isi pelaksana, tujuan, dan tanggal untuk melihat RAB.{kurang.length > 0 ? ` Belum terisi: ${kurang.join(', ')}.` : ''}</p>
                </div>
              )}
            </div>
          </section>
        </div>
      ) : null}
    </div>
  )
}
```

- [ ] **Step 4: Rute dan menu**

`apps/web/src/App.tsx`: tambah setelah `const DokumenPage = ...`:

```tsx
const RabPage = lazy(() => import('@/pages/rab'))
```

dan di dalam `<Route element={<AppShell />}>` sebelum `<Route path="pegawai" ...>`:

```tsx
          <Route path="rab" element={<RabPage />} />
```

`apps/web/src/components/app-shell.tsx`, di array `NAV` setelah entri `SPJ Perjalanan Dinas`:

```tsx
  { to: '/rab', label: 'RAB Perjalanan Dinas', end: false },
```

- [ ] **Step 5: Typecheck, lint, build**

Run: `cd apps/web && npx tsc -b && npx eslint . && npm run build`
Expected: tanpa galat. Jangan membisukan aturan lint apa pun; bila sebuah aturan menolak pola di atas, perbaiki polanya. Pastikan juga halaman tidak merender ulang terus-menerus saat idle (`form` stabil lewat `useMemo`, `useTunda` hanya menjadwalkan ulang saat `form` berubah).

- [ ] **Step 6: Periksa di peramban tanpa otomasi Chrome**

Sesuai preferensi proyek (tanpa screenshot Chrome): jalankan `npm run dev:api` dan `npm run dev:web`, buka `/rab`, lalu bandingkan perilaku dengan checklist 1-12 secara manual atau minta pengguna memeriksa; tuliskan hasilnya di laporan. Verifikasi minimal yang bisa dibuktikan tanpa peramban: tsc, eslint, build, dan render PDF Task 2.

- [ ] **Step 7: Kirim ke pemeriksa (agen yang bukan penulis)**

Whoever dispatched this task sends the finished page to the checker calibrated in Task 3, with the checklist above (reference: `apps/web/src/pages/dokumen.tsx`), and sends back what it reports; fix that. Lalu laporkan status: `done` setelah pemeriksa lolos, atau `parked — <alasan>`.

- [ ] **Step 8: Commit (hanya dengan persetujuan pengguna)**

```bash
git add apps/web/src/lib/use-tunda.ts apps/web/src/components/rab apps/web/src/pages/rab.tsx apps/web/src/App.tsx apps/web/src/components/app-shell.tsx
git commit -m "feat(web): halaman RAB perjalanan dinas dengan pratinjau PDF"
```

---

### Task 5: Verifikasi akhir dan catatan status

**Files:**
- Modify: `docs/STATUS.md` (tambah bagian baru di atas, format sama dengan bagian lain; perbarui "Terakhir diperbarui")

- [ ] **Step 1:** Jalankan seluruh pemeriksaan dari root: `npm run build && npm run test && npm run lint`. Expected: PASS (tes API membutuhkan Postgres `spjan-dev-postgres`; bila tidak tersedia, jalankan `npm run test -w @spjan/shared` dan laporkan bahwa tes API tidak dijalankan beserta alasannya).
- [ ] **Step 2:** Render ulang dua PDF contoh (Task 2 langkah 3-4) setelah semua perubahan dan pastikan hasilnya sama.
- [ ] **Step 3:** Tambahkan ke `docs/STATUS.md` bagian "RAB perjalanan dinas (2026-11-23, belum di-commit)": ringkasan halaman `/rab`, `susunRab`, keputusan (tidak disimpan, satu tujuan, tarif tiket/hotel manual berlaku untuk semua pelaksana, kota kedudukan dari Pengaturan), risiko (render PDF di peramban berat, ditunda 400 ms; kelas tiket per status belum diverifikasi; tiket memakai pagu), dan yang belum diperiksa (peramban tidak diotomasi).
- [ ] **Step 4:** Laporkan ke pengguna dengan jujur: apa yang lolos, apa yang tidak dijalankan, dan minta persetujuan terpisah untuk commit, push, dan deploy.

---

## Self-Review (spec vs rencana)

- Struktur layar A, tanpa penyimpanan, satu tujuan, satu atau lebih pelaksana: Task 4 (layout `lg:grid-cols`), Task 1 (`RabForm.pelaksana[]`).
- `susunRab`, tes emas 6.603.000, pagu tiket tidak ada, tarif manual melebihi SBM, banyak pelaksana, satu hari: Task 1.
- PDF landscape, satu blok per pelaksana, rekapitulasi, dasar perhitungan, tanpa `fixed`: Task 2.
- Keadaan (memuat, kosong, galat + coba lagi, peringatan tidak memblokir): Task 4 checklist 3, 6, 7.
- Total hanya di layar sempit; unduh nonaktif sampai render terbaru selesai; debounce 400 ms: Task 4.
- Kota kedudukan: spec menandainya terbuka; rencana memakai `usePengaturan()` (`kotaKedudukan`, `provinsiKedudukan`) dengan cadangan Jakarta, jadi bukan lagi asumsi.
- Kalibrasi pemeriksa dan pemeriksaan oleh agen terpisah: Task 3 dan Task 4 langkah 7.
- Konsistensi tipe: `RabForm`, `RabHasil`, `GalatRab`, `susunRab`, `galatRabForm`, `acuanTarifRab`, `pelaksanaRabKosong` sama di Task 1, 2, dan 4.
- Tanpa placeholder: tidak ada TBD; satu-satunya cabang bersyarat adalah pemilihan perbaikan lint di Task 4 langkah 5 dengan aturan yang jelas.
