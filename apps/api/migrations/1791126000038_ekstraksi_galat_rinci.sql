-- Up Migration
-- Rincian teknis penyebab kegagalan ekstraksi (hanya di database, tidak ditampilkan ke pengguna).
alter table ekstraksi
  add column if not exists galat_rinci text;

-- Down Migration
alter table ekstraksi drop column if exists galat_rinci;
