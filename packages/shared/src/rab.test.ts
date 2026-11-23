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

const direktur: RabPelaksanaForm = {
  nama: "Pejabat Eselon I Contoh",
  nip: "197001011990011001",
  jabatan: "Direktur Jenderal",
  status: "ESELON_I",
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

describe("susunRab - kelas tiket per status", () => {
  it("Eselon I memakai pagu bisnis; Eselon IV pagu ekonomi (rincian per pelaksana)", () => {
    const r = susunRab({ ...kepri, pelaksana: [direktur, riandi] }, SBM_2026);
    expect(r.rincian).toHaveLength(2);
    expect(r.rincian[0]).toEqual({ kelasTiket: "Bisnis", paguTiketPp: 4_867_000 });
    expect(r.rincian[1]).toEqual({ kelasTiket: "Ekonomi", paguTiketPp: 3_091_000 });
    expect(r.hasil.pelaksana[0]!.totalTransport).toBe(4_867_000 + 500_000 + 318_000);
    expect(r.hasil.pelaksana[1]!.totalTransport).toBe(3_091_000 + 500_000 + 318_000);
  });

  it("status campuran: baris dasar tiket menyebut kedua kelas dan pagunya", () => {
    const r = susunRab({ ...kepri, pelaksana: [riandi, direktur] }, SBM_2026);
    const tiket = r.dasar.find((d) => d.startsWith("Tiket pesawat"))!;
    expect(tiket).toContain("kelas ekonomi " + formatRp(3_091_000));
    expect(tiket).toContain("kelas bisnis " + formatRp(4_867_000));
    expect(tiket).toContain("menurut status pelaksana");
  });

  it("satu kelas: teks dasar tiket tidak berubah", () => {
    const r = susunRab(kepri, SBM_2026);
    expect(r.dasar).toContain(
      `Tiket pesawat: pagu tiket pergi-pulang Jakarta-Batam kelas ekonomi ${formatRp(3_091_000)}; harga sebenarnya mengikuti bukti pembelian.`,
    );
  });

  it("tarif tiket manual: rincian tetap memuat pagu, dasar menyebut diisi manual", () => {
    const r = susunRab({ ...kepri, tarifTiketPp: 4_000_000 }, SBM_2026);
    expect(r.rincian[0]).toEqual({ kelasTiket: "Ekonomi", paguTiketPp: 3_091_000 });
    const tiket = r.dasar.find((d) => d.startsWith("Tiket pesawat"))!;
    expect(tiket).toContain("diisi manual");
    expect(tiket).not.toContain("kelas ekonomi");
  });
});

describe("susunRab - peringatan", () => {
  it("hotel manual di atas SBM: peringatan tanpa awalan Etape", () => {
    const r = susunRab({ ...kepri, tarifHotel: 2_000_000 }, SBM_2026);
    expect(r.peringatan.some((p) => p.includes("melebihi batas SBM"))).toBe(true);
    expect(r.peringatan.some((p) => p.includes("Etape"))).toBe(false);
  });

  it("status pegawai kosong: pesan bisa ditindaklanjuti, tanpa Etape", () => {
    const r = susunRab({ ...kepri, pelaksana: [{ ...riandi, status: null }] }, SBM_2026);
    expect(r.peringatan.some((p) => p.includes("lengkapi di menu Pegawai"))).toBe(true);
    expect(r.peringatan.some((p) => p.includes("belum dipilih"))).toBe(false);
    expect(r.peringatan.some((p) => p.includes("Etape"))).toBe(false);
  });

  it("status kosong pada banyak pelaksana: tetap diberi nama", () => {
    const r = susunRab({ ...kepri, pelaksana: [{ ...riandi, status: null }, resa] }, SBM_2026);
    expect(r.peringatan.some((p) => p.startsWith(`${riandi.nama}: `) && p.includes("lengkapi di menu Pegawai"))).toBe(true);
  });

  it("pagu taksi tempat kedudukan tidak ada: dasar hanya menyebut sisi tujuan, ada peringatan", () => {
    const r = susunRab({ ...kepri, provinsiKedudukan: "TIDAK ADA" }, SBM_2026);
    const taksi = r.dasar.find((d) => d.startsWith("Taksi"));
    expect(taksi).toBeDefined();
    expect(taksi).toContain("tujuan");
    expect(taksi).not.toContain("tempat kedudukan");
    expect(r.peringatan.some((p) => p.includes("taksi tempat kedudukan tidak dihitung"))).toBe(true);
  });

  it("tanpa pagu taksi sama sekali: baris dasar taksi dihilangkan", () => {
    const r = susunRab({ ...kepri, provinsiKedudukan: "TIDAK ADA", provinsiTujuan: "Provinsi Tidak Ada" }, SBM_2026);
    expect(r.dasar.some((d) => d.startsWith("Taksi"))).toBe(false);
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
