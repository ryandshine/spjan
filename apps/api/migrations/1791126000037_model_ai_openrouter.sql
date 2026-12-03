-- Up Migration
-- Ganti model bawaan Qwen DashScope ke ID OpenRouter, hanya bila admin belum mengubahnya.
update model_ai
   set model_teks = 'qwen/qwen-plus',
       updated_at = now()
 where id = 1 and model_teks = 'qwen-plus';

update model_ai
   set model_gambar = 'qwen/qwen3-vl-235b-a22b-instruct',
       updated_at = now()
 where id = 1 and model_gambar = 'qwen3-vl-plus';

-- Down Migration
update model_ai
   set model_teks = 'qwen-plus',
       updated_at = now()
 where id = 1 and model_teks = 'qwen/qwen-plus';

update model_ai
   set model_gambar = 'qwen3-vl-plus',
       updated_at = now()
 where id = 1 and model_gambar = 'qwen/qwen3-vl-235b-a22b-instruct';
