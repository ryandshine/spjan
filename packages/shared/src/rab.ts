import { hitungSpj } from "./hitung.js";
import { paguTiket, tarifTerminal } from "./pagu.js";
import { formatRp, norm, parseTanggal, proper, rentangSptb, selisihHari } from "./teks.js";
import { STATUS_LABEL, type BiayaInput, type KelasTiket, type KodePeringatan, type PelaksanaInput, type Sbm, type SpjHasil, type SpjInput, type StatusKode } from "./types.js";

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
  /** Per pelaksana (urutan sama dengan `hasil.pelaksana`): kelas tiket menurut statusnya dan pagu tiket PP SBM-nya. */
  rincian: { kelasTiket: KelasTiket; paguTiketPp: number | null }[];
  /** Baris "Dasar perhitungan" untuk dokumen. */
  dasar: string[];
  /** Peringatan tidak memblokir (pagu tidak ada, tarif melebihi SBM, dst.). */
  peringatan: string[];
}

export type GalatRab = Partial<Record<"pelaksana" | "provinsiTujuan" | "kotaTujuan" | "berangkat" | "pulang", string>>;

/** Pesan mesin hitung ditulis untuk SPJ beretape; RAB tidak punya etape dan isian status ada di menu Pegawai. */
function pesanUntukRab(w: { kode: KodePeringatan; pesan: string }): string {
  if (w.kode === "STATUS_PEGAWAI_KOSONG") return "Status/golongan pegawai belum diisi; lengkapi di menu Pegawai.";
  return w.pesan.replace(/^Etape \d+: /, "");
}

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
    for (const w of h.peringatan) if (KODE_RELEVAN.has(w.kode)) peringatan.add(`${awalan}${pesanUntukRab(w)}`);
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
  const pasanganTiket = new Map<string, { kelas: KelasTiket; pagu: number }>();
  for (const r of rincian) if (r.acuan.pagu !== null) pasanganTiket.set(`${r.acuan.kelas}|${r.acuan.pagu}`, { kelas: r.acuan.kelas, pagu: r.acuan.pagu });
  const paguTeks = [...pasanganTiket.values()].map((t) => `kelas ${t.kelas.toLowerCase()} ${formatRp(t.pagu)}`).join(", ");
  const rute = `${form.kotaKedudukan}-${form.kotaTujuan}`;
  dasar.push(
    form.tarifTiketPp !== null
      ? `Tiket pesawat: tarif pergi-pulang diisi manual ${formatRp(form.tarifTiketPp)}; harga sebenarnya mengikuti bukti pembelian.`
      : pasanganTiket.size === 0
        ? "Tiket pesawat: pagu tidak tersedia di SBM; harga sebenarnya mengikuti bukti pembelian."
        : pasanganTiket.size === 1
          ? `Tiket pesawat: pagu tiket pergi-pulang ${rute} ${paguTeks}; harga sebenarnya mengikuti bukti pembelian.`
          : `Tiket pesawat: pagu tiket pergi-pulang ${rute} ${paguTeks} (menurut status pelaksana); harga sebenarnya mengikuti bukti pembelian.`,
  );
  const sisiTaksi = [taksiKedudukan !== undefined ? "tempat kedudukan" : "", taksiTujuan !== undefined ? "tujuan" : ""].filter(Boolean);
  if (sisiTaksi.length > 0) dasar.push(`Taksi: tarif pagu ${label} untuk ${sisiTaksi.join(" dan ")}, pergi-pulang.`);
  dasar.push("Angka di atas adalah rencana (estimasi) dan dapat berubah menurut harga riil saat pelaksanaan.");

  return {
    spj,
    hasil,
    tahunAnggaran: sbm.tahunAnggaran,
    lamaHari,
    malam,
    tanggalTeks: a && b ? rentangSptb(a, b) : "",
    rincian: rincian.map((r) => ({ kelasTiket: r.acuan.kelas, paguTiketPp: r.acuan.pagu })),
    dasar,
    peringatan: [...peringatan],
  };
}
