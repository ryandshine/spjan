import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const kosongJadiUndefined = (v: unknown) => (v === "" ? undefined : v);

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  HOST: z.string().default("0.0.0.0"),
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  DATABASE_URL: z.string().min(1, "DATABASE_URL wajib diisi"),
  FRONTEND_ORIGIN: z.string().default("http://localhost:5173"),
  // compose menyetel variabel kosong ("") bila tidak diisi di Dokploy; perlakukan sebagai tidak ada.
  ADMIN_USERNAME: z.preprocess(kosongJadiUndefined, z.string().trim().min(1).optional()),
  ADMIN_PASSWORD: z.preprocess(kosongJadiUndefined, z.string().min(1).optional()),
  SESSION_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(7),
  STARTUP_DB_MAX_RETRIES: z.coerce.number().int().min(0).default(10),
  STARTUP_DB_RETRY_DELAY_MS: z.coerce.number().int().min(100).default(3000),
  BERKAS_DIR: z.string().min(1).default("./data/berkas"),
  OLLAMA_URL: z.string().min(1).default("http://172.17.0.1:11434"),
  // Portal OpenRouter (bawaan utama bila OPENROUTER_API_KEY diisi), format OpenAI-compatible.
  OPENROUTER_URL: z.string().min(1).default("https://openrouter.ai/api/v1"),
  OPENROUTER_API_KEY: z.preprocess(kosongJadiUndefined, z.string().trim().min(1).optional()),
  // Qwen lewat Alibaba Model Studio (DashScope) region Singapura, format OpenAI-compatible (kompatibilitas lama).
  QWEN_URL: z.string().min(1).default("https://dashscope-intl.aliyuncs.com/compatible-mode/v1"),
  QWEN_API_KEY: z.preprocess(kosongJadiUndefined, z.string().trim().min(1).optional()),
  DASHSCOPE_API_KEY: z.preprocess(kosongJadiUndefined, z.string().trim().min(1).optional()),
});

export function pilihLlmUrlBawaan(e: {
  OPENROUTER_API_KEY?: string;
  OPENROUTER_URL: string;
  QWEN_API_KEY?: string;
  QWEN_URL: string;
  OLLAMA_URL: string;
}): string {
  if (e.OPENROUTER_API_KEY) return e.OPENROUTER_URL;
  if (e.QWEN_API_KEY) return e.QWEN_URL;
  return e.OLLAMA_URL;
}

const env = envSchema.parse(process.env);
export const config = {
  ...env,
  QWEN_API_KEY: env.QWEN_API_KEY ?? env.DASHSCOPE_API_KEY,
  /** Alamat model bila Pengaturan tidak mengisinya: OpenRouter bila ada OPENROUTER_API_KEY, lalu Qwen bila ada QWEN_API_KEY, selain itu Ollama. */
  get LLM_URL_BAWAAN(): string {
    return pilihLlmUrlBawaan(this);
  },
};
export type Config = typeof config;
