import type { PelaksanaHasil, PelaksanaPayload } from '@spjan/shared'

import type { DataDokumen } from '../data'
import { getTempatTujuan } from '../spd-teks'

/** Garis tabel dokumen FOLU. */
export const GARIS = '0.75pt solid #000'

/** Tempat dan tanggal tanda tangan Rincian/Kuitansi FOLU: kota kedudukan pelaksana (mis. Balai di Pekanbaru), bukan kota satker. */
export const tempatTanggalFolu = (d: DataDokumen, p: PelaksanaHasil): string =>
  `${p.kotaKedudukan || d.pengaturan.kotaKedudukan}, ${d.teksTanggalDokumen}`

/** "Untuk Pembayaran" pada Kuitansi FOLU: asal, tujuan, kegiatan, nama pelaksana, lalu dasar surat tugas. */
export function uraianPembayaranFolu(d: DataDokumen, p: PelaksanaHasil, payload?: PelaksanaPayload): string {
  const asal = p.kotaKedudukan || d.pengaturan.kotaKedudukan
  const tujuan = getTempatTujuan(payload?.etape ?? [], asal)
  const rute = tujuan && tujuan !== '-' ? ` dari ${asal} ke ${tujuan}` : ''
  if (!p.uraianKegiatan) return p.uraianSptb
  return `Biaya Perjalanan dinas${rute} dalam rangka ${p.uraianKegiatan} atas nama ${p.nama} sesuai Surat Tugas Nomor: ${d.st.nomor} tanggal ${d.teksTanggalSt}.`
}
