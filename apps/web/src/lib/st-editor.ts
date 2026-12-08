import {
  daftarHariIso,
  etapeKosong,
  keBentukKartu,
  norm,
  parseTanggal,
  selisihHari,
  formatSpj,
  type EtapePayload,
  type FormatSpj,
  type PengaturanPayload,
  type BiayaPayload,
  type PegawaiDto,
  type SumberDana,
  type SuratTugasPayload,
  type UsulanHotelItem,
  type UsulanTransportItem,
} from '@spjan/shared'

import type { PetaGalat } from '@/lib/validasi'

/** Logic murni editor surat tugas: dipisahkan dari komponen agar bisa diuji tanpa DOM. */

const POLA_SUMBER_DANA_DALAM_KURUNG = /\((RM|PNBP)\)/i
const POLA_SUMBER_DANA = /\b(RM|PNBP)\b/i

/** Menyesuaikan penanda RM/PNBP pada kode akun dengan sumber dana yang dipilih; menambahkannya bila belum ada. */
export function sesuaikanKodeAkun(kodeAkun: string, sumberDana: SumberDana): string {
  if (POLA_SUMBER_DANA_DALAM_KURUNG.test(kodeAkun)) return kodeAkun.replace(POLA_SUMBER_DANA_DALAM_KURUNG, `(${sumberDana})`)
  if (POLA_SUMBER_DANA.test(kodeAkun)) return kodeAkun.replace(POLA_SUMBER_DANA, sumberDana)
  const bersih = kodeAkun.trim()
  return bersih ? `${bersih} (${sumberDana})` : kodeAkun
}

/**
 * Mengganti format SPJ. Kode akun yang masih bawaan format lama (atau kosong) diganti bawaan format baru; kode yang
 * diketik sendiri dibiarkan. Nama akun hanya dipakai FOLU: diisi bawaan saat pindah ke FOLU bila kosong, dikosongkan saat ke APBN.
 */
export function gantiFormatSt(
  st: SuratTugasPayload,
  format: FormatSpj,
  pengaturan: Pick<PengaturanPayload, 'kodeAkunDefault' | 'foluKodeAkunDefault' | 'foluNamaAkunDefault'>,
): Partial<SuratTugasPayload> {
  if (formatSpj(st) === format) return {}
  const sumberDana = st.sumberDana ?? 'RM'
  const bawaanApbn = pengaturan.kodeAkunDefault.trim()
  const bawaanFolu = pengaturan.foluKodeAkunDefault?.trim() ?? ''
  const kode = st.kodeAkun.trim()
  const masihBawaan =
    format === 'FOLU'
      ? kode === '' || kode === bawaanApbn || kode === sesuaikanKodeAkun(bawaanApbn, sumberDana)
      : kode === '' || kode === bawaanFolu
  const kodeAkun = masihBawaan ? (format === 'FOLU' ? bawaanFolu : sesuaikanKodeAkun(bawaanApbn, sumberDana)) : st.kodeAkun
  const namaAkun = format === 'FOLU' ? st.namaAkun?.trim() || pengaturan.foluNamaAkunDefault?.trim() || null : null
  return { format, kodeAkun, namaAkun }
}

/**
 * Bukti hotel yang sama sering diunggah sebagai beberapa berkas (invoice, bukti bayar, folio, foto). Kuitansi dianggap
 * salinan bila sudah ada kartu kuitansi dengan nama hotel dan tarif sama yang mencakup semua malamnya; bila tanggalnya
 * di luar perjalanan, jumlah malamnya harus sama.
 */
function salinanKuitansi(kartu: NonNullable<EtapePayload['hotelTambahan']>, usulan: UsulanHotelItem, dalamPerjalanan: string[]): boolean {
  const nama = norm(usulan.ekstraksi.namaHotel)
  return kartu.some(
    (r) =>
      r.sumber === 'kuitansi' &&
      norm(r.nama) === nama &&
      r.tarif === usulan.tarifRiilPerMalam &&
      (dalamPerjalanan.length > 0 ? dalamPerjalanan.every((t) => r.tanggal.includes(t)) : r.malamKuitansi === usulan.malam),
  )
}

/**
 * Satu kuitansi menjadi satu kartu penginapan, malamnya dari check-in s.d. sehari sebelum check-out.
 * Malam yang sudah terisi kartu lain tidak diambil; selisihnya tampil sebagai "periksa" di kartu.
 */
