import type { ArahTaksi, HotelTambahan } from "@spjan/shared";
import type { PoolClient } from "pg";
import { INSTANSI_BAWAAN, formatSpj, normalkanUraianTiket, type FormatSpj, type StatusKode, type StatusSt, type SuratTugasDto, type SuratTugasPayload, type SuratTugasRingkasDto } from "@spjan/shared";

import type { Db } from "../db.js";
import { withTransaction } from "../db.js";
import { HttpError } from "../errors.js";
import { kondisiTerlihat } from "../izin.js";

/** Admin melihat semua; operator hanya surat tugas yang dibuatnya atau yang memuat namanya sebagai pelaksana. */
export async function listSuratTugas(db: Db, pengguna: { id: number; peran: string }): Promise<Omit<SuratTugasRingkasDto, "total" | "jumlahPeringatan" | "komponen" | "tujuan" | "kataKunci" | "pelaksana">[]> {
  const { rows } = await db.query<{
    id: number;
    nomor: string;
    tanggal: string;
    status: StatusSt;
    format: FormatSpj;
    dibuat_oleh: number | null;
    dibuat_oleh_nama: string | null;
    n: number;
    updated_at: Date;
  }>(
    `select st.id, st.nomor, st.tanggal, st.status, st.format, st.updated_at, st.dibuat_oleh, u.nama as dibuat_oleh_nama,
            (select count(*)::int from pelaksana p where p.st_id = st.id) as n
       from surat_tugas st left join users u on u.id = st.dibuat_oleh
      where st.dihapus_pada is null ${pengguna.peran === "admin" ? "" : `and ${kondisiTerlihat("st", "$1")}`}
      order by st.tanggal desc, st.id desc`,
    pengguna.peran === "admin" ? [] : [pengguna.id],
  );
  return rows.map((r) => ({ id: r.id, nomor: r.nomor, format: r.format, tanggal: r.tanggal, status: r.status, dibuatOleh: r.dibuat_oleh, dibuatOlehNama: r.dibuat_oleh_nama, jumlahPelaksana: r.n, updatedAt: r.updated_at.toISOString() }));
}

interface StRow {
  id: number;
  nomor: string;
  tanggal: string;
  tanggal_spj: string | null;
  kode_akun: string;
  versi_sbm_id: number;
  status: StatusSt;
  dikunci_pada: Date | null;
  dibuka_pada: Date | null;
  jumlah_dibuka: number;
  dibuat_oleh: number | null;
  catatan: string;
  tahun_anggaran: number | null;
  sumber_dana: "RM" | "PNBP" | null;
  pj_nama: string | null;
  pj_nip: string | null;
  pj_jabatan: string | null;
  format: FormatSpj;
  nama_akun: string | null;
  created_at: Date;
  updated_at: Date;
}
interface PelRow {
  id: number;
  pegawai_id: number | null;
  no_spd: string | null;
  tanggal_spd: string | null;
  kota_kedudukan: string | null;
  provinsi_kedudukan: string | null;
  nama: string;
  nip: string;
  jabatan: string;
  instansi: string;
  pangkat_golongan: string;
  status_kode: StatusKode | null;
  nomor_bukti: string | null;
  nama_bank: string | null;
  no_rekening: string | null;
}
interface EtapeRow {
  pelaksana_id: number;
  provinsi: string;
  kota: string;
  kabupaten: string[] | null;
  kegiatan: string;
  berangkat: string | null;
  pulang: string | null;
  malam_override: number | null;
  hotel_nama: string | null;
  hotel_tarif: number | null;
  dinas_jabatan: boolean;
  fullboard_dates: string[] | null;
  hotel_30_persen: boolean;
  hotel_30_dates: string[] | null;
  hotel_pihak_lain_dates: string[] | null;
  hotel_tambahan: HotelTambahan[] | null;
  hotel_per_kartu: boolean | null;
  dalam_kota_8_jam: boolean;
  tanpa_uang_harian_dates: string[] | null;
  uang_harian_60_dates: string[] | null;
  uang_harian_tarif: number | null;
  uang_harian_tarif_lain: { tarif: number; tanggal: string[] }[] | null;
}
interface BiayaRow {
  pelaksana_id: number;
  jenis: SuratTugasPayload["pelaksana"][number]["biaya"][number]["jenis"];
  provinsi: string | null;
  uraian: string | null;
  qty: number | null;
  satuan: string | null;
  tarif: number;
  keterangan: string | null;
  etape_urutan: number | null;
  pengeluaran_riil: boolean | null;
  arah: ArahTaksi | null;
}

