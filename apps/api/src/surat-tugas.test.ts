import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { closePool, pool } from "./db.js";
import { bersihkanData, loginCookie, siapkanApp, stResa } from "./test-support/helpers.js";

let app: FastifyInstance;
let cookie: string;
beforeAll(async () => {
  app = await siapkanApp();
  cookie = await loginCookie(app);
});
afterAll(async () => {
  await app.close();
  await closePool();
});
beforeEach(bersihkanData);

const call = (method: "GET" | "POST" | "PUT" | "DELETE", url: string, payload?: unknown) =>
  app.inject({ method, url, headers: { cookie }, ...(payload !== undefined ? { payload: payload as object } : {}) });

describe("surat tugas", () => {
  it("menyimpan dan membaca kembali pohon yang sama persis", async () => {
    const res = await call("POST", "/api/surat-tugas", stResa);
    expect(res.statusCode).toBe(201);
    const dto = res.json();
    expect(dto.id).toBeGreaterThan(0);
    expect(dto.versiSbmId).toBeGreaterThan(0);
    const { id, versiSbmId, createdAt, updatedAt, status, dikunciPada, dibukaPada, jumlahDibuka, dibuatOleh, dibuatOlehNama, ...isi } = dto;
    expect({ status, dikunciPada, dibukaPada, jumlahDibuka }).toEqual({ status: "draft", dikunciPada: null, dibukaPada: null, jumlahDibuka: 0 });
    expect(isi).toEqual({
      ...stResa,
      format: "APBN",
      namaAkun: null,
      pelaksana: stResa.pelaksana.map((p) => ({
        ...p,
        pangkatGolongan: "",
        instansi: "Direktorat Pengendalian Perhutanan Sosial",
        etape: p.etape.map((e) => ({ ...e, kabupaten: [], uangHarianTarif: null, uangHarianTarifLain: [] })),
      })),
    });
    expect(typeof createdAt).toBe("string");
    expect(typeof updatedAt).toBe("string");
    expect((await call("GET", `/api/surat-tugas/${id}`)).json().versiSbmId).toBe(versiSbmId);
  });

  it("format FOLU dan nama akun tersimpan, bisa diganti, dan tampil di daftar; tanpa format = APBN", async () => {
    const folu = (await call("POST", "/api/surat-tugas", { ...stResa, format: "FOLU", kodeAkun: "A.2.2.4", namaAkun: "  Pengawasan dan Pengendalian Perhutanan Sosial " })).json();
    expect(folu).toMatchObject({ format: "FOLU", kodeAkun: "A.2.2.4", namaAkun: "Pengawasan dan Pengendalian Perhutanan Sosial" });
    const apbn = (await call("POST", "/api/surat-tugas", { ...stResa, nomor: "ST-APBN" })).json();
    expect(apbn).toMatchObject({ format: "APBN", namaAkun: null });
    const daftar = (await call("GET", "/api/surat-tugas")).json() as { id: number; format: string }[];
    expect(daftar.find((r) => r.id === folu.id)?.format).toBe("FOLU");
    expect(daftar.find((r) => r.id === apbn.id)?.format).toBe("APBN");
    expect((await call("PUT", `/api/surat-tugas/${folu.id}`, { ...stResa, format: "APBN", namaAkun: "" })).statusCode).toBe(200);
    expect((await call("GET", `/api/surat-tugas/${folu.id}`)).json()).toMatchObject({ format: "APBN", namaAkun: null });
    expect((await call("POST", "/api/surat-tugas", { ...stResa, format: "LAIN" })).statusCode).toBe(400);
  });

  it("daftar memuat banyak surat tugas dengan isi yang sama seperti GET per id", async () => {
    const buat = async (nomor: string) => (await call("POST", "/api/surat-tugas", { ...stResa, nomor })).json();
    const a = await buat("ST-A");
    const b = await buat("ST-B");
    const hapus = await buat("ST-C");
    expect((await call("DELETE", `/api/surat-tugas/${hapus.id}`, { password: "sandi-uji-12345" })).statusCode).toBe(204);
    const daftar = (await call("GET", "/api/surat-tugas")).json();
    expect(daftar.map((r: { id: number }) => r.id).sort()).toEqual([a.id, b.id].sort());
    for (const r of daftar) {
      expect(r.total).toBe(6_965_979);
      expect(r.jumlahPelaksana).toBe(stResa.pelaksana.length);
    }
    expect((await call("GET", `/api/surat-tugas/${a.id}`)).json().pelaksana).toEqual(a.pelaksana);
  });

  it("hasil memakai mesin hitung bersama: Resa total Rp6.965.979", async () => {
    const { id } = (await call("POST", "/api/surat-tugas", stResa)).json();
    const res = await call("GET", `/api/surat-tugas/${id}/hasil`);
    expect(res.statusCode).toBe(200);
    const { hasil, pengaturan, suratTugas } = res.json();
    expect(suratTugas.id).toBe(id);
    expect(pengaturan.kotaKedudukan).toBe("Jakarta");
    expect(hasil.total).toBe(6_965_979);
    expect(hasil.pelaksana[0].terbilang).toBe(
      "Enam Juta Sembilan Ratus Enam Puluh Lima Ribu Sembilan Ratus Tujuh Puluh Sembilan Rupiah",
    );
    expect(hasil.pelaksana[0].transport.map((r: { uraian: string }) => r.uraian)).toEqual([
      "Tiket Pesawat Jakarta ke Denpasar",
      "Tiket Pesawat Denpasar ke Jakarta",
      "Taksi dari tempat kedudukan - Bandara (PP)",
    ]);
    expect(hasil.teksTanggalSt).toBe("8 September 2026");
  });

  it("PUT mengganti seluruh pohon dan memperbarui hasil", async () => {
    const { id } = (await call("POST", "/api/surat-tugas", stResa)).json();
    const tanpaBiaya = { ...stResa, pelaksana: [{ ...stResa.pelaksana[0], biaya: [] }] };
    const put = await call("PUT", `/api/surat-tugas/${id}`, tanpaBiaya);
    expect(put.statusCode).toBe(200);
    expect(put.json().pelaksana[0].biaya).toEqual([]);
    expect((await call("GET", `/api/surat-tugas/${id}/hasil`)).json().hasil.total).toBe(960_000 + 1_021_948);
    const { rows } = await pool.query("select count(*)::int as n from biaya");
    expect(rows[0].n).toBe(0);
  });

  it("kabupaten tujuan tersimpan dan tampil di rute tanpa mengubah total", async () => {
    const dasar = stResa.pelaksana[0]!;
    const st = { ...stResa, pelaksana: [{ ...dasar, etape: [{ ...dasar.etape[0]!, kabupaten: ["Kab. Badung", "Kab. Gianyar"] }] }] };
    const { id } = (await call("POST", "/api/surat-tugas", st)).json();
    const hasil = (await call("GET", `/api/surat-tugas/${id}/hasil`)).json();
    expect(hasil.suratTugas.pelaksana[0].etape[0].kabupaten).toEqual(["Kab. Badung", "Kab. Gianyar"]);
    expect(hasil.hasil.pelaksana[0].rute).toBe("Jakarta - Denpasar (Kab. Badung, Kab. Gianyar)");
    expect(hasil.hasil.total).toBe(6_965_979);
  });

  it("tempat menginap lain tersimpan dan mengurangi malam hotel utama", async () => {
    const dasar = stResa.pelaksana[0]!;
    const tambahan = [{ nama: "Homestay", tarif: 300_000, tanggal: ["2026-09-10"] }];
    const st = { ...stResa, pelaksana: [{ ...dasar, etape: [{ ...dasar.etape[0]!, hotelTambahan: tambahan }] }] };
    const { id } = (await call("POST", "/api/surat-tugas", st)).json();
    const hasil = (await call("GET", `/api/surat-tugas/${id}/hasil`)).json();
    expect(hasil.suratTugas.pelaksana[0].etape[0].hotelTambahan).toEqual(tambahan);
    expect(hasil.hasil.pelaksana[0].penginapan.map((r: { uraian: string }) => r.uraian)).toEqual(["Homestay"]);
    expect(hasil.hasil.pelaksana[0].totalPenginapan).toBe(300_000);
  });

  it("tarif uang harian manual tersimpan, dipakai hitungan, dan kosong kembali ke SBM", async () => {
    const dasar = stResa.pelaksana[0]!;
    const st = { ...stResa, pelaksana: [{ ...dasar, etape: [{ ...dasar.etape[0]!, uangHarianTarif: 123_000 }] }] };
    const { id } = (await call("POST", "/api/surat-tugas", st)).json();
    const hasil = (await call("GET", `/api/surat-tugas/${id}/hasil`)).json();
    expect(hasil.suratTugas.pelaksana[0].etape[0].uangHarianTarif).toBe(123_000);
    expect(hasil.hasil.pelaksana[0].uangHarian[0].tarif).toBe(123_000);

    const etape0 = dasar.etape[0]!;
    const lain = [{ tarif: 99_000, tanggal: [etape0.pulang] }];
    const denganLain = { ...stResa, pelaksana: [{ ...dasar, etape: [{ ...etape0, uangHarianTarif: 123_000, uangHarianTarifLain: lain }] }] };
    expect((await call("PUT", `/api/surat-tugas/${id}`, denganLain)).statusCode).toBe(200);
    const hasilLain = (await call("GET", `/api/surat-tugas/${id}/hasil`)).json();
    expect(hasilLain.suratTugas.pelaksana[0].etape[0].uangHarianTarifLain).toEqual(lain);
    expect(hasilLain.hasil.pelaksana[0].uangHarian.map((b: { tarif: number }) => b.tarif)).toContain(99_000);

    const tanpa = { ...stResa, pelaksana: [{ ...dasar, etape: [{ ...dasar.etape[0]!, uangHarianTarif: null }] }] };
    expect((await call("PUT", `/api/surat-tugas/${id}`, tanpa)).statusCode).toBe(200);
    const lagi = (await call("GET", `/api/surat-tugas/${id}/hasil`)).json();
    expect(lagi.suratTugas.pelaksana[0].etape[0].uangHarianTarif).toBeNull();
    expect(lagi.hasil.pelaksana[0].uangHarian[0].tarif).not.toBe(123_000);
  });

  it("arah taksi tersimpan dan menentukan uraian", async () => {
    const dasar = stResa.pelaksana[0]!;
    const st = { ...stResa, pelaksana: [{ ...dasar, biaya: [{ jenis: "TAKSI_KEDUDUKAN" as const, arah: "pulang" as const, qty: 1, tarif: 250_000 }] }] };
    const { id } = (await call("POST", "/api/surat-tugas", st)).json();
    const hasil = (await call("GET", `/api/surat-tugas/${id}/hasil`)).json();
    expect(hasil.suratTugas.pelaksana[0].biaya[0].arah).toBe("pulang");
    expect(hasil.hasil.pelaksana[0].transport[0].uraian).toBe("Taksi dari Bandara - tempat kedudukan");
  });

  it("draf dengan tanggal kosong tersimpan dan menghasilkan peringatan", async () => {
    const draf = {
      ...stResa,
      pelaksana: [{ ...stResa.pelaksana[0], etape: [{ ...stResa.pelaksana[0]!.etape[0], berangkat: "", pulang: "" }], biaya: [] }],
    };
    const { id } = (await call("POST", "/api/surat-tugas", draf)).json();
    const kode = (await call("GET", `/api/surat-tugas/${id}/hasil`)).json().hasil.pelaksana[0].peringatan.map((p: { kode: string }) => p.kode);
    expect(kode).toContain("DATA_BELUM_LENGKAP");
  });

  it("daftar memuat kata kunci pencarian dari pelaksana dan tujuan", async () => {
    await call("POST", "/api/surat-tugas", stResa);
    const [r] = (await call("GET", "/api/surat-tugas")).json();
    const p = stResa.pelaksana[0]!;
    for (const kata of [p.nama, p.nip, p.noSpd!, p.etape[0]!.kota]) expect(r.kataKunci).toContain(kata);
    expect(r.pelaksana).toEqual([{ nama: p.nama, nip: p.nip, noSpd: p.noSpd, total: r.total }]);
  });

  it("daftar memuat total dan jumlah peringatan yang sama dengan /hasil", async () => {
    const lengkap = (await call("POST", "/api/surat-tugas", stResa)).json();
    const draf = (
      await call("POST", "/api/surat-tugas", {
        ...stResa,
        nomor: "ST.DRAF/1",
        pelaksana: [{ ...stResa.pelaksana[0], etape: [{ ...stResa.pelaksana[0]!.etape[0], berangkat: "", pulang: "" }], biaya: [] }],
      })
    ).json();
    const daftar = (await call("GET", "/api/surat-tugas")).json();
    for (const { id } of [lengkap, draf]) {
      const { hasil } = (await call("GET", `/api/surat-tugas/${id}/hasil`)).json();
      const baris = daftar.find((d: { id: number }) => d.id === id);
      expect(baris.total).toBe(hasil.total);
      expect(baris.jumlahPeringatan).toBe(hasil.pelaksana.reduce((n: number, p: { peringatan: unknown[] }) => n + p.peringatan.length, 0));
    }
    expect(daftar.find((d: { id: number }) => d.id === draf.id).jumlahPeringatan).toBeGreaterThan(0);
  });

  it("daftar, hapus (cascade), dan galat 404/400", async () => {
    const { id } = (await call("POST", "/api/surat-tugas", stResa)).json();
    const daftar = (await call("GET", "/api/surat-tugas")).json();
    expect(daftar).toEqual([expect.objectContaining({ id, nomor: stResa.nomor, jumlahPelaksana: 1 })]);
    expect((await call("DELETE", `/api/surat-tugas/${id}`, { password: "sandi-uji-12345" })).statusCode).toBe(204);
    expect((await call("GET", "/api/surat-tugas")).json()).toEqual([]);
    expect((await call("DELETE", `/api/sampah/surat-tugas/${id}`, { password: "sandi-uji-12345" })).statusCode).toBe(204);
    for (const tabel of ["pelaksana", "etape", "biaya"]) {
      const { rows } = await pool.query(`select count(*)::int as n from ${tabel}`);
      expect(rows[0].n, tabel).toBe(0);
    }
    expect((await call("GET", `/api/surat-tugas/${id}`)).statusCode).toBe(404);
    expect((await call("PUT", `/api/surat-tugas/${id}`, stResa)).statusCode).toBe(404);
    expect((await call("POST", "/api/surat-tugas", { ...stResa, tanggal: "8/9/2026" })).statusCode).toBe(400);
  });

  it("versi SBM di-pin saat dibuat dan tidak berubah oleh versi baru", async () => {
    const { id, versiSbmId } = (await call("POST", "/api/surat-tugas", stResa)).json();
    await pool.query(
      "insert into sbm_versi (tahun_anggaran, dasar_hukum, aktif, data) select 2027, 'Uji', true, data from sbm_versi limit 1",
    );
    expect((await call("GET", `/api/surat-tugas/${id}`)).json().versiSbmId).toBe(versiSbmId);
    const baru = (await call("POST", "/api/surat-tugas", stResa)).json();
    expect(baru.versiSbmId).not.toBe(versiSbmId);
    await pool.query("delete from surat_tugas");
    await pool.query("delete from sbm_versi where dasar_hukum = 'Uji'");
  });

  it("POST dengan ?berkasId menautkan berkas ke surat tugas baru", async () => {
    const { rows } = await pool.query<{ id: number }>(
      "insert into berkas (nama_asli, mime, ukuran, sha256, jenis) values ('st.pdf', 'application/pdf', 100, 'abcd1234abcd1234', 'st') returning id",
    );
    const berkasId = rows[0]?.id;
    const res = await call("POST", `/api/surat-tugas?berkasId=${berkasId}`, stResa);
    expect(res.statusCode).toBe(201);
    const stId = res.json().id;

    const { rows: rBerkas } = await pool.query<{ st_id: number }>("select st_id from berkas where id = $1", [berkasId]);
    expect(rBerkas[0]?.st_id).toBe(stId);
  });

  it("GET /:id/usulan-hotel mengembalikan daftar usulan hotel yang cocok", async () => {
    const stId = (await call("POST", "/api/surat-tugas", stResa)).json().id as number;
    const { rows: rBerkas } = await pool.query<{ id: number }>(
      "insert into berkas (st_id, nama_asli, mime, ukuran, sha256, jenis) values ($1, 'hotel.jpg', 'image/jpeg', 100, 'aaaa1111bbbb2222cccc3333dddd4444', 'hotel') returning id",
      [stId],
    );
    const bId = rBerkas[0]?.id;
    const hasilHotel = {
      namaHotel: "The Royal Alana",
      nomorInvoice: "INV-123",
      tamu: "Resa Adam",
      checkIn: "2026-09-10",
      checkOut: "2026-09-11",
      jumlahMalam: 1,
      tarifPerMalam: 850000,
      totalBiaya: 850000,
    };
    await pool.query(
      "insert into ekstraksi (berkas_id, status, model, hasil, selesai_at) values ($1, 'selesai', 'gemma4:cloud', $2, now())",
      [bId, JSON.stringify(hasilHotel)],
    );

    const res = await call("GET", `/api/surat-tugas/${stId}/usulan-hotel`);
    expect(res.statusCode).toBe(200);
    const usulan = res.json();
    expect(usulan).toHaveLength(1);
    expect(usulan[0].namaBerkas).toBe("hotel.jpg");
    expect(usulan[0].tarifRiilPerMalam).toBe(850000);
    expect(usulan[0].pelaksanaNama).toContain("Resa Adam");
  });

  it("GET /:id/usulan-transport mengembalikan usulan tiket dan transportasi", async () => {
    const stId = (await call("POST", "/api/surat-tugas", stResa)).json().id as number;
    const { rows: rBerkas } = await pool.query<{ id: number }>(
      "insert into berkas (st_id, nama_asli, mime, ukuran, sha256, jenis) values ($1, 'tiket_garuda.pdf', 'application/pdf', 100, 'ffff1111bbbb2222cccc3333dddd4444', 'tiket') returning id",
      [stId],
    );
    const bId = rBerkas[0]?.id;
    const hasilTiket = {
      maskapai: "Garuda Indonesia",
      kodeBooking: "XYZ999",
      nomorTiket: "126-1122334455",
      penumpang: "Resa Adam",
      asal: "Jakarta (CGK)",
      tujuan: "Denpasar (DPS)",
      tanggal: "2026-09-10",
      tarif: 1650000,
      arah: "pergi",
    };
    await pool.query(
      "insert into ekstraksi (berkas_id, status, model, hasil, selesai_at) values ($1, 'selesai', 'gpt-oss:120b-cloud', $2, now())",
      [bId, JSON.stringify(hasilTiket)],
    );

    const res = await call("GET", `/api/surat-tugas/${stId}/usulan-transport`);
    expect(res.statusCode).toBe(200);
    const usulan = res.json();
    expect(usulan).toHaveLength(1);
    expect(usulan[0].namaBerkas).toBe("tiket_garuda.pdf");
    expect(usulan[0].jenisBiaya).toBe("TIKET_PERGI");
    expect(usulan[0].tarifRiil).toBe(1650000);
    expect(usulan[0].pelaksanaNama).toContain("Resa Adam");
  });
});


