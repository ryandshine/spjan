import { MAKS_PELAKSANA } from "@spjan/shared";
import { describe, expect, it } from "vitest";
import { AiGalat, type KonfigurasiAi } from "../ai/klien.js";
import { klienPalsu } from "../test-support/helpers.js";
import { ekstrakSt } from "./st.js";

const konf: KonfigurasiAi = { llmUrl: "http://x:1", modelTeks: "m-teks", modelGambar: "m-gambar" };

const validStJson = JSON.stringify({
  nomor: "ST.226/PPS/2026",
  tanggal: "2026-09-08",
  kegiatan: "Koordinasi",
  pelaksana: [
    {
      nama: "Gunadi Firdaus",
      nip: "197803101997031001",
      jabatan: "Kasubdit",
      etape: [
        {
          tujuan: "Bali",
          tanggalBerangkat: "2026-09-10",
          tanggalKembali: "2026-09-11",
        },
      ],
    },
  ],
});

describe("ekstrakSt", () => {
  it("dokumen berteks memanggil model teks dan mengembalikan hasil valid", async () => {
    const klien = klienPalsu(() => validStJson);
    const { model, hasil } = await ekstrakSt(klien, konf, { teks: "SURAT TUGAS...", gambar: [] });
    expect(model).toBe("m-teks");
    expect(hasil.nomor).toBe("ST.226/PPS/2026");
    expect(hasil.pelaksana).toHaveLength(1);
    expect(klien.panggilan[0]?.prompt).toContain("SURAT TUGAS...");
  });

  it("berhasil membaca JSON yang dibungkus blok kode markdown ```json", async () => {
    const klien = klienPalsu(() => `\`\`\`json\n${validStJson}\n\`\`\``);
    const { hasil } = await ekstrakSt(klien, konf, { teks: "SURAT TUGAS...", gambar: [] });
    expect(hasil.nomor).toBe("ST.226/PPS/2026");
  });

  it("melempar MODEL_BELUM_DIATUR bila model teks null", async () => {
    const klien = klienPalsu(() => validStJson);
    await expect(ekstrakSt(klien, { ...konf, modelTeks: null }, { teks: "ST", gambar: [] })).rejects.toMatchObject({
      kode: "MODEL_BELUM_DIATUR",
    });
  });

  it("melempar BERKAS_TIDAK_TERBACA bila teks dokumen kosong", async () => {
    const klien = klienPalsu(() => validStJson);
    await expect(ekstrakSt(klien, konf, { teks: "   ", gambar: [] })).rejects.toMatchObject({
      kode: "BERKAS_TIDAK_TERBACA",
    });
  });

  it("coba ulang sekali jika respons pertama tidak valid", async () => {
    const klien = klienPalsu((_p, ke) => (ke === 1 ? "invalid json" : validStJson));
    const { hasil } = await ekstrakSt(klien, konf, { teks: "ST...", gambar: [] });
    expect(hasil.nomor).toBe("ST.226/PPS/2026");
    expect(klien.panggilan).toHaveLength(2);
    expect(klien.panggilan[1]?.prompt).toContain("tidak valid");
  });

  it("melempar HASIL_TIDAK_VALID jika dua kali respons tidak valid", async () => {
    const klien = klienPalsu(() => '{"nomor": 123}');
    await expect(ekstrakSt(klien, konf, { teks: "ST...", gambar: [] })).rejects.toMatchObject({
      kode: "HASIL_TIDAK_VALID",
    });
    expect(klien.panggilan).toHaveLength(2);
  });

  it("pelaksana tanpa etape di baris berikutnya otomatis mewarisi etape sebelumnya", async () => {
    const rawDenganEtapeKosong = JSON.stringify({
      nomor: "ST.226/PPS/2026",
      tanggal: "2026-09-08",
      kegiatan: "Koordinasi",
      pelaksana: [
        {
          nama: "Pelaksana 1",
          nip: "197803101997031001",
          jabatan: "Kasubdit",
          etape: [
            {
              tujuan: "Bali",
              tanggalBerangkat: "2026-09-10",
              tanggalKembali: "2026-09-11",
            },
          ],
        },
        {
          nama: "Pelaksana 2",
          nip: null,
          jabatan: "Staf",
          etape: [],
        },
      ],
    });
    const klien = klienPalsu(() => rawDenganEtapeKosong);
    const { hasil } = await ekstrakSt(klien, konf, { teks: "SURAT TUGAS...", gambar: [] });
    expect(hasil.pelaksana).toHaveLength(2);
    expect(hasil.pelaksana[1]?.etape).toEqual(hasil.pelaksana[0]?.etape);
    expect(hasil.perluDicek).toEqual([{ kolom: "pelaksana[1].etape", alasan: "jadwal disalin dari pelaksana sebelumnya" }]);
  });

  it("prompt meminta catatan perluDicek dan skema memuatnya", async () => {
    const klien = klienPalsu(() => validStJson);
    await ekstrakSt(klien, konf, { teks: "SURAT TUGAS...", gambar: [] });
    expect(klien.panggilan[0]?.prompt).toContain("perluDicek");
    expect(JSON.stringify(klien.panggilan[0]?.skema)).toContain("perluDicek");
  });

  it("dokumen pindaian gambar memanggil model gambar", async () => {
    const klien = klienPalsu(() => validStJson);
    const { model, hasil } = await ekstrakSt(klien, konf, { teks: "", gambar: ["base64-1", "base64-2"] });
    expect(model).toBe("m-gambar");
    expect(hasil.nomor).toBe("ST.226/PPS/2026");
    expect(klien.panggilan[0]?.gambar).toHaveLength(2);
  });

  it("melempar HASIL_TIDAK_VALID dengan rinci path yang salah jika skema dilanggar dua kali", async () => {
    const stTanggalSalah = JSON.stringify({
      nomor: "ST.226/PPS/2026",
      tanggal: "2026-09-08",
      kegiatan: "Koordinasi",
      pelaksana: [
        {
          nama: "Gunadi Firdaus",
          nip: null,
          jabatan: "Kasubdit",
          etape: [{ tujuan: "Bali", tanggalBerangkat: "10-09-2026", tanggalKembali: "2026-09-11" }],
        },
      ],
    });
    const klien = klienPalsu(() => stTanggalSalah);
    const err = await ekstrakSt(klien, konf, { teks: "SURAT TUGAS RAHASIA...", gambar: [] }).catch((e) => e);
    expect(err).toBeInstanceOf(AiGalat);
    expect(err).toMatchObject({
      kode: "HASIL_TIDAK_VALID",
      message: "Model tidak mengembalikan data Surat Tugas yang valid.",
    });
    expect((err as AiGalat).rinci).toContain("pelaksana.0.etape.0.tanggalBerangkat");
    expect((err as AiGalat).rinci).toContain("invalid_format");
    expect((err as AiGalat).rinci).not.toContain("10-09-2026");
    expect((err as AiGalat).rinci).not.toContain("Gunadi Firdaus");
    expect(klien.panggilan).toHaveLength(2);
  });

  it("melempar HASIL_TIDAK_VALID dengan rinci too_big bila jumlah pelaksana melampaui MAKS_PELAKSANA", async () => {
    const stBerlebih = JSON.stringify({
      nomor: "ST.999/PPS/2026",
      tanggal: "2026-12-03",
      kegiatan: "Rapat",
      pelaksana: Array.from({ length: MAKS_PELAKSANA + 1 }, (_, i) => ({
        nama: `Pelaksana ${i + 1}`,
        nip: null,
        jabatan: "Staf",
        etape: [{ tujuan: "Bali", tanggalBerangkat: "2026-12-05", tanggalKembali: "2026-12-07" }],
      })),
    });
    const klien = klienPalsu(() => stBerlebih);
    const err = await ekstrakSt(klien, konf, { teks: "SURAT TUGAS...", gambar: [] }).catch((e) => e);
    expect(err).toBeInstanceOf(AiGalat);
    expect(err).toMatchObject({ kode: "HASIL_TIDAK_VALID" });
    expect((err as AiGalat).rinci).toContain("pelaksana: too_big");
    expect((err as AiGalat).rinci).not.toContain("Pelaksana 1");
  });

  it("ekstraksi ST dengan 32 pelaksana berhasil dalam satu panggilan", async () => {
    const st32Json = JSON.stringify({
      nomor: "ST.320/PPS/2026",
      tanggal: "2026-12-03",
      kegiatan: "Rapat koordinasi nasional",
      pelaksana: Array.from({ length: 32 }, (_, i) => ({
        nama: `Pelaksana ${i + 1}`,
        nip: null,
        jabatan: "Staf",
        etape: [{ tujuan: "Bali", tanggalBerangkat: "2026-12-05", tanggalKembali: "2026-12-07" }],
      })),
    });
    const klien = klienPalsu(() => st32Json);
    const { hasil } = await ekstrakSt(klien, konf, { teks: "SURAT TUGAS 32 PELAKSANA...", gambar: [] });
    expect(hasil.pelaksana).toHaveLength(32);
    expect(klien.panggilan).toHaveLength(1);
  });
});