/** Kelompokkan baris menurut kunci, urutan baris tetap. */
function kelompokkan<T>(baris: T[], kunci: (r: T) => number): Map<number, T[]> {
  const peta = new Map<number, T[]>();
  for (const r of baris) {
    const k = kunci(r);
    const isi = peta.get(k);
    if (isi) isi.push(r);
    else peta.set(k, [r]);
  }
  return peta;
}

/**
 * Muat beberapa surat tugas (belum terhapus) beserta pelaksana, etape, dan biaya dengan 4 query,
 * berapa pun jumlahnya. Urutan hasil mengikuti `ids`; id yang tidak ada dilewati.
 */
export async function muatSuratTugas(db: Db, ids: number[]): Promise<SuratTugasDto[]> {
  if (ids.length === 0) return [];
  const [stRows, pelRows, etapeRows, biayaRows] = await Promise.all([
    db.query<StRow & { pembuat_nama: string | null }>(
      `select st.*, u.nama as pembuat_nama from surat_tugas st left join users u on u.id = st.dibuat_oleh
        where st.id = any($1::bigint[]) and st.dihapus_pada is null`,
      [ids],
    ),
    db.query<PelRow & { st_id: number }>("select * from pelaksana where st_id = any($1::bigint[]) order by st_id, urutan", [ids]),
    db.query<EtapeRow>(
      `select e.* from etape e join pelaksana p on p.id = e.pelaksana_id where p.st_id = any($1::bigint[]) order by e.pelaksana_id, e.urutan`,
      [ids],
    ),
    db.query<BiayaRow>(
      `select b.* from biaya b join pelaksana p on p.id = b.pelaksana_id where p.st_id = any($1::bigint[]) order by b.pelaksana_id, b.urutan`,
      [ids],
    ),
  ]);
  const stPerId = new Map(stRows.rows.map((r) => [r.id, r]));
  const pelPerSt = kelompokkan(pelRows.rows, (r) => r.st_id);
  const etapePerPel = kelompokkan(etapeRows.rows, (r) => r.pelaksana_id);
  const biayaPerPel = kelompokkan(biayaRows.rows, (r) => r.pelaksana_id);
  const hasil: SuratTugasDto[] = [];
  for (const id of ids) {
    const st = stPerId.get(id);
    if (!st) continue;
    const pembuat = st.pembuat_nama ?? null;
    const pel = pelPerSt.get(id) ?? [];
    hasil.push({
      id: st.id,
      versiSbmId: st.versi_sbm_id,
      status: st.status,
      dikunciPada: st.dikunci_pada?.toISOString() ?? null,
      dibukaPada: st.dibuka_pada?.toISOString() ?? null,
      jumlahDibuka: st.jumlah_dibuka,
      dibuatOleh: st.dibuat_oleh,
      dibuatOlehNama: pembuat,
      createdAt: st.created_at.toISOString(),
      updatedAt: st.updated_at.toISOString(),
      nomor: st.nomor,
      tanggal: st.tanggal,
      tanggalSpj: st.tanggal_spj,
      kodeAkun: st.kode_akun,
      catatan: st.catatan,
      tahunAnggaran: st.tahun_anggaran ?? null,
      sumberDana: (st.sumber_dana as "RM" | "PNBP") ?? "RM",
      pjNama: st.pj_nama ?? null,
      pjNip: st.pj_nip ?? null,
      pjJabatan: st.pj_jabatan ?? null,
      format: st.format,
      namaAkun: st.nama_akun ?? null,
      pelaksana: pel.map((p) => ({
        pegawaiId: p.pegawai_id,
        nama: p.nama,
        nip: p.nip,
        jabatan: p.jabatan,
        instansi: p.instansi,
        pangkatGolongan: p.pangkat_golongan,
        status: p.status_kode,
        noSpd: p.no_spd,
        tanggalSpd: p.tanggal_spd ? String(p.tanggal_spd).slice(0, 10) : null,
        nomorBukti: p.nomor_bukti,
        namaBank: p.nama_bank,
        noRekening: p.no_rekening,
        kotaKedudukan: p.kota_kedudukan ?? undefined,
        provinsiKedudukan: p.provinsi_kedudukan ?? undefined,
        etape: (etapePerPel.get(p.id) ?? [])
          .map((e) => ({
            provinsi: e.provinsi,
            kota: e.kota,
            kabupaten: e.kabupaten ?? [],
            kegiatan: e.kegiatan,
            berangkat: e.berangkat ?? "",
            pulang: e.pulang ?? "",
            malamOverride: e.malam_override,
            hotelNama: e.hotel_nama,
            hotelTarif: e.hotel_tarif,
            dinasJabatan: e.dinas_jabatan,
            fullboardDates: e.fullboard_dates ?? [],
            hotel30Persen: e.hotel_30_persen ?? false,
            hotel30Dates: e.hotel_30_dates ?? [],
            hotelPihakLainDates: e.hotel_pihak_lain_dates ?? [],
            hotelTambahan: e.hotel_tambahan ?? [],
            hotelPerKartu: e.hotel_per_kartu ?? false,
            dalamKota8Jam: e.dalam_kota_8_jam ?? false,
            tanpaUangHarianDates: e.tanpa_uang_harian_dates ?? [],
            uangHarian60Dates: e.uang_harian_60_dates ?? [],
            uangHarianTarif: e.uang_harian_tarif ?? null,
            uangHarianTarifLain: e.uang_harian_tarif_lain ?? [],
          })),
        biaya: (biayaPerPel.get(p.id) ?? [])
          .map((b) => ({
            jenis: b.jenis,
            provinsi: b.provinsi,
            uraian: b.uraian && (b.jenis === "TIKET_PERGI" || b.jenis === "TIKET_KEMBALI") ? normalkanUraianTiket(b.uraian) : b.uraian,
            qty: b.qty,
            satuan: b.satuan,
            tarif: b.tarif,
            keterangan: b.keterangan,
            etapeIndex: b.etape_urutan,
            pengeluaranRiil: b.pengeluaran_riil ?? false,
            ...(b.arah ? { arah: b.arah } : {}),
          })),
      })),
    });
  }
  return hasil;
}

