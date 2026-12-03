import { AiGalat, catatPemakaian, type KlienAi, type PermintaanAi } from "./klien.js";

const ringkas = (teks: string) => teks.replace(/\s+/g, " ").slice(0, 200);

export const klienOllama: KlienAi = {
  async chat(p: PermintaanAi): Promise<string> {
    const body = {
      model: p.model,
      stream: false,
      ...(p.skema ? { format: p.skema } : {}),
      options: { temperature: 0, ...(p.maksToken ? { num_predict: p.maksToken } : {}) },
      messages: [{ role: "user", content: p.prompt, ...(p.gambar && p.gambar.length > 0 ? { images: p.gambar } : {}) }],
    };
    let status: number;
    let teks: string;
    try {
      const res = await fetch(`${p.baseUrl.replace(/\/+$/, "")}/api/chat`, {
        method: "POST",
        headers: { "content-type": "application/json" },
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
      throw new AiGalat("MODEL_TIDAK_TERSEDIA", `Ollama tidak terjangkau di ${p.baseUrl}.`);
    }
    if (status === 410) {
      throw new AiGalat("MODEL_PENSIUN", `Model "${p.model}" sudah dipensiunkan. Ganti di Pengaturan > Model AI.`);
    }
    if (status < 200 || status >= 300) {
      throw new AiGalat("MODEL_TIDAK_TERSEDIA", `Ollama menjawab ${status}: ${ringkas(teks)}`);
    }
    let balasan: {
      error?: unknown;
      message?: { content?: unknown } | null;
      prompt_eval_count?: number;
      eval_count?: number;
      done_reason?: unknown;
    };
    try {
      balasan = JSON.parse(teks);
    } catch {
      throw new AiGalat("HASIL_TIDAK_VALID", "Balasan Ollama tidak dapat dibaca.", "badan respons bukan JSON");
    }
    if (!balasan || typeof balasan !== "object" || Array.isArray(balasan)) {
      throw new AiGalat("HASIL_TIDAK_VALID", "Balasan Ollama tidak dapat dibaca.", "badan respons bukan objek JSON");
    }
    if (balasan.error !== undefined && balasan.error !== null) {
      const rawKode = typeof balasan.error === "object" ? (balasan.error as { code?: unknown }).code : undefined;
      const kode =
        (typeof rawKode === "string" && rawKode.trim()) || typeof rawKode === "number"
          ? String(rawKode).replace(/\s+/g, " ").trim().slice(0, 80)
          : "?";
      throw new AiGalat("HASIL_TIDAK_VALID", "Balasan Ollama tidak dapat dibaca.", `error=${kode}`);
    }
    const tokenMasuk = typeof balasan.prompt_eval_count === "number" ? balasan.prompt_eval_count : undefined;
    const tokenKeluar = typeof balasan.eval_count === "number" ? balasan.eval_count : undefined;
    catatPemakaian(p, tokenMasuk, tokenKeluar);
    const isi = balasan.message?.content;
    const doneReason =
      typeof balasan.done_reason === "string" && balasan.done_reason.trim()
        ? balasan.done_reason.replace(/\s+/g, " ").trim().slice(0, 40)
        : undefined;
    if (typeof isi !== "string") {
      const tipe = isi === null ? "null" : typeof isi;
      const rinci = doneReason ? `content bertipe ${tipe}; done_reason=${doneReason}` : `content bertipe ${tipe}`;
      throw new AiGalat("HASIL_TIDAK_VALID", "Balasan Ollama tidak dapat dibaca.", rinci);
    }
    // Hanya angka pemakaian yang dicatat, tidak pernah isi dokumen atau jawaban.
    console.log(
      `[ai] model=${p.model} gambar=${p.gambar?.length ?? 0} token_masuk=${tokenMasuk ?? "?"} token_keluar=${tokenKeluar ?? "?"} henti=${doneReason ?? "?"}`,
    );
    if (p.skema && doneReason === "length") {
      throw new AiGalat(
        "HASIL_TIDAK_VALID",
        "Jawaban model terpotong karena terlalu panjang.",
        `done_reason=length; maksToken=${p.maksToken ?? "bawaan"}; token_keluar=${tokenKeluar ?? "?"}`,
      );
    }
    return isi;
  },
};
