import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";

import { AiGalat } from "./klien.js";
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

    it("tidak pernah membocorkan key yang dikirim, walau layanan menggemakannya", async () => {
      const galat = await tolak(
        401,
        JSON.stringify({ error: { code: "invalid_api_key", message: `Incorrect API key provided: ${KUNCI}. Also sk-abc123***xyz.` } }),
      );
      expect(galat.message).not.toContain(KUNCI);
      expect(galat.message).not.toContain("sk-abc123");
    });
  });

  it("memilih format dari alamat dan menebak jenis gambar", () => {
    expect(formatOpenAi("https://dashscope-intl.aliyuncs.com/compatible-mode/v1")).toBe(true);
    expect(formatOpenAi("https://openrouter.ai/api/v1/")).toBe(true);
    expect(formatOpenAi("http://172.17.0.1:11434")).toBe(false);
    expect(mimeGambar("iVBORw0")).toBe("image/png");
    expect(mimeGambar("/9j/4AAQ")).toBe("image/jpeg");
  });
});