export async function getSuratTugas(db: Db, id: number): Promise<SuratTugasDto | null> {
  return (await muatSuratTugas(db, [id]))[0] ?? null;
}

async function sisipkanPelaksana(client: PoolClient, stId: number, pelaksana: SuratTugasPayload["pelaksana"]): Promise<void> {
  for (const [i, p] of pelaksana.entries()) {
    const { rows } = await client.query<{ id: number }>(
      `insert into pelaksana (st_id, urutan, pegawai_id, no_spd, tanggal_spd, nama, nip, jabatan, instansi, pangkat_golongan, status_kode, kota_kedudukan, provinsi_kedudukan, nomor_bukti, nama_bank, no_rekening)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16) returning id`,
      [stId, i, p.pegawaiId ?? null, p.noSpd ?? null, p.tanggalSpd ?? null, p.nama, p.nip, p.jabatan, p.instansi?.trim() || INSTANSI_BAWAAN, p.pangkatGolongan?.trim() ?? "", p.status, p.kotaKedudukan?.trim() || null, p.provinsiKedudukan?.trim() || null, p.nomorBukti?.trim() || null, p.namaBank?.trim() || null, p.noRekening?.trim() || null],
    );
    const pelId = (rows[0] as { id: number }).id;
    for (const [j, e] of p.etape.entries()) {
      await client.query(
        `insert into etape (pelaksana_id, urutan, provinsi, kota, kegiatan, berangkat, pulang, malam_override, hotel_nama, hotel_tarif, dinas_jabatan, fullboard_dates, hotel_30_persen, hotel_30_dates, dalam_kota_8_jam, tanpa_uang_harian_dates, uang_harian_60_dates, kabupaten, hotel_pihak_lain_dates, hotel_tambahan, hotel_per_kartu, uang_harian_tarif, uang_harian_tarif_lain)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20::jsonb, $21, $22, $23::jsonb)`,
        [
          pelId, j, e.provinsi, e.kota, e.kegiatan, e.berangkat || null, e.pulang || null,
          e.malamOverride ?? null, e.hotelNama ?? null, e.hotelTarif ?? null, e.dinasJabatan ?? false,
          e.fullboardDates ?? [], e.hotel30Persen ?? false, e.hotel30Dates ?? [], e.dalamKota8Jam ?? false,
          e.tanpaUangHarianDates ?? [], e.uangHarian60Dates ?? [], e.kabupaten ?? [], e.hotelPihakLainDates ?? [], JSON.stringify(e.hotelTambahan ?? []), e.hotelPerKartu ?? false,
          e.uangHarianTarif ?? null, JSON.stringify(e.uangHarianTarifLain ?? []),
        ],
      );
    }
    for (const [j, b] of p.biaya.entries()) {
      const uraianBersih = b.uraian && (b.jenis === "TIKET_PERGI" || b.jenis === "TIKET_KEMBALI")
        ? normalkanUraianTiket(b.uraian)
        : b.uraian;
      await client.query(
        `insert into biaya (pelaksana_id, urutan, jenis, provinsi, uraian, qty, satuan, tarif, keterangan, etape_urutan, pengeluaran_riil, arah)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
        [
          pelId,
          j,
          b.jenis,
          b.provinsi ?? null,
          uraianBersih ?? null,
          b.qty ?? null,
          b.satuan ?? null,
          b.tarif,
          b.keterangan ?? null,
          b.etapeIndex ?? null,
          b.pengeluaranRiil ?? false,
          b.arah ?? null,
        ],
      );
    }
  }
}

export async function createSuratTugas(payload: SuratTugasPayload, versiSbmId: number, dibuatOleh: number | null): Promise<number> {
  return withTransaction(async (client) => {
    const { rows } = await client.query<{ id: number }>(
      `insert into surat_tugas (nomor, tanggal, tanggal_spj, kode_akun, versi_sbm_id, catatan, tahun_anggaran, sumber_dana, pj_nama, pj_nip, pj_jabatan, dibuat_oleh, format, nama_akun)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14) returning id`,
      [
        payload.nomor,
        payload.tanggal,
        payload.tanggalSpj ?? null,
        payload.kodeAkun,
        versiSbmId,
        payload.catatan,
        payload.tahunAnggaran ?? null,
        payload.sumberDana ?? "RM",
        payload.pjNama ?? null,
        payload.pjNip ?? null,
        payload.pjJabatan ?? null,
        dibuatOleh,
        formatSpj(payload),
        payload.namaAkun?.trim() || null,
      ],
    );
    const id = (rows[0] as { id: number }).id;
    await sisipkanPelaksana(client, id, payload.pelaksana);
    return id;
  });
}

/** Ganti seluruh pohon pelaksana/etape/biaya dalam satu transaksi. false bila ST tidak ada. */
export async function replaceSuratTugas(id: number, payload: SuratTugasPayload): Promise<boolean> {
  return withTransaction(async (client) => {
    const { rowCount } = await client.query(
      `update surat_tugas set nomor = $2, tanggal = $3, tanggal_spj = $4, kode_akun = $5, catatan = $6,
         tahun_anggaran = $7, sumber_dana = $8, pj_nama = $9, pj_nip = $10, pj_jabatan = $11,
         format = $12, nama_akun = $13, updated_at = now()
        where id = $1 and status = 'draft' and dihapus_pada is null`,
      [
        id,
        payload.nomor,
        payload.tanggal,
        payload.tanggalSpj ?? null,
        payload.kodeAkun,
        payload.catatan,
        payload.tahunAnggaran ?? null,
        payload.sumberDana ?? "RM",
        payload.pjNama ?? null,
        payload.pjNip ?? null,
        payload.pjJabatan ?? null,
        formatSpj(payload),
        payload.namaAkun?.trim() || null,
      ],
    );
    if (!rowCount) {
      await tolakBilaTerkunci(client, id);
      return false;
    }
    // Baris pelaksana dibuat ulang dengan id baru; ikatan berkas dicatat lalu dipulihkan menurut orangnya.
    const { rows: terikat } = await client.query<{ berkas_id: number; pegawai_id: number | null; nip: string; nama: string }>(
      `select b.id as berkas_id, p.pegawai_id, p.nip, p.nama from berkas b join pelaksana p on p.id = b.pelaksana_id where b.st_id = $1`,
      [id],
    );
    await client.query("delete from pelaksana where st_id = $1", [id]);
    await sisipkanPelaksana(client, id, payload.pelaksana);
    if (terikat.length > 0) {
      const { rows: baru } = await client.query<{ id: number; pegawai_id: number | null; nip: string; nama: string }>(
        "select id, pegawai_id, nip, nama from pelaksana where st_id = $1 order by urutan",
        [id],
      );
      const namaBersih = (n: string) => n.trim().replace(/\s+/g, " ").toLowerCase();
      for (const t of terikat) {
        // Orang yang dihapus tidak punya padanan, sehingga berkasnya lepas.
        const cocok =
          (t.pegawai_id != null ? baru.find((b) => b.pegawai_id === t.pegawai_id) : undefined) ??
          (t.nip.trim() ? baru.find((b) => b.nip.trim() === t.nip.trim()) : undefined) ??
          baru.find((b) => namaBersih(b.nama) === namaBersih(t.nama));
        if (cocok) await client.query("update berkas set pelaksana_id = $1 where id = $2", [cocok.id, t.berkas_id]);
      }
    }
    return true;
  });
}

/** Hapus lunak (ke tempat sampah). Hanya ST draf; true bila berhasil, false bila ST tidak ada. */
export async function hapusLunakSt(db: Db, id: number, userId: number): Promise<boolean> {
  const { rowCount } = await db.query(
    "update surat_tugas set dihapus_pada = now(), dihapus_oleh = $2 where id = $1 and status = 'draft' and dihapus_pada is null",
    [id, userId],
  );
  if (rowCount) return true;
  await tolakBilaTerkunci(db, id);
  return false;
}

export async function pulihkanSt(db: Db, id: number): Promise<boolean> {
  const { rowCount } = await db.query("update surat_tugas set dihapus_pada = null, dihapus_oleh = null where id = $1 and dihapus_pada is not null", [id]);
  return (rowCount ?? 0) > 0;
}

/** Hapus permanen ST yang sudah ada di tempat sampah (cascade ke pelaksana, berkas, dan laporan). */
export async function hapusPermanenSt(db: Db, id: number): Promise<boolean> {
  const { rowCount } = await db.query("delete from surat_tugas where id = $1 and dihapus_pada is not null", [id]);
  return (rowCount ?? 0) > 0;
}

export const galatTerkunci = () =>
  new HttpError(409, "ST_TERKUNCI", "Surat tugas sudah ditandai selesai dan terkunci. Buka kunci dulu untuk mengubahnya.");

/** Lempar ST_TERKUNCI bila surat tugas ada dan berstatus final. */
export async function tolakBilaTerkunci(db: Pick<Db, "query"> | PoolClient, id: number): Promise<void> {
  const { rows } = await db.query<{ status: StatusSt }>("select status from surat_tugas where id = $1", [id]);
  if (rows[0]?.status === "final") throw galatTerkunci();
}

/** Tolak perubahan atas berkas yang melekat pada surat tugas terkunci (berkas tanpa ST tidak dikunci). */
export async function tolakBilaBerkasTerkunci(db: Db, berkasId: number): Promise<void> {
  const { rows } = await db.query<{ status: StatusSt }>(
    "select s.status from berkas b join surat_tugas s on s.id = b.st_id where b.id = $1",
    [berkasId],
  );
  if (rows[0]?.status === "final") throw galatTerkunci();
}

/** Ubah status kunci. null bila ST tidak ada; "tetap" bila sudah berstatus yang diminta (idempoten). */
export async function aturKunciSt(db: Db, id: number, kunci: boolean): Promise<"berubah" | "tetap" | null> {
  const sql = kunci
    ? `update surat_tugas set status = 'final', dikunci_pada = now() where id = $1 and status = 'draft' and dihapus_pada is null`
    : `update surat_tugas set status = 'draft', dibuka_pada = now(), jumlah_dibuka = jumlah_dibuka + 1 where id = $1 and status = 'final' and dihapus_pada is null`;
  const { rowCount } = await db.query(sql, [id]);
  if (rowCount) return "berubah";
  const { rows } = await db.query("select 1 from surat_tugas where id = $1 and dihapus_pada is null", [id]);
  return rows.length > 0 ? "tetap" : null;
}
