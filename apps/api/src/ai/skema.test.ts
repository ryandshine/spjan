import { describe, expect, it } from "vitest";
import { z } from "zod";

import { ringkasGalatValidasi } from "./skema.js";

describe("ringkasGalatValidasi", () => {
  it("menyusun path, code, dan message untuk ZodError", () => {
    const skema = z.object({
      tanggal: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Format YYYY-MM-DD"),
      pelaksana: z.array(
        z.object({
          etape: z.array(z.object({ tanggalBerangkat: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Format YYYY-MM-DD") })),
        }),
      ),
    });
    const hasil = skema.safeParse({
      tanggal: "08-09-2026",
      pelaksana: [{ etape: [{ tanggalBerangkat: "10-09-2026" }] }],
    });
    expect(hasil.success).toBe(false);
    if (hasil.success) return;

    const rinci = ringkasGalatValidasi(hasil.error);
    expect(rinci).toBe(
      "tanggal: invalid_format (Format YYYY-MM-DD); pelaksana.0.etape.0.tanggalBerangkat: invalid_format (Format YYYY-MM-DD)",
    );
    expect(rinci).not.toContain("08-09-2026");
    expect(rinci).not.toContain("10-09-2026");
  });

  it("menandai path akar sebagai (root) bila ZodError tanpa path", () => {
    const hasil = z.object({ nomor: z.string() }).safeParse("isi-dokumen-rahasia");
    expect(hasil.success).toBe(false);
    if (hasil.success) return;

    const rinci = ringkasGalatValidasi(hasil.error);
    expect(rinci).toContain("(root): invalid_type");
    expect(rinci).not.toContain("isi-dokumen-rahasia");
  });

  it("membatasi maksimal 10 isu dan total panjang 500 karakter", () => {
    const bidang = Object.fromEntries(
      Array.from({ length: 15 }, (_, i) => [
        `kolom_panjang_sekali_nomor_${i}_${"x".repeat(30)}`,
        z.string().min(1),
      ]),
    );
    const hasil = z.object(bidang).safeParse({});
    expect(hasil.success).toBe(false);
    if (hasil.success) return;

    const rinci = ringkasGalatValidasi(hasil.error);
    expect(rinci.length).toBeLessThanOrEqual(500);
    expect(rinci.split("; ").length).toBeLessThanOrEqual(10);
  });

  it("menyembunyikan message pada isu custom agar nilai sensitif tidak bocor", () => {
    const skema = z
      .object({ nama: z.string() })
      .refine((v) => v.nama !== "Budi Santoso", { path: ["nama"], message: "Nama Budi Santoso ditolak" });
    const hasil = skema.safeParse({ nama: "Budi Santoso" });
    expect(hasil.success).toBe(false);
    if (hasil.success) return;

    const rinci = ringkasGalatValidasi(hasil.error);
    expect(rinci).toBe("nama: custom");
    expect(rinci).not.toContain("Budi Santoso");
    expect(rinci).not.toContain("ditolak");
  });

  it("mengembalikan 'JSON tidak terurai' untuk SyntaxError tanpa potongan teks balasan", () => {
    let err: unknown;
    try {
      JSON.parse("{NAMA_PEGAWAI_RAHASIA_19780310");
    } catch (e) {
      err = e;
    }
    expect(err).toBeInstanceOf(SyntaxError);
    const rinci = ringkasGalatValidasi(err);
    expect(rinci).toBe("JSON tidak terurai");
    expect(rinci).not.toContain("NAMA_PEGAWAI");
    expect(rinci).not.toContain("19780310");
  });

  it("hanya mengembalikan nama kelas atau tipe untuk galat lain", () => {
    expect(ringkasGalatValidasi(new Error("bocoran dokumen rahasia"))).toBe("Error");
    expect(ringkasGalatValidasi(new TypeError("nilai sensitif"))).toBe("TypeError");
    expect(ringkasGalatValidasi("teks rahasia langsung")).toBe("string");
  });
});