function tambahKartuKuitansi(etape: EtapePayload, usulan: UsulanHotelItem): EtapePayload {
  const e = keBentukKartu(etape)
  const kartu = e.hotelTambahan ?? []
  if (kartu.some((r) => r.berkasId === usulan.berkasId)) return etape
  const a = parseTanggal(e.berangkat)
  const b = parseTanggal(e.pulang)
  const malamPerjalanan = a && b && selisihHari(a, b) >= 0 ? daftarHariIso(a, b).slice(0, Math.max(0, e.malamOverride ?? selisihHari(a, b))) : []
  const terpakai = new Set([...(e.hotelPihakLainDates ?? []), ...(e.hotel30Dates ?? []), ...kartu.flatMap((r) => r.tanggal)])
  const masuk = parseTanggal(usulan.ekstraksi.checkIn)
  const keluar = parseTanggal(usulan.ekstraksi.checkOut)
  const malamKuitansi = masuk && keluar && selisihHari(masuk, keluar) > 0 ? daftarHariIso(masuk, keluar).slice(0, -1) : []
  const dalamPerjalanan = malamKuitansi.filter((t) => malamPerjalanan.includes(t))
  if (salinanKuitansi(kartu, usulan, dalamPerjalanan)) return etape
  const kosong = malamPerjalanan.filter((t) => !terpakai.has(t))
  // Tanggal kuitansi di luar perjalanan: pakai malam kosong sejumlah malam kuitansi, pengguna diminta memeriksa.
  const tanggal = dalamPerjalanan.length > 0 ? dalamPerjalanan.filter((t) => !terpakai.has(t)) : kosong.slice(0, usulan.malam)
  return {
    ...e,
    hotelTambahan: [
      ...kartu,
      {
        nama: usulan.ekstraksi.namaHotel,
        tarif: usulan.tarifRiilPerMalam,
        tanggal,
        sumber: 'kuitansi',
        berkasId: usulan.berkasId,
        malamKuitansi: usulan.malam,
      },
    ],
  }
}

/** Menerapkan usulan hotel ke satu tujuan (etape) milik satu pelaksana. */
export function terapkanHotelKeEtape(
  st: SuratTugasPayload,
  pelaksanaIdx: number,
  etapeIdx: number,
  usulan: UsulanHotelItem,
): SuratTugasPayload {
  return {
    ...st,
    pelaksana: st.pelaksana.map((p, i) => {
      if (i !== pelaksanaIdx) return p
      if (p.etape.length === 0) {
        const base = etapeKosong()
        return {
          ...p,
          etape: [
            {
              ...base,
              kota: usulan.kota || '',
              provinsi: usulan.provinsi || '',
              hotelNama: usulan.ekstraksi.namaHotel,
              hotelTarif: usulan.tarifRiilPerMalam,
              malamOverride: usulan.malam,
            },
          ],
        }
      }
      return { ...p, etape: p.etape.map((e, j) => (j === etapeIdx ? tambahKartuKuitansi(e, usulan) : e)) }
    }),
  }
}

export function tambahBiayaKePelaksana(st: SuratTugasPayload, pelaksanaIdx: number, biaya: BiayaPayload): SuratTugasPayload {
  return {
    ...st,
    pelaksana: st.pelaksana.map((p, i) => (i === pelaksanaIdx ? { ...p, biaya: [...p.biaya, biaya] } : p)),
  }
}

/** Memeriksa apakah biaya tiket sudah ada di daftar biaya pelaksana (mencegah duplikasi). */
export function sudahAdaBiayaTiket(biayaList: BiayaPayload[], u: UsulanTransportItem): boolean {
  return biayaList.some((b) => {
    // Satu nomor tiket/berkas bisa memuat pergi dan pulang: duplikat hanya bila arah dan tanggalnya juga sama.
    if (b.jenis === u.jenisBiaya && b.keterangan?.includes(u.ekstraksi.tanggal)) {
      if (u.namaBerkas && b.keterangan.includes(u.namaBerkas)) return true
      if ('nomorTiket' in u.ekstraksi && u.ekstraksi.nomorTiket && b.keterangan.includes(u.ekstraksi.nomorTiket)) return true
    }
    if (b.uraian === u.uraianBiaya && b.tarif === u.tarifRiil) return true
    return false
  })
}

/**
 * Sinkronisasi otomatis dari usulan hasil OCR berkas (tiket & hotel) langsung ke Surat Tugas.
 * Mengisi biaya tiket dan hotel pada pelaksana yang namanya cocok, tanpa menduplikasi data yang sudah ada.
 */
