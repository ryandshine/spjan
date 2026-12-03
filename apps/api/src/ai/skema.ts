import { ZodError, z } from "zod";

/**
 * Ringkas galat validasi atau penguraian JSON untuk disimpan di kolom diagnostik internal.
 * Tidak menyertakan isi dokumen atau nilai input balasan model.
 */
export function ringkasGalatValidasi(error: unknown): string {
  if (error instanceof ZodError) {
    const bagian = error.issues.slice(0, 10).map((isu) => {
      const path = isu.path.length > 0 ? isu.path.map(String).join(".") : "(root)";
      if (isu.code === "custom") return `${path}: ${isu.code}`;
      const pesan = isu.message.replace(/\s+/g, " ").trim();
      return `${path}: ${isu.code} (${pesan})`;
    });
    return (bagian.join("; ") || "ZodError").slice(0, 500);
  }
  if (error instanceof SyntaxError) {
    return "JSON tidak terurai";
  }
  if (error instanceof Error) {
    return error.constructor?.name || error.name || "Error";
  }
  return typeof error;
}

/** JSON Schema untuk parameter `format` Ollama (tanpa kunci `$schema`). */
export function skemaJson(skema: z.ZodType): object {
  const hasil = { ...(z.toJSONSchema(skema) as Record<string, unknown>) };
  delete hasil.$schema;
  return hasil;
}

/** Ekstrak dan uraikan JSON dari balasan model AI, menangani kemungkinan blok kode markdown (```json ... ```) */
export function uraikanJsonAi(teks: string): unknown {
  const dipangkas = teks.trim();
  try {
    return JSON.parse(dipangkas);
  } catch {
    const match = dipangkas.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
    if (match?.[1]) {
      return JSON.parse(match[1].trim());
    }
    const awalObj = dipangkas.indexOf("{");
    const akhirObj = dipangkas.lastIndexOf("}");
    const awalArr = dipangkas.indexOf("[");
    const akhirArr = dipangkas.lastIndexOf("]");

    const adaObj = awalObj >= 0 && akhirObj > awalObj;
    const adaArr = awalArr >= 0 && akhirArr > awalArr;

    if (adaObj && (!adaArr || awalObj < awalArr)) {
      try {
        return JSON.parse(dipangkas.slice(awalObj, akhirObj + 1));
      } catch {}
    }
    if (adaArr) {
      try {
        return JSON.parse(dipangkas.slice(awalArr, akhirArr + 1));
      } catch {}
    }
    if (adaObj) {
      return JSON.parse(dipangkas.slice(awalObj, akhirObj + 1));
    }
    throw new Error("Format JSON tidak ditemukan dalam balasan model");
  }
}


/** Petunjuk bersama untuk bidang `perluDicek` pada semua prompt ekstraksi. */
export const PETUNJUK_PERLU_DICEK = `CATATAN PERLU DICEK:
- Isi "perluDicek" dengan daftar { "kolom": <nama kolom JSON persis seperti di skema>, "alasan": <alasan singkat bahasa Indonesia> } HANYA untuk kolom yang nilainya Anda tebak, buram, terpotong, bertentangan, atau tidak tertera di dokumen.
- Contoh: [{ "kolom": "totalBiaya", "alasan": "angka terpotong di foto" }]. Untuk kolom di dalam daftar, sebut urutannya, mis. "pelaksana[2].nip".
- Bila semua kolom terbaca jelas, isi [] (array kosong). Maksimal 10 catatan.`;
