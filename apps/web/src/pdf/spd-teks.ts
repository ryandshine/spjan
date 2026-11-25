import { daftarTujuan, proper, type EtapePayload, type PelaksanaPayload } from '@spjan/shared'

/** Teks turunan SPD yang dipakai format APBN dan FOLU. */

export function getTingkatBiaya(status: string | null | undefined): string {
  if (status === 'PEJABAT_NEGARA_WAMEN') return 'A'
  if (status === 'ESELON_I' || status === 'ESELON_II') return 'B'
  return 'C'
}

export function getPangkatGolongan(status: string | null | undefined): string {
  if (status === 'ESELON_II') return 'Pembina Utama Muda - IV/c'
  if (status === 'ESELON_III_GOL_IV') return 'Pembina - (IV/a)'
  return '-'
}

export function getAlatAngkutan(payload?: PelaksanaPayload): string {
  const biaya = payload?.biaya ?? []
  const adaPesawat = biaya.some(
    (b) =>
      b.jenis === 'TIKET_PERGI' ||
      b.jenis === 'TIKET_KEMBALI' ||
      b.jenis === 'TAKSI_TERMINAL' ||
      /pesawat|udara/i.test(b.uraian || ''),
  )
  const adaKapal = biaya.some((b) => b.jenis === 'TIKET_KAPAL')
  if (adaPesawat && adaKapal) return 'Transportasi Udara, Laut, dan Darat'
  if (adaPesawat) return 'Transportasi Udara dan Darat'
  if (adaKapal) return 'Transportasi Laut dan Darat'
  return 'Transportasi Darat'
}

export function getTempatTujuan(etape: EtapePayload[] = [], kedudukan?: string | null): string {
  const adaKabupaten = etape.some((e) => (e.kabupaten?.length ?? 0) > 0)
  const tujuan = adaKabupaten
    ? daftarTujuan(etape, kedudukan)
    : etape.map((e) => e.kota?.trim() || proper(e.provinsi?.trim() || '')).filter(Boolean)
  const unik = [...new Set(tujuan)]
  if (unik.length === 0) return '-'
  if (unik.length === 1) return unik[0]!
  if (unik.length === 2) return `${unik[0]} dan ${unik[1]}`
  return `${unik.slice(0, -1).join(', ')} dan ${unik[unik.length - 1]}`
}
