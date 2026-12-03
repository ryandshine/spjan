import { AiGalat, catatPemakaian, type KlienAi, type PermintaanAi } from "./klien.js";

const ringkas = (teks: string) => teks.replace(/\s+/g, " ").slice(0, 200);

/**
 * Alasan penolakan dari badan JSON `{ error: { code, message } }` (DashScope/OpenAI); kosong bila badan bukan JSON.
 * Key yang dikirim dan pola `sk-…` disamarkan agar tidak pernah muncul di pesan yang dibaca pengguna.
 */
function alasanPenolakan(teks: string, apiKey: string): { kode: string | null; pesan: string | null } {
  const aman = (s: string) => {
    const tanpaKey = s.split(apiKey).join("***").replace(/sk-[\w*.-]+/gi, "***");
    return ringkas(tanpaKey).slice(0, 160);
  };
  try {
    const galat = (JSON.parse(teks) as { error?: { code?: unknown; message?: unknown } }).error;
    const kode = typeof galat?.code === "string" && galat.code ? aman(galat.code) : null;
    const pesan = typeof galat?.message === "string" && galat.message ? aman(galat.message) : null;
    return { kode, pesan };
  } catch {
    return { kode: null, pesan: null };
  }
}

/** Tebak jenis gambar dari awalan base64; bawaan PNG (hasil pdftoppm). */
export function mimeGambar(b64: string): string {
  if (b64.startsWith("/9j/")) return "image/jpeg";
  if (b64.startsWith("UklGR")) return "image/webp";
  if (b64.startsWith("R0lGOD")) return "image/gif";
  return "image/png";
}

export interface OpsiKlienOpenAi {
  openRouterApiKey?: string;
  qwenApiKey?: string;
  referer?: string;
  judulAplikasi?: string;
}

const adalahOpenRouter = (baseUrl: string) => baseUrl.includes("openrouter.ai");

/**
 * Klien format OpenAI `chat/completions` (dipakai OpenRouter dan Qwen lewat DashScope/Model Studio).
 * Skema JSON tidak didukung semua model, jadi skema disisipkan ke prompt dan diminta `json_object`.
 */
