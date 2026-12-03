import { config } from "../config.js";
import type { KlienAi } from "./klien.js";
import { klienOllama } from "./ollama.js";
import { buatKlienOpenAi, type OpsiKlienOpenAi } from "./openai.js";

/** URL berformat OpenAI (`.../v1`, `.../compatible-mode/v1`) memakai klien OpenAI; selain itu Ollama. */
export function formatOpenAi(baseUrl: string): boolean {
  return /\/v\d+\/*$/.test(baseUrl) || baseUrl.includes("compatible-mode");
}

export function buatKlienAi(opsi: string | undefined | OpsiKlienOpenAi): KlienAi {
  const openAi = buatKlienOpenAi(opsi);
  return { chat: (p) => (formatOpenAi(p.baseUrl) ? openAi : klienOllama).chat(p) };
}

export const klienAi: KlienAi = buatKlienAi({
  openRouterApiKey: config.OPENROUTER_API_KEY,
  qwenApiKey: config.QWEN_API_KEY,
  referer: config.FRONTEND_ORIGIN,
  judulAplikasi: "SPJAN",
});
