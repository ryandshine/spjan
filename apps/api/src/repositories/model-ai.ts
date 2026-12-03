import type { ModelAiPayload, PemakaianAiBaris } from "@spjan/shared";

import type { KonfigurasiAi } from "../ai/klien.js";
import { config } from "../config.js";
import type { Db } from "../db.js";

interface Row {
  llm_url: string | null;
  model_teks: string | null;
  model_gambar: string | null;
}

const map = (r: Row): ModelAiPayload => ({ llmUrl: r.llm_url, modelTeks: r.model_teks, modelGambar: r.model_gambar });

export async function getModelAi(db: Db): Promise<ModelAiPayload> {
  const { rows } = await db.query<Row>("select llm_url, model_teks, model_gambar from model_ai where id = 1");
  const row = rows[0];
  if (!row) throw new Error("Baris model_ai tidak ada (migrasi belum dijalankan?)");
  return map(row);
}

export async function saveModelAi(db: Db, p: ModelAiPayload): Promise<ModelAiPayload> {
  const { rows } = await db.query<Row>(
    `update model_ai set llm_url = $1, model_teks = $2, model_gambar = $3, updated_at = now()
      where id = 1 returning llm_url, model_teks, model_gambar`,
    [p.llmUrl, p.modelTeks, p.modelGambar],
  );
  return map(rows[0] as Row);
}

/** Konfigurasi yang benar-benar dipakai: URL dari DB, jika kosong dari env (OpenRouter bila ada OPENROUTER_API_KEY, lalu Qwen bila ada QWEN_API_KEY, selain itu OLLAMA_URL). */
export async function konfigurasiAi(db: Db): Promise<KonfigurasiAi> {
  const p = await getModelAi(db);
  return { llmUrl: p.llmUrl ?? config.LLM_URL_BAWAAN, modelTeks: p.modelTeks, modelGambar: p.modelGambar };
}

/** Pemakaian token 12 bulan terakhir, per bulan dan model; hanya pekerjaan yang benar-benar memanggil model. */
export async function pemakaianAi(db: Db): Promise<PemakaianAiBaris[]> {
  const { rows } = await db.query<PemakaianAiBaris>(
    `select to_char(date_trunc('month', created_at at time zone 'Asia/Jakarta'), 'YYYY-MM') as bulan,
            coalesce(model, '-') as model,
            count(*)::int as berkas,
            sum(jumlah_panggilan)::int as panggilan,
            sum(token_masuk)::bigint::float8 as "tokenMasuk",
            sum(token_keluar)::bigint::float8 as "tokenKeluar"
       from ekstraksi
      where jumlah_panggilan > 0
        and created_at >= date_trunc('month', now() at time zone 'Asia/Jakarta') - interval '11 months'
      group by 1, 2
      order by 1 desc, 2`,
  );
  return rows;
}
