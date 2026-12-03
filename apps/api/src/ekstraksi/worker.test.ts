import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { AiGalat } from "../ai/klien.js";
import { FileBerkasStore } from "../berkas/store.js";
import { closePool, pool } from "../db.js";
import { saveModelAi } from "../repositories/model-ai.js";
import { getBerkas, tambahBerkas } from "../repositories/berkas.js";
import { bersihkanData, klienPalsu, pdfSederhana, pngUnik } from "../test-support/helpers.js";
import { bikinWorker } from "./worker.js";

let dir: string;
let store: FileBerkasStore;
beforeAll(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), "spjan-worker-"));
  store = new FileBerkasStore(dir);
});
afterAll(async () => {
  await closePool();
  await rm(dir, { recursive: true, force: true });
});
beforeEach(async () => {
  await bersihkanData();
  await saveModelAi(pool, { llmUrl: "http://x:1", modelTeks: "m-teks", modelGambar: "m-gambar" });
});

const hotel = '{"jenis":"hotel","ringkasan":"Invoice hotel"}';
const hotelDetail = JSON.stringify({
  namaHotel: "The Royal Alana",
  nomorInvoice: "INV-001",
  tamu: "Gunadi Firdaus",
  checkIn: "2026-09-12",
  checkOut: "2026-09-13",
  jumlahMalam: 1,
  tarifPerMalam: 850000,
  totalBiaya: 850000,
});
const tiket = '{"jenis":"tiket","ringkasan":"Tiket pesawat"}';
const tiketDetail = JSON.stringify({
  maskapai: "Garuda Indonesia",
  kodeBooking: "XYZ123",
  nomorTiket: "126-1234567890",
  penumpang: "Gunadi Firdaus",
  asal: "Jakarta (CGK)",
  tujuan: "Yogyakarta (YIA)",
  tanggal: "2026-09-12",
  tarif: 1500000,
  arah: "pergi",
});
const transport = '{"jenis":"transport","ringkasan":"Struk taksi"}';
const transportDetail = JSON.stringify({
  kategori: "taksi",
  penyedia: "Blue Bird",
  nomorKuitansi: "KUIT-01",
  tanggal: "2026-09-12",
  uraian: "Taksi Bandara ke Hotel",
  totalBiaya: 175000,
});
const lainnya = '{"jenis":"lainnya","ringkasan":"Dokumen lainnya"}';
const tambah = (data: Buffer, nama = "x") => tambahBerkas(pool, store, { stId: null, namaAsli: nama, data }).then((r) => r.dto);
const ekstraksiTerakhir = async (berkasId: number) =>
  (await pool.query("select * from ekstraksi where berkas_id = $1 order by id desc limit 1", [berkasId])).rows[0];

/** Surat tugas kosong untuk menautkan berkas; membuat versi SBM minimal bila belum ada. */
const buatSuratTugas = async (nomor: string): Promise<number> => {
  await pool.query("insert into sbm_versi (tahun_anggaran, dasar_hukum, aktif, data) values (2026, 'uji-worker', false, '{}') on conflict do nothing");
  const versi = ((await pool.query("select id from sbm_versi order by id limit 1")).rows[0] as { id: number }).id;
  return ((await pool.query("insert into surat_tugas (nomor, tanggal, versi_sbm_id) values ($1, '2026-09-08', $2) returning id", [nomor, versi])).rows[0] as { id: number }).id;
};

afterEach(async () => {
  vi.restoreAllMocks();
  // Versi SBM sementara milik tes ini tidak boleh tersisa: tes SBM menghitung jumlah versi.
  await pool.query("truncate surat_tugas restart identity cascade");
  await pool.query("delete from sbm_versi where dasar_hukum = 'uji-worker'");
});