export function sinkronkanSemuaUsulanOtomatis(
  st: SuratTugasPayload,
  usulanHotel: UsulanHotelItem[],
  usulanTransport: UsulanTransportItem[],
): {
  stBaru: SuratTugasPayload
  hotelBerkasIds: number[]
  transportBerkasIds: number[]
} {
  let pelaksanaBaru = [...st.pelaksana]
  const hotelBerkasIds: number[] = []
  const transportBerkasIds: number[] = []

  // 1. Terapkan usulan transport/tiket
  for (const t of usulanTransport) {
    // Hasil baca ulang ditinjau manual: biaya lama bisa masih ada dan menjadi dobel bila diterapkan otomatis.
    if (t.usulanStatus !== 'menunggu' || t.bacaUlang) continue
    if (t.pelaksanaIndex < 0 || t.pelaksanaIndex >= pelaksanaBaru.length) continue

    const p = pelaksanaBaru[t.pelaksanaIndex]!
    if (!transportBerkasIds.includes(t.berkasId)) transportBerkasIds.push(t.berkasId)

    if (!sudahAdaBiayaTiket(p.biaya, t)) {
      const biayaBaru: BiayaPayload = {
        jenis: t.jenisBiaya,
        uraian: t.uraianBiaya,
        qty: t.qty || 1,
        satuan: t.satuan || 'tiket',
        tarif: t.tarifRiil,
        keterangan: t.keterangan || t.namaBerkas,
        etapeIndex: t.etapeIndex >= 0 ? t.etapeIndex : null,
        provinsi: t.provinsi,
      }
      pelaksanaBaru = pelaksanaBaru.map((pel, idx) =>
        idx === t.pelaksanaIndex ? { ...pel, biaya: [...pel.biaya, biayaBaru] } : pel,
      )
    }
  }

  // 2. Terapkan usulan hotel
  for (const h of usulanHotel) {
    if (h.usulanStatus !== 'menunggu' || h.bacaUlang) continue
    if (h.pelaksanaIndex < 0 || h.pelaksanaIndex >= pelaksanaBaru.length) continue

    const p = pelaksanaBaru[h.pelaksanaIndex]!
    const etapeIdx = h.etapeIndex >= 0 ? h.etapeIndex : 0
    hotelBerkasIds.push(h.berkasId)

    // Kuitansi yang sudah punya kartu dilewati oleh terapkanHotelKeEtape.
    if (p.etape.length === 0 || p.etape[etapeIdx]) {
      pelaksanaBaru = terapkanHotelKeEtape(
        { ...st, pelaksana: pelaksanaBaru },
        h.pelaksanaIndex,
        etapeIdx,
        h,
      ).pelaksana
    }
  }

  return {
    stBaru: { ...st, pelaksana: pelaksanaBaru },
    hotelBerkasIds,
    transportBerkasIds,
  }
}

type DataPejabat = Pick<SuratTugasPayload, 'pjNama' | 'pjNip' | 'pjJabatan'>

export function nipDenganAwalan(nip: string | null | undefined): string {
  if (!nip) return ''
  return nip.toUpperCase().startsWith('NIP') ? nip : `NIP. ${nip}`
}

export function pejabatDariPegawai(pegawai: PegawaiDto): DataPejabat {
  return { pjNama: pegawai.nama, pjNip: nipDenganAwalan(pegawai.nip), pjJabatan: pegawai.jabatan || null }
}

/** Pegawai yang cocok dengan nama atau NIP (dengan/tanpa awalan "NIP."). */
export function cariPegawaiDariNamaNip(
  daftar: PegawaiDto[],
  nama: string | null | undefined,
  nip: string | null | undefined,
): PegawaiDto | undefined {
  const n = nama?.trim()
  const p = nip?.trim()
  if (!n && !p) return undefined
  return daftar.find((g) => (!!n && g.nama === n) || (!!p && (g.nip === p || nipDenganAwalan(g.nip) === p)))
}

/** Pegawai yang cocok dengan pejabat yang sedang terisi (berdasarkan nama atau NIP, dengan/tanpa awalan "NIP."). */
export function cariPegawaiPejabat(daftar: PegawaiDto[], st: DataPejabat): PegawaiDto | undefined {
  return cariPegawaiDariNamaNip(daftar, st.pjNama, st.pjNip)
}

export function adaDataPejabat(st: DataPejabat): boolean {
  return !!(st.pjNama || st.pjNip || st.pjJabatan)
}

/** Tab yang memuat kolom bergalat: kolom pelaksana berawalan "pelaksana.", sisanya ada di tab data. */
export function tabBergalat(peta: PetaGalat): { data: boolean; bukti: boolean; pelaksana: boolean; laporan: boolean } {
  const kunci = Object.keys(peta)
  return {
    data: kunci.some((k) => !k.startsWith('pelaksana.')),
    bukti: false,
    pelaksana: kunci.some((k) => k.startsWith('pelaksana.')),
    laporan: false,
  }
}

export { rincianTotal } from '@spjan/shared'
