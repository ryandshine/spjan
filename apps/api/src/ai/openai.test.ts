import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AiGalat, pemakaianKosong } from "./klien.js";
import { buatKlienOpenAi, mimeGambar } from "./openai.js";
import { formatOpenAi } from "./pilih.js";

let server: http.Server | null = null;
afterEach(() => new Promise<void>((selesai) => (server ? server.close(() => selesai()) : selesai())));

async function mulai(handler: http.RequestListener): Promise<string> {
  server = http.createServer(handler);
  await new Promise<void>((ok) => server?.listen(0, "127.0.0.1", ok));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

describe("klien OpenAI-compatible (Qwen)", () => {
  it("mengirim key, model, gambar data URL, skema di prompt, dan json_object; mengembalikan isi", async () => {
    let diterima: Record<string, unknown> = {};
    const baseUrl = await mulai((req, res) => {
      let body = "";
      req.on("data", (c) => (body += c));
      req.on("end", () => {
        diterima = { url: req.url, auth: req.headers.authorization, ...JSON.parse(body) };
        res.setHeader("content-type", "application/json");
        res.end(JSON.stringify({ choices: [{ message: { content: '{"jenis":"hotel"}' }, finish_reason: "stop" }] }));
      });
    });
    const skema = { type: "object", properties: { jenis: { type: "string" } } };
    const balasan = await buatKlienOpenAi("kunci-uji").chat({
      baseUrl: `${baseUrl}/v1/`,
      model: "qwen-vl-max",
      prompt: "baca",
      gambar: ["/9j/AAA"],
      skema,
      maksToken: 100,
    });
    expect(balasan).toBe('{"jenis":"hotel"}');
    expect(diterima).toMatchObject({
      url: "/v1/chat/completions",
      auth: "Bearer kunci-uji",
      model: "qwen-vl-max",
      temperature: 0,
      max_tokens: 100,
      response_format: { type: "json_object" },
    });
    expect(diterima).not.toHaveProperty("enable_thinking");
    const pesan = (diterima.messages as { content: { type: string; text?: string; image_url?: { url: string } }[] }[])[0];
    expect(pesan?.content[0]).toEqual({ type: "image_url", image_url: { url: "data:image/jpeg;base64,/9j/AAA" } });
    expect(pesan?.content[1]?.text).toContain(JSON.stringify(skema));
  });

  it("mematikan mode berpikir untuk DashScope", async () => {
    let diterima: Record<string, unknown> = {};
    const baseUrl = await mulai((req, res) => {
      let body = "";
      req.on("data", (c) => (body += c));
      req.on("end", () => {
        diterima = JSON.parse(body);
        res.end(JSON.stringify({ choices: [{ message: { content: "ok" } }] }));
      });
    });
    // Alamat lokal dengan penanda "dashscope" di path agar terdeteksi sebagai DashScope.
    await buatKlienOpenAi("k").chat({ baseUrl: `${baseUrl}/dashscope/compatible-mode/v1`, model: "qwen-plus", prompt: "p" });
    expect(diterima).toMatchObject({ enable_thinking: false });
  });

  it("tanpa API key dan key ditolak menjadi KUNCI_DITOLAK; 429 menjadi BATAS_PERMINTAAN", async () => {
    await expect(buatKlienOpenAi(undefined).chat({ baseUrl: "http://x/v1", model: "m", prompt: "p" })).rejects.toMatchObject({
      kode: "KUNCI_DITOLAK",
    });
    const baseUrl = await mulai((_req, res) => {
      res.statusCode = 401;
      res.end("invalid key");
    });
    const galat = await buatKlienOpenAi("salah").chat({ baseUrl: `${baseUrl}/v1`, model: "m", prompt: "p" }).catch((e: unknown) => e);
    expect(galat).toBeInstanceOf(AiGalat);
    expect((galat as AiGalat).kode).toBe("KUNCI_DITOLAK");
    await new Promise<void>((ok) => server?.close(() => ok()));
    const url429 = await mulai((_req, res) => {
      res.statusCode = 429;
      res.end("quota exceeded");
    });
    await expect(buatKlienOpenAi("k").chat({ baseUrl: `${url429}/v1`, model: "m", prompt: "p" })).rejects.toMatchObject({
      kode: "BATAS_PERMINTAAN",
    });
  });

  describe("penolakan 401 dan 403 menyebut alasan dari layanan", () => {
    const KUNCI = "kunci-rahasia-uji-123";
    const tolak = async (status: number, body: string, model = "qwen-plus") => {
      const baseUrl = await mulai((_req, res) => {
        res.statusCode = status;
        res.setHeader("content-type", "application/json");
        res.end(body);
      });
      const galat = await buatKlienOpenAi(KUNCI).chat({ baseUrl: `${baseUrl}/v1`, model, prompt: "p" }).catch((e: unknown) => e);
      expect(galat).toBeInstanceOf(AiGalat);
      return galat as AiGalat;
    };

    it("401: key salah, memuat kode dari layanan dan saran memeriksa QWEN_API_KEY", async () => {
      const galat = await tolak(401, JSON.stringify({ error: { code: "invalid_api_key", message: "Invalid API-key provided." } }));
      expect(galat.kode).toBe("KUNCI_DITOLAK");
      expect(galat.message).toContain("401");
      expect(galat.message).toContain("invalid_api_key");
      expect(galat.message).toContain("QWEN_API_KEY");
    });

    it("403: key dikenali tetapi akses ditolak, memuat kode, pesan, nama model, dan tidak menyuruh mengganti key", async () => {
      const galat = await tolak(403, JSON.stringify({ error: { code: "AccessDenied", message: "Access denied: model not authorized." } }));
      expect(galat.kode).toBe("KUNCI_DITOLAK");
      expect(galat.message).toContain("403");
      expect(galat.message).toContain("AccessDenied");
      expect(galat.message).toContain("Access denied: model not authorized.");
      expect(galat.message).toContain("qwen-plus");
      expect(galat.message).toContain("Model Studio");
      expect(galat.message).not.toContain("QWEN_API_KEY");
    });

    it("403 dengan badan yang bukan JSON tetap menghasilkan pesan yang berguna", async () => {
      const galat = await tolak(403, "<html>forbidden</html>");
      expect(galat.kode).toBe("KUNCI_DITOLAK");
      expect(galat.message).toContain("403");
      expect(galat.message).toContain("Model Studio");
      expect(galat.message).not.toContain("<html>");
    });

    it("tidak pernah membocorkan key yang dikirim, walau layanan menggemakannya (termasuk sk-or-...)", async () => {
      const galat = await tolak(
        401,
        JSON.stringify({ error: { code: "invalid_api_key", message: `Incorrect API key provided: ${KUNCI}. Also sk-abc123***xyz and sk-or-v1-rahasia999.` } }),
      );
      expect(galat.message).not.toContain(KUNCI);
      expect(galat.message).not.toContain("sk-abc123");
      expect(galat.message).not.toContain("sk-or-v1-rahasia999");
    });
  });

  describe("OpenRouter: pemilihan key, header, dan pesan galat 401/402/403", () => {
    it("memilih OPENROUTER_API_KEY untuk URL openrouter.ai, mengirim header HTTP-Referer & X-Title, dan tidak mengirim enable_thinking", async () => {
      let diterima: { auth?: string; referer?: string; title?: string; body?: Record<string, unknown> } = {};
      const baseUrl = await mulai((req, res) => {
        let body = "";
        req.on("data", (c) => (body += c));
        req.on("end", () => {
          diterima = {
            auth: req.headers.authorization,
            referer: req.headers["http-referer"] as string | undefined,
            title: req.headers["x-title"] as string | undefined,
            body: JSON.parse(body),
          };
          res.end(JSON.stringify({ choices: [{ message: { content: "ok" } }] }));
        });
      });
      const klien = buatKlienOpenAi({
        openRouterApiKey: "sk-or-v1-test",
        qwenApiKey: "sk-qwen-test",
        referer: "https://spjan.ditpps.com",
        judulAplikasi: "SPJAN",
      });
      await klien.chat({ baseUrl: `${baseUrl}/openrouter.ai/api/v1`, model: "qwen/qwen-plus", prompt: "p" });
      expect(diterima.auth).toBe("Bearer sk-or-v1-test");
      expect(diterima.referer).toBe("https://spjan.ditpps.com");
      expect(diterima.title).toBe("SPJAN");
      expect(diterima.body).not.toHaveProperty("enable_thinking");

      await klien.chat({ baseUrl: `${baseUrl}/v1`, model: "qwen-plus", prompt: "p" });
      expect(diterima.auth).toBe("Bearer sk-qwen-test");
      expect(diterima.referer).toBeUndefined();
      expect(diterima.title).toBeUndefined();
    });

    it("key OpenRouter kosong menyebut OPENROUTER_API_KEY", async () => {
      await expect(
        buatKlienOpenAi({ qwenApiKey: "sk-qwen-saja" }).chat({
          baseUrl: "https://openrouter.ai/api/v1",
          model: "qwen/qwen-plus",
          prompt: "p",
        }),
      ).rejects.toMatchObject({
        kode: "KUNCI_DITOLAK",
        message: expect.stringContaining("OPENROUTER_API_KEY"),
      });
    });

    it("401, 402, dan 403 OpenRouter memberi pesan yang sesuai", async () => {
      const tolakOr = async (status: number, body: string) => {
        const baseUrl = await mulai((_req, res) => {
          res.statusCode = status;
          res.setHeader("content-type", "application/json");
          res.end(body);
        });
        const klien = buatKlienOpenAi({ openRouterApiKey: "sk-or-v1-rahasia" });
        const galat = await klien
          .chat({ baseUrl: `${baseUrl}/openrouter.ai/api/v1`, model: "qwen/qwen-plus", prompt: "p" })
          .catch((e: unknown) => e);
        expect(galat).toBeInstanceOf(AiGalat);
        await new Promise<void>((ok) => server?.close(() => ok()));
        server = null;
        return galat as AiGalat;
      };

      const g401 = await tolakOr(401, JSON.stringify({ error: { code: 401, message: "No auth credentials found" } }));
      expect(g401.kode).toBe("KUNCI_DITOLAK");
      expect(g401.message).toContain("OPENROUTER_API_KEY");
      expect(g401.message).not.toContain("QWEN_API_KEY");

      const g402 = await tolakOr(402, JSON.stringify({ error: { message: "Insufficient credits" } }));
      expect(g402.kode).toBe("KUNCI_DITOLAK");
      expect(g402.message).toContain("402");
      expect(g402.message).toContain("Saldo kredit OpenRouter habis");

      const g403 = await tolakOr(403, JSON.stringify({ error: { message: "Key limit exceeded" } }));
      expect(g403.kode).toBe("KUNCI_DITOLAK");
      expect(g403.message).toContain("403");
      expect(g403.message).toContain("OpenRouter");
      expect(g403.message).not.toContain("Model Studio");
    });
  });

  it("memilih format dari alamat dan menebak jenis gambar", () => {
    expect(formatOpenAi("https://dashscope-intl.aliyuncs.com/compatible-mode/v1")).toBe(true);
    expect(formatOpenAi("https://openrouter.ai/api/v1/")).toBe(true);
    expect(formatOpenAi("http://172.17.0.1:11434")).toBe(false);
    expect(mimeGambar("iVBORw0")).toBe("image/png");
    expect(mimeGambar("/9j/4AAQ")).toBe("image/jpeg");
  });

  describe("respons 200 tidak valid atau terpotong", () => {
    const panggil200 = async (body: string, ekstra: { skema?: object; maksToken?: number; pemakaian?: ReturnType<typeof pemakaianKosong> } = {}) => {
      const baseUrl = await mulai((_req, res) => {
        res.statusCode = 200;
        res.setHeader("content-type", "application/json");
        res.end(body);
      });
      const hasil = await buatKlienOpenAi("kunci-uji")
        .chat({ baseUrl: `${baseUrl}/v1`, model: "qwen/qwen-plus", prompt: "p", ...ekstra })
        .catch((e: unknown) => e);
      await new Promise<void>((ok) => server?.close(() => ok()));
      server = null;
      return hasil;
    };

    it("200 bukan JSON, choices kosong, error ber-code, dan content null mengisi rinci tanpa membocorkan teks", async () => {
      const gBukanJson = (await panggil200("<html>RAHASIA_DOKUMEN_502</html>")) as AiGalat;
      expect(gBukanJson).toBeInstanceOf(AiGalat);
      expect(gBukanJson).toMatchObject({
        kode: "HASIL_TIDAK_VALID",
        message: "Balasan model tidak dapat dibaca.",
        rinci: "badan respons bukan JSON",
      });
      expect(gBukanJson.rinci).not.toContain("RAHASIA");

      const gChoicesKosong = (await panggil200(JSON.stringify({ choices: [] }))) as AiGalat;
      expect(gChoicesKosong).toMatchObject({
        kode: "HASIL_TIDAK_VALID",
        message: "Balasan model tidak dapat dibaca.",
        rinci: "choices kosong",
      });

      const gObjError = (await panggil200(
        JSON.stringify({ error: { code: "provider_error", message: "Pesan rahasia penyedia jangan bocor" } }),
      )) as AiGalat;
      expect(gObjError).toMatchObject({
        kode: "HASIL_TIDAK_VALID",
        message: "Balasan model tidak dapat dibaca.",
        rinci: "error=provider_error",
      });
      expect(gObjError.rinci).not.toContain("rahasia");
      expect(gObjError.message).not.toContain("rahasia");

      const gNull = (await panggil200(
        JSON.stringify({ choices: [{ message: { content: null }, finish_reason: "content_filter" }] }),
      )) as AiGalat;
      expect(gNull).toMatchObject({
        kode: "HASIL_TIDAK_VALID",
        message: "Balasan model tidak dapat dibaca.",
        rinci: "content bertipe null; finish_reason=content_filter",
      });
    });

    it("finish_reason length dengan skema melempar AiGalat terpotong setelah mencatat pemakaian dan log [ai]", async () => {
      const logSpy = vi.spyOn(console, "log").mockImplementation(() => undefined);
      try {
        const pemakaian = pemakaianKosong();
        const skema = { type: "object", properties: { nomor: { type: "string" } } };
        const gDenganMaks = (await panggil200(
          JSON.stringify({
            choices: [{ message: { content: '{"nomor":"ST.1' }, finish_reason: "length" }],
            usage: { prompt_tokens: 120, completion_tokens: 4096 },
          }),
          { skema, maksToken: 4096, pemakaian },
        )) as AiGalat;

        expect(gDenganMaks).toBeInstanceOf(AiGalat);
        expect(gDenganMaks).toMatchObject({
          kode: "HASIL_TIDAK_VALID",
          message: "Jawaban model terpotong karena terlalu panjang.",
          rinci: "finish_reason=length; maksToken=4096; token_keluar=4096",
        });
        expect(pemakaian).toEqual({ panggilan: 1, tokenMasuk: 120, tokenKeluar: 4096, model: "qwen/qwen-plus" });
        const logBaris = logSpy.mock.calls.flat().join(" ");
        expect(logBaris).toContain("[ai]");
        expect(logBaris).toContain("token_keluar=4096");
        expect(logBaris).toContain("henti=length");

        const gBawaan = (await panggil200(
          JSON.stringify({
            choices: [{ message: { content: '{"nomor":"ST.2' }, finish_reason: "length" }],
          }),
          { skema },
        )) as AiGalat;
        expect(gBawaan.rinci).toBe("finish_reason=length; maksToken=bawaan; token_keluar=?");
      } finally {
        logSpy.mockRestore();
      }
    });

    it("finish_reason length tanpa skema tetap mengembalikan isi", async () => {
      const hasil = await panggil200(
        JSON.stringify({
          choices: [{ message: { content: "jawaban panjang terpotong" }, finish_reason: "length" }],
        }),
      );
      expect(hasil).toBe("jawaban panjang terpotong");
    });
  });
});