describe("worker ekstraksi", () => {
  it("log worker tidak memuat isi galat (pesan, stack, atau properti)", async () => {
    const spies = [vi.spyOn(console, "log"), vi.spyOn(console, "warn"), vi.spyOn(console, "error")];
    for (const s of spies) s.mockImplementation(() => undefined);
    const klien = klienPalsu(() => {
      throw new Error("rahasia internal jangan bocor");
    });
    const worker = bikinWorker({ db: pool, store, klien });
    await tambah(pngUnik(12));
    await worker.jalankanSekali();
    const semua = spies.flatMap((s) => s.mock.calls).map((args) => args.map((a) => JSON.stringify(a) + String(a)).join(" "));
    expect(semua.length).toBeGreaterThan(0);
    expect(semua.join("\n")).not.toContain("rahasia");
  });

  it("gambar: memakai model gambar, menyimpan hasil, dan mengisi jenis berkas", async () => {
    const klien = klienPalsu((_p, ke) => (ke === 1 ? hotel : hotelDetail));
    const worker = bikinWorker({ db: pool, store, klien });
    const berkas = await tambah(pngUnik(1));
    expect(await worker.jalankanSekali()).toBe(1);
    const e = await ekstraksiTerakhir(berkas.id);
    expect(e).toMatchObject({ status: "selesai", model: "m-gambar", kode_galat: null, percobaan: 1 });
    expect(e.hasil).toMatchObject({ namaHotel: "The Royal Alana", totalBiaya: 850000 });
    expect(e.selesai_at).not.toBeNull();
    expect((await pool.query("select jenis from berkas where id = $1", [berkas.id])).rows[0].jenis).toBe("hotel");
    expect(await worker.jalankanSekali()).toBe(0);
  });

  it("PDF berteks: memakai model teks dan teks dokumen masuk ke prompt", async () => {
    const validSt = JSON.stringify({
      nomor: "ST.226/PPS/2026",
      tanggal: "2026-09-08",
      kegiatan: "Tugas",
      pelaksana: [{ nama: "Resa", nip: null, jabatan: null, etape: [{ tujuan: "Bali", tanggalBerangkat: "2026-09-10", tanggalKembali: "2026-09-11" }] }],
    });
    const klien = klienPalsu((p) =>
      p.prompt.includes("pelaksana") ? validSt : '{"jenis":"st","ringkasan":"Surat tugas"}',
    );
    const worker = bikinWorker({ db: pool, store, klien });
    const berkas = await tambah(pdfSederhana("SURAT TUGAS Nomor ST.226 Direktur Pengendalian Perhutanan Sosial memberi tugas"));
    await worker.jalankanSekali();
    const e = await ekstraksiTerakhir(berkas.id);
    expect(e.status).toBe("selesai");
    expect(e.model).toBe("m-teks");
    expect(e.hasil).toMatchObject({ nomor: "ST.226/PPS/2026" });
    expect(klien.panggilan[0]?.prompt).toContain("ST.226");
  });

  it("mencatat token dan jumlah panggilan (klasifikasi + ekstraksi) beserta model", async () => {
    const klien = klienPalsu((_p, ke) => (ke === 1 ? hotel : hotelDetail), { masuk: 1000, keluar: 50 });
    const worker = bikinWorker({ db: pool, store, klien });
    const berkas = await tambah(pngUnik(31));
    await worker.jalankanSekali();
    expect(await ekstraksiTerakhir(berkas.id)).toMatchObject({
      status: "selesai",
      model: "m-gambar",
      token_masuk: 2000,
      token_keluar: 100,
      jumlah_panggilan: 2,
    });
  });

  it("token tetap dicatat dan dijumlahkan saat gagal lalu dicoba ulang", async () => {
    const klien = klienPalsu(() => {
      throw new AiGalat("WAKTU_HABIS", "lama");
    }, { masuk: 300, keluar: 0 });
    const worker = bikinWorker({ db: pool, store, klien });
    const berkas = await tambah(pngUnik(32));
    await worker.jalankanSekali();
    await worker.jalankanSekali();
    expect(await ekstraksiTerakhir(berkas.id)).toMatchObject({
      status: "gagal",
      model: "m-gambar",
      token_masuk: 600,
      jumlah_panggilan: 2,
      percobaan: 2,
    });
  });

  it("nama pelaksana ST tempat berkas tertaut diteruskan ke ekstraktor; berkas tanpa ST tanpa nama", async () => {
    const stId = await buatSuratTugas("ST-NAMA");
    for (const [i, nama] of ["Ahmad Fauzi", "Budi Santoso"].entries()) {
      await pool.query("insert into pelaksana (st_id, urutan, nama, nip, jabatan, status_kode) values ($1, $2, $3, '', '', 'ESELON_IV')", [stId, i, nama]);
    }
    const diterima: (string[] | undefined)[] = [];
    const worker = bikinWorker({
      db: pool,
      store,
      klien: klienPalsu(() => lainnya),
      ekstrak: async (ctx) => {
        diterima.push(ctx.namaPelaksana);
        return { model: "m", hasil: { jenis: "lainnya", ringkasan: "x" }, jenis: "lainnya" };
      },
    });
    await tambahBerkas(pool, store, { stId, namaAsli: "t.png", data: pngUnik(41) });
    await tambah(pngUnik(42));
    await worker.jalankanSekali();
    expect(diterima).toEqual([["Ahmad Fauzi", "Budi Santoso"], []]);
  });

  it("model gambar belum diatur: gagal MODEL_BELUM_DIATUR tanpa ulang", async () => {
    await saveModelAi(pool, { llmUrl: null, modelTeks: "m-teks", modelGambar: null });
    const worker = bikinWorker({ db: pool, store, klien: klienPalsu(() => hotel) });
    const berkas = await tambah(pngUnik(2));
    await worker.jalankanSekali();
    expect(await ekstraksiTerakhir(berkas.id)).toMatchObject({ status: "gagal", kode_galat: "MODEL_BELUM_DIATUR", percobaan: 1 });
  });

  it("MODEL_TIDAK_TERSEDIA dijadwalkan ulang sekali, lalu gagal", async () => {
    const klien = klienPalsu(() => {
      throw new AiGalat("MODEL_TIDAK_TERSEDIA", "Ollama tidak terjangkau.");
    });
    const worker = bikinWorker({ db: pool, store, klien, paralel: 1 });
    const berkas = await tambah(pngUnik(3));
    await worker.jalankanSekali();
    expect(await ekstraksiTerakhir(berkas.id)).toMatchObject({ status: "antre", percobaan: 1 });
    await worker.jalankanSekali();
    expect(await ekstraksiTerakhir(berkas.id)).toMatchObject({ status: "gagal", kode_galat: "MODEL_TIDAK_TERSEDIA", percobaan: 2 });
  });

  it("galat tak terduga menjadi GALAT_INTERNAL dengan pesan umum (tanpa membocorkan detail)", async () => {
    const klien = klienPalsu(() => {
      throw new Error("rahasia internal jangan bocor");
    });
    const worker = bikinWorker({ db: pool, store, klien });
    const berkas = await tambah(pngUnik(4));
    await worker.jalankanSekali();
    const e = await ekstraksiTerakhir(berkas.id);
    expect(e).toMatchObject({ status: "gagal", kode_galat: "GALAT_INTERNAL" });
    expect(e.galat).not.toContain("rahasia");
  });

  it("isi berkas hilang dari penyimpanan menjadi BERKAS_TIDAK_TERBACA", async () => {
    const worker = bikinWorker({ db: pool, store, klien: klienPalsu(() => hotel) });
    const berkas = await tambah(pngUnik(5));
    await store.delete(berkas.sha256);
    await worker.jalankanSekali();
    expect(await ekstraksiTerakhir(berkas.id)).toMatchObject({ status: "gagal", kode_galat: "BERKAS_TIDAK_TERBACA" });
  });

  it("memproses sampai `paralel` pekerjaan per putaran", async () => {
    const worker = bikinWorker({ db: pool, store, klien: klienPalsu(() => hotel), paralel: 2 });
    for (const n of [6, 7, 8]) await tambah(pngUnik(n));
    expect(await worker.jalankanSekali()).toBe(2);
    expect(await worker.jalankanSekali()).toBe(1);
    expect(await worker.jalankanSekali()).toBe(0);
  });

  it("tiket: otomatis menjalankan ekstrakTiket bila klasifikasi berkas adalah tiket", async () => {
    const klien = klienPalsu((_p, ke) => (ke === 1 ? tiket : tiketDetail));
    const worker = bikinWorker({ db: pool, store, klien });
    const berkas = await tambah(pngUnik(90));
    expect(await worker.jalankanSekali()).toBe(1);
    const e = await ekstraksiTerakhir(berkas.id);
    expect(e).toMatchObject({ status: "selesai", model: "m-gambar", kode_galat: null });
    expect(e.hasil).toMatchObject({ maskapai: "Garuda Indonesia", tarif: 1500000 });
  });

  it("transport: otomatis menjalankan ekstrakTransport bila klasifikasi berkas adalah transport", async () => {
    const klien = klienPalsu((_p, ke) => (ke === 1 ? transport : transportDetail));
    const worker = bikinWorker({ db: pool, store, klien });
    const berkas = await tambah(pngUnik(91));
    expect(await worker.jalankanSekali()).toBe(1);
    const e = await ekstraksiTerakhir(berkas.id);
    expect(e).toMatchObject({ status: "selesai", model: "m-gambar", kode_galat: null });
    expect(e.hasil).toMatchObject({ kategori: "taksi", totalBiaya: 175000 });
  });

  it("pulihkan mengembalikan pekerjaan 'berjalan' yang macet ke antrean", async () => {
    const worker = bikinWorker({ db: pool, store, klien: klienPalsu(() => lainnya) });
    const berkas = await tambah(pngUnik(9));
    await pool.query("update ekstraksi set status = 'berjalan' where berkas_id = $1", [berkas.id]);
    expect(await worker.jalankanSekali()).toBe(0);
    await worker.pulihkan();
    expect((await ekstraksiTerakhir(berkas.id)).status).toBe("antre");
    expect(await worker.jalankanSekali()).toBe(1);
  });

  it("dua worker tidak memproses pekerjaan yang sama (SKIP LOCKED)", async () => {
    const klien = klienPalsu(() => lainnya);
    const a = bikinWorker({ db: pool, store, klien, paralel: 1 });
    const b = bikinWorker({ db: pool, store, klien, paralel: 1 });
    await tambah(pngUnik(10));
    const [x, y] = await Promise.all([a.jalankanSekali(), b.jalankanSekali()]);
    expect(x + y).toBe(1);
    expect(klien.panggilan).toHaveLength(1);
  });

  it("mulai/henti menjalankan putaran latar dan berhenti bersih", async () => {
    const worker = bikinWorker({ db: pool, store, klien: klienPalsu(() => lainnya), jedaMs: 20 });
    const berkas = await tambah(pngUnik(11));
    worker.mulai();
    for (let i = 0; i < 100 && (await ekstraksiTerakhir(berkas.id)).status !== "selesai"; i += 1) {
      await new Promise((r) => setTimeout(r, 20));
    }
    await worker.henti();
    expect((await ekstraksiTerakhir(berkas.id)).status).toBe("selesai");
  });
  it("isi berkas yang sama persis di surat tugas lain memakai hasil lama tanpa memanggil model", async () => {
    const buatSt = buatSuratTugas
    const stA = await buatSt("ST-A");
    const stB = await buatSt("ST-B");
    const data = pngUnik();
    const a = (await tambahBerkas(pool, store, { stId: stA, namaAsli: "inv.png", data, jenis: "hotel" })).dto;
    const klienA = klienPalsu(() => hotelDetail);
    await bikinWorker({ db: pool, store, klien: klienA, paralel: 1 }).jalankanSekali();
    expect(klienA.panggilan).toHaveLength(1);
    expect((await ekstraksiTerakhir(a.id)).status).toBe("selesai");

    const b = (await tambahBerkas(pool, store, { stId: stB, namaAsli: "inv-salinan.png", data, jenis: "hotel" })).dto;
    const klienB = klienPalsu(() => {
      throw new Error("model tidak boleh dipanggil");
    });
    await bikinWorker({ db: pool, store, klien: klienB, paralel: 1 }).jalankanSekali();
    expect(klienB.panggilan).toHaveLength(0);
    const e = await ekstraksiTerakhir(b.id);
    expect(e.status).toBe("selesai");
    expect(e.hasil).toEqual((await ekstraksiTerakhir(a.id)).hasil);
    expect(e.model).toBe((await ekstraksiTerakhir(a.id)).model);
  });

  it("jenis berbeda atau model berubah: tidak memakai hasil lama", async () => {
    const buatSt = buatSuratTugas
    const stA = await buatSt("ST-A");
    const stB = await buatSt("ST-B");
    const data = pngUnik();
    await tambahBerkas(pool, store, { stId: stA, namaAsli: "x.png", data, jenis: "hotel" });
    await bikinWorker({ db: pool, store, klien: klienPalsu(() => hotelDetail), paralel: 1 }).jalankanSekali();

    // Berkas yang sama dipilih sebagai tiket: harus diekstrak sebagai tiket, bukan memakai hasil hotel.
    await tambahBerkas(pool, store, { stId: stB, namaAsli: "x2.png", data, jenis: "tiket" });
    const klienTiket = klienPalsu(() => tiketDetail);
    await bikinWorker({ db: pool, store, klien: klienTiket, paralel: 1 }).jalankanSekali();
    expect(klienTiket.panggilan).toHaveLength(1);

    // Model diganti: hasil lama dari model lain tidak dipakai.
    await saveModelAi(pool, { llmUrl: "http://x:1", modelTeks: "m-baru", modelGambar: "m-gambar-baru" });
    const stC = await buatSt("ST-C");
    await tambahBerkas(pool, store, { stId: stC, namaAsli: "x3.png", data, jenis: "hotel" });
    const klienBaru = klienPalsu(() => hotelDetail);
    await bikinWorker({ db: pool, store, klien: klienBaru, paralel: 1 }).jalankanSekali();
    expect(klienBaru.panggilan).toHaveLength(1);
  });

  it("menyimpan galat_rinci saat gagal validasi dan tidak membocorkannya ke log atau API berkas", async () => {
    const spies = [vi.spyOn(console, "log"), vi.spyOn(console, "warn"), vi.spyOn(console, "error")];
    for (const s of spies) s.mockImplementation(() => undefined);
    const klien = klienPalsu((_p, ke) =>
      ke === 1 ? hotel : '{"namaHotel":"Hotel Rahasia","checkIn":"12-09-2026","checkOut":"2026-09-13","jumlahMalam":1,"tarifPerMalam":100000,"totalBiaya":100000,"nomorInvoice":null,"tamu":"Budi"}',
    );
    const worker = bikinWorker({ db: pool, store, klien });
    const berkas = await tambah(pngUnik(92));
    await worker.jalankanSekali();

    const e = await ekstraksiTerakhir(berkas.id);
    expect(e).toMatchObject({
      status: "gagal",
      kode_galat: "HASIL_TIDAK_VALID",
      galat: "Model tidak mengembalikan data invoice hotel yang valid.",
    });
    expect(e.galat_rinci).toContain("checkIn: invalid_format");
    expect(e.galat_rinci).not.toContain("Hotel Rahasia");
    expect(e.galat_rinci).not.toContain("12-09-2026");

    const dto = await getBerkas(pool, berkas.id);
    expect(dto?.ekstraksi).not.toHaveProperty("galatRinci");
    expect(dto?.ekstraksi).not.toHaveProperty("galat_rinci");

    const logTeks = spies.flatMap((s) => s.mock.calls).flat().map(String).join("\n");
    expect(logTeks).not.toContain("checkIn");
    expect(logTeks).not.toContain("invalid_format");
  });

  it("mengosongkan galat_rinci saat pekerjaan selesai setelah sebelumnya gagal atau antre ulang", async () => {
    let ke = 0;
    const klien = klienPalsu(() => {
      ke += 1;
      if (ke === 1) throw new AiGalat("WAKTU_HABIS", "lama", "rincian percobaan pertama");
      return ke === 2 ? hotel : hotelDetail;
    });
    const worker = bikinWorker({ db: pool, store, klien, paralel: 1 });
    const berkas = await tambah(pngUnik(93));

    await worker.jalankanSekali();
    expect(await ekstraksiTerakhir(berkas.id)).toMatchObject({
      status: "antre",
      kode_galat: "WAKTU_HABIS",
      galat_rinci: "rincian percobaan pertama",
    });

    await worker.jalankanSekali();
    expect(await ekstraksiTerakhir(berkas.id)).toMatchObject({
      status: "selesai",
      kode_galat: null,
      galat: null,
      galat_rinci: null,
    });
  });
});
