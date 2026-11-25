-- Up Migration
-- Format dokumen SPJ: APBN (format lama) atau FOLU. Data lama otomatis APBN.
alter table surat_tugas add column if not exists format text not null default 'APBN';
alter table surat_tugas drop constraint if exists surat_tugas_format_check;
alter table surat_tugas add constraint surat_tugas_format_check check (format in ('APBN', 'FOLU'));
alter table surat_tugas add column if not exists nama_akun text;

-- Bawaan format FOLU di Pengaturan; kosong = tidak ada bawaan / ikut PPK.
alter table pengaturan add column if not exists folu_kode_akun_default text;
alter table pengaturan add column if not exists folu_nama_akun_default text;
alter table pengaturan add column if not exists folu_ppk_nama text;
alter table pengaturan add column if not exists folu_ppk_nip text;
alter table pengaturan add column if not exists folu_pemegang_dana_nama text;
alter table pengaturan add column if not exists folu_pemegang_dana_nip text;
alter table pengaturan add column if not exists folu_koordinator_nama text;
alter table pengaturan add column if not exists folu_koordinator_nip text;

-- Down Migration
alter table pengaturan drop column if exists folu_koordinator_nip;
alter table pengaturan drop column if exists folu_koordinator_nama;
alter table pengaturan drop column if exists folu_pemegang_dana_nip;
alter table pengaturan drop column if exists folu_pemegang_dana_nama;
alter table pengaturan drop column if exists folu_ppk_nip;
alter table pengaturan drop column if exists folu_ppk_nama;
alter table pengaturan drop column if exists folu_nama_akun_default;
alter table pengaturan drop column if exists folu_kode_akun_default;
alter table surat_tugas drop column if exists nama_akun;
alter table surat_tugas drop constraint if exists surat_tugas_format_check;
alter table surat_tugas drop column if exists format;