export function buatKlienOpenAi(opsiOrKey: string | undefined | OpsiKlienOpenAi): KlienAi {
  const opsi: OpsiKlienOpenAi =
    typeof opsiOrKey === "string" || opsiOrKey === undefined ? { qwenApiKey: opsiOrKey } : opsiOrKey;
  return {
    async chat(p: PermintaanAi): Promise<string> {
      const openRouter = adalahOpenRouter(p.baseUrl);
      const apiKey = openRouter ? opsi.openRouterApiKey : opsi.qwenApiKey;
      if (!apiKey) {
        throw new AiGalat(
          "KUNCI_DITOLAK",
          openRouter
            ? "API key OpenRouter belum diatur (OPENROUTER_API_KEY)."
            : "API key Qwen belum diatur (QWEN_API_KEY atau DASHSCOPE_API_KEY).",
        );
      }
      const prompt = p.skema ? `${p.prompt}\n\nJawab hanya dengan JSON yang sesuai JSON Schema berikut:\n${JSON.stringify(p.skema)}` : p.prompt;
      const gambar = p.gambar ?? [];
      const content =
        gambar.length > 0
          ? [
              ...gambar.map((g) => ({ type: "image_url", image_url: { url: `data:${mimeGambar(g)};base64,${g}` } })),
              { type: "text", text: prompt },
            ]
          : prompt;
      const body = {
        model: p.model,
        stream: false,
        temperature: 0,
        ...(p.maksToken ? { max_tokens: p.maksToken } : {}),
        ...(p.skema ? { response_format: { type: "json_object" } } : {}),
        // DashScope: keluaran JSON hanya didukung tanpa mode berpikir; matikan eksplisit.
        ...(p.baseUrl.includes("dashscope") ? { enable_thinking: false } : {}),
        messages: [{ role: "user", content }],
      };
      const headers: Record<string, string> = {
        "content-type": "application/json",
        authorization: `Bearer ${apiKey}`,
      };
      if (openRouter) {
        if (opsi.referer) headers["HTTP-Referer"] = opsi.referer;
        headers["X-Title"] = opsi.judulAplikasi ?? "SPJAN";
      }
      let status: number;
      let teks: string;
      try {
        const res = await fetch(`${p.baseUrl.replace(/\/+$/, "")}/chat/completions`, {
          method: "POST",
          headers,
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(p.timeoutMs ?? 120_000),
        });
        status = res.status;
        teks = await res.text();
      } catch (error) {
        const nama = (error as Error).name;
        if (nama === "TimeoutError" || nama === "AbortError") {
          throw new AiGalat("WAKTU_HABIS", "Model tidak menjawab dalam batas waktu.");
        }
        throw new AiGalat("MODEL_TIDAK_TERSEDIA", `Layanan model tidak terjangkau di ${p.baseUrl}.`);
      }
      if (status === 401) {
        const { kode, pesan } = alasanPenolakan(teks, apiKey);
        const namaEnv = openRouter ? "OPENROUTER_API_KEY" : "QWEN_API_KEY";
        throw new AiGalat(
          "KUNCI_DITOLAK",
          `API key ditolak (401${kode ? `, ${kode}` : ""}${pesan ? `: ${pesan}` : ""}). Periksa ${namaEnv} di environment server.`,
        );
      }
      if (status === 402) {
        const { kode, pesan } = alasanPenolakan(teks, apiKey);
        throw new AiGalat(
          "KUNCI_DITOLAK",
          openRouter
            ? `Saldo kredit OpenRouter habis atau tidak mencukupi (402${kode ? `, ${kode}` : ""}${pesan ? `: ${pesan}` : ""}). Isi ulang kredit di akun OpenRouter.`
            : `Saldo atau kuota layanan model tidak mencukupi (402${kode ? `, ${kode}` : ""}${pesan ? `: ${pesan}` : ""}).`,
        );
      }
      if (status === 403) {
        // 403 berbeda dari 401: key dikenali, tetapi akun/workspace tidak boleh memakai model atau kuotanya habis.
        const { kode, pesan } = alasanPenolakan(teks, apiKey);
        const penyedia = openRouter ? "OpenRouter" : "Model Studio";
        const rincian = openRouter ? "izin model, saldo, dan pengaturan" : "izin model, kuota, dan wilayah";
        throw new AiGalat(
          "KUNCI_DITOLAK",
          `Akses ditolak (403${kode ? `, ${kode}` : ""}${pesan ? `: ${pesan}` : ""}): key dikenali, tetapi akun tidak boleh memakai model ${p.model}. Periksa ${rincian} di ${penyedia}.`,
        );
      }
      if (status === 429) {
        throw new AiGalat("BATAS_PERMINTAAN", `Kuota atau batas permintaan model tercapai: ${ringkas(teks)}`);
      }
      if (status < 200 || status >= 300) {
        throw new AiGalat("MODEL_TIDAK_TERSEDIA", `Layanan model menjawab ${status}: ${ringkas(teks)}`);
      }
      let balasan: {
        error?: { code?: unknown } | null;
        choices?: { message?: { content?: unknown }; finish_reason?: unknown }[];
        usage?: { prompt_tokens?: number; completion_tokens?: number };
      };
      try {
        balasan = JSON.parse(teks);
      } catch {
        throw new AiGalat("HASIL_TIDAK_VALID", "Balasan model tidak dapat dibaca.", "badan respons bukan JSON");
      }
      if (!balasan || typeof balasan !== "object" || Array.isArray(balasan)) {
        throw new AiGalat("HASIL_TIDAK_VALID", "Balasan model tidak dapat dibaca.", "badan respons bukan objek JSON");
      }
      if (balasan.error !== undefined && balasan.error !== null) {
        const rawKode = typeof balasan.error === "object" ? (balasan.error as { code?: unknown }).code : undefined;
        const kode =
          (typeof rawKode === "string" && rawKode.trim()) || typeof rawKode === "number"
            ? String(rawKode).split(apiKey).join("***").replace(/sk-[\w*.-]+/gi, "***").replace(/\s+/g, " ").trim().slice(0, 80)
            : "?";
        throw new AiGalat("HASIL_TIDAK_VALID", "Balasan model tidak dapat dibaca.", `error=${kode}`);
      }
      const tokenMasuk = typeof balasan.usage?.prompt_tokens === "number" ? balasan.usage.prompt_tokens : undefined;
      const tokenKeluar = typeof balasan.usage?.completion_tokens === "number" ? balasan.usage.completion_tokens : undefined;
      catatPemakaian(p, tokenMasuk, tokenKeluar);
      if (!Array.isArray(balasan.choices) || balasan.choices.length === 0) {
        throw new AiGalat("HASIL_TIDAK_VALID", "Balasan model tidak dapat dibaca.", "choices kosong");
      }
      const pilihan = balasan.choices[0];
      const isi = pilihan?.message?.content;
      const finishReason =
        typeof pilihan?.finish_reason === "string" && pilihan.finish_reason.trim()
          ? pilihan.finish_reason.replace(/\s+/g, " ").trim().slice(0, 40)
          : undefined;
      if (typeof isi !== "string") {
        const tipe = isi === null ? "null" : typeof isi;
        const rinci = finishReason ? `content bertipe ${tipe}; finish_reason=${finishReason}` : `content bertipe ${tipe}`;
        throw new AiGalat("HASIL_TIDAK_VALID", "Balasan model tidak dapat dibaca.", rinci);
      }
      // Hanya angka pemakaian yang dicatat, tidak pernah isi dokumen atau jawaban.
      console.log(
        `[ai] model=${p.model} gambar=${gambar.length} token_masuk=${tokenMasuk ?? "?"} token_keluar=${tokenKeluar ?? "?"} henti=${finishReason ?? "?"}`,
      );
      if (p.skema && finishReason === "length") {
        throw new AiGalat(
          "HASIL_TIDAK_VALID",
          "Jawaban model terpotong karena terlalu panjang.",
          `finish_reason=length; maksToken=${p.maksToken ?? "bawaan"}; token_keluar=${tokenKeluar ?? "?"}`,
        );
      }
      return isi;
    },
  };
}
