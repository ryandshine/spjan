alter table pegawai
  add column if not exists nama_bank text,
  add column if not exists no_rekening text;

alter table pelaksana
  add column if not exists nama_bank text,
  add column if not exists no_rekening text;
