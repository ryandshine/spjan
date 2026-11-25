import {
  SBM_2026,
  buatLaporanAwal,
  hitungSpj,
  toSpjInput,
  type HasilSuratTugasDto,
  type Dok,
  type LaporanIsi,
  type PengaturanPayload,
  type SuratTugasDto,
  type SuratTugasPayload,
} from '@spjan/shared'

const KEG_BALI =
  'Pendampingan Audiensi terkait Rencana Pembongkaran Homestay pada areal kerja Persetujuan Pengelolaan Perhutanan Sosial di Kota Denpasar Provinsi Bali'
const KEG_YOGYA = 'Rapat Koordinasi Teknis Pengelolaan Perhutanan Sosial di KHDPK di Provinsi D.I. Yogyakarta'

export const PENGATURAN_CONTOH: PengaturanPayload = {
  kodeSatker: '693712',
  namaSatker: 'KANTOR PUSAT DIREKTORAT JENDERAL PERHUTANAN SOSIAL',
  dasarDipa: '23 Desember 2025, No. SP DIPA-143.07.1.693712/2026',
  kodeAkunDefault: '7288.QDD.001.052.A.524111',
  tahunAnggaran: 2026,
  ppkNama: 'Priyo Kusumedi, S.Hut., M.P.',
  ppkNip: 'NIP. 19740218 200212 1 003',
  bendaharaNama: 'Aisyah, S.E',
  bendaharaNip: 'NIP.19841126 200901 2 001',
  pjNama: 'Gunadi Firdaus, S.Hut., M.Si.',
  pjNip: 'NIP. 19780310 199703 1 001',
  pjJabatan: 'Kepala Sub Direktorat Pemantauan',
  pembuatDaftarNama: null,
  pembuatDaftarNip: null,
  kotaKedudukan: 'Jakarta',
  provinsiKedudukan: 'D.K.I. JAKARTA',
}

const tiket = (jenis: 'TIKET_PERGI' | 'TIKET_KEMBALI', tarif: number, etapeIndex: number | null = null) => ({
  jenis,
  provinsi: null,
  uraian: null,
  qty: null,
  satuan: null,
  tarif,
  keterangan: null,
  etapeIndex,
})

export const ST_CONTOH: SuratTugasPayload = {
  nomor: 'ST.226/PPS/PEMPS/PSL.04.02/B/09/2026',
  tanggal: '2026-09-08',
  tanggalSpj: '2026-09-21',
  kodeAkun: '7288.QDD.001.052.A.524111',
  catatan: '',
  pelaksana: [
    {
      pegawaiId: null,
      nama: 'Gunadi Firdaus, S.Hut., M.Si.',
      nip: '197803101997031001',
      jabatan: 'Kasubdit Pemantauan Perhutanan Sosial',
      status: 'ESELON_III_GOL_IV',
      noSpd: '401/SPD/PPS/2026',
      tanggalSpd: '2026-09-08',
      etape: [
        { provinsi: 'BALI', kota: 'Denpasar', kegiatan: KEG_BALI, berangkat: '2026-09-10', pulang: '2026-09-11', malamOverride: null, hotelNama: 'Hotel Bali', hotelTarif: 1_500_000, dinasJabatan: false, fullboardDates: [], tanpaUangHarianDates: [] },
        { provinsi: 'D.I. YOGYAKARTA', kota: 'Yogyakarta', kegiatan: KEG_YOGYA, berangkat: '2026-09-12', pulang: '2026-09-13', malamOverride: null, hotelNama: 'Hotel Yogya', hotelTarif: 1_000_000, dinasJabatan: false, fullboardDates: [], tanpaUangHarianDates: [] },
      ],
      biaya: [
        tiket('TIKET_PERGI', 1_500_000, 0),
        { jenis: 'TAKSI_KEDUDUKAN', provinsi: null, uraian: null, qty: null, satuan: null, tarif: 250_000, keterangan: null, etapeIndex: null },
        tiket('TIKET_PERGI', 1_200_000, 1),
        tiket('TIKET_KEMBALI', 1_900_000),
      ],
    },
    {
      pegawaiId: null,
      nama: 'R Resa Adam Gunawan, S.T.',
      nip: '199508222023211008',
      jabatan: 'Surveyor Pemetaan Ahli Pertama',
      status: 'ESELON_IV_GOL_III_II_I',
      noSpd: '403/SPD/PPS/2026',
      etape: [
        { provinsi: 'BALI', kota: 'Denpasar', kegiatan: KEG_BALI, berangkat: '2026-09-10', pulang: '2026-09-11', malamOverride: null, hotelNama: 'Kuto Paradiso Hotel', hotelTarif: 1_021_948, dinasJabatan: false, fullboardDates: [], tanpaUangHarianDates: [] },
      ],
      biaya: [
        tiket('TIKET_PERGI', 2_260_940),
        tiket('TIKET_KEMBALI', 2_223_091),
        { jenis: 'TAKSI_KEDUDUKAN', provinsi: null, uraian: null, qty: 2, satuan: null, tarif: 250_000, keterangan: null, etapeIndex: null },
        { jenis: 'TRANSPORT_DARAT', provinsi: 'BALI', uraian: 'Kab. Gianyar', qty: 2, satuan: null, tarif: 200_000, keterangan: null, etapeIndex: null, pengeluaranRiil: true },
      ],
    },
    {
      pegawaiId: null,
      nama: 'Dr. Marcus Octavianus Susatyo, S.Hut., M.P.',
      nip: '196810191998031001',
      jabatan: 'Direktur Pengendalian Perhutanan Sosial',
      status: 'ESELON_II',
      noSpd: '45/SPD/PPS/2026',
      etape: [
        { provinsi: 'SULAWESI UTARA', kota: 'Manado', kegiatan: 'Pelaksanaan Pemantauan Izin Perhutanan Sosial serta Koordinasi Kunjungan Kerja Menteri Kehutanan ke Kota Manado, Provinsi Sulawesi Utara', berangkat: '2026-04-07', pulang: '2026-04-10', malamOverride: null, hotelNama: 'Manado Quality Hotel', hotelTarif: 650_000, dinasJabatan: true, fullboardDates: [], tanpaUangHarianDates: [] },
      ],
      biaya: [tiket('TIKET_PERGI', 3_689_972), tiket('TIKET_KEMBALI', 4_189_812)],
    },
  ],
}

/** Pengaturan dengan bawaan FOLU; nama orang fiktif. */
export const PENGATURAN_FOLU_CONTOH: PengaturanPayload = {
  ...PENGATURAN_CONTOH,
  foluKodeAkunDefault: 'A.2.2.4',
  foluNamaAkunDefault: 'Pengawasan dan Pengendalian Perhutanan Sosial',
  foluPemegangDanaNama: 'Pemegang Dana Contoh, S.KPm., M.Si',
  foluPemegangDanaNip: 'NIP. 19970910 202203 1 013',
}

const HARI_FOLU = ['2026-10-05', '2026-10-06', '2026-10-07', '2026-10-08', '2026-10-09', '2026-10-10', '2026-10-11']

/** SPJ FOLU meniru templat Excel FOLU (Pekanbaru ke Bengkalis, 7 hari, uang harian 60%); nama pelaksana fiktif. */
export const ST_FOLU_CONTOH: SuratTugasPayload = {
  nomor: 'ST.679/VI-5/BPS-I/PSL.03.03/B/10/2026',
  tanggal: '2026-10-01',
  tanggalSpj: '2026-10-12',
  kodeAkun: 'A.2.2.4',
  namaAkun: 'Pengawasan dan Pengendalian Perhutanan Sosial',
  format: 'FOLU',
  catatan: '',
  pelaksana: [
    {
      pegawaiId: null,
      nama: 'Pelaksana Contoh, S.Hut.',
      nip: '199107182022032003',
      jabatan: 'Penelaah Teknis Kebijakan',
      instansi: 'Balai PS Kampar',
      pangkatGolongan: 'Penata Muda Tk.I/III.b',
      status: 'ESELON_IV_GOL_III_II_I',
      noSpd: '540/PPS/FOLUNC2-3/KW/10/2026',
      tanggalSpd: '2026-10-01',
      kotaKedudukan: 'Pekanbaru',
      provinsiKedudukan: 'RIAU',
      etape: [
        {
          provinsi: 'RIAU',
          kota: 'Kab. Bengkalis',
          kegiatan: 'Sosialisasi, Koordinasi Penanganan Kebakaran Hutan dan Lahan Serta Pengawasan Perhutanan Sosial di Kecamatan Bengkalis, Kabupaten Bengkalis',
          berangkat: HARI_FOLU[0]!,
          pulang: HARI_FOLU[6]!,
          malamOverride: null,
          hotelNama: 'Penginapan',
          hotelTarif: 550_000,
          dinasJabatan: false,
          fullboardDates: [],
          tanpaUangHarianDates: [],
          uangHarian60Dates: HARI_FOLU,
        },
      ],
      biaya: [
        { jenis: 'SEWA_RODA4', provinsi: 'RIAU', uraian: 'Sewa Mobil Terios ke Desa Kelemantan Barat, Kab. Bengkalis', qty: 7, satuan: 'hari', tarif: 900_000, keterangan: null, etapeIndex: 0 },
      ],
    },
  ],
}

export function hasilContoh(st: SuratTugasPayload = ST_CONTOH, pengaturan: PengaturanPayload = PENGATURAN_CONTOH): HasilSuratTugasDto {
  const dto: SuratTugasDto = { ...st, id: 1, versiSbmId: 1, createdAt: '2026-10-04T00:00:00.000Z', updatedAt: '2026-10-04T00:00:00.000Z' }
  return { suratTugas: dto, pengaturan, hasil: hitungSpj(toSpjInput(st, pengaturan), SBM_2026) }
}

const PARAGRAF_PANJANG =
  'Pelaksanaan kegiatan mencakup pengumpulan informasi mengenai kondisi kelembagaan, pemanfaatan areal, perkembangan usaha masyarakat, penyusunan dokumen perencanaan, serta perlindungan dan pengamanan hutan. Pemantauan juga mencatat permasalahan pengelolaan areal dan kebutuhan dukungan yang disampaikan oleh kelompok. Penilaian dilakukan terhadap aspek hak, kewajiban, dan kepatuhan terhadap larangan.'

/** Laporan contoh yang meniru struktur contoh Muara Merang, untuk memeriksa tata letak PDF. */
export function laporanContoh(): LaporanIsi {
  const awal = buatLaporanAwal()
  const teks = (t: string, marks?: { type: 'bold' | 'italic' | 'underline' | 'link'; attrs?: Record<string, unknown> }[]) => ({ type: 'text', text: t, ...(marks ? { marks } : {}) })
  const para = (...isi: ReturnType<typeof teks>[]) => ({ type: 'paragraph', content: isi })
  const sub = (t: string) => ({ type: 'heading', attrs: { level: 3 }, content: [teks(t)] })
  const hasil: Dok = {
    type: 'doc',
    content: [
      ...['Pelaksanaan Pengawasan', 'Hasil Pengawasan', 'Pemenuhan Hak', 'Kepatuhan terhadap Larangan'].flatMap((j) => [sub(j), para(teks(`${PARAGRAF_PANJANG} ${PARAGRAF_PANJANG}`))]),
      sub('Contoh format'),
      para(teks('Teks '), teks('tebal', [{ type: 'bold' }]), teks(', '), teks('miring', [{ type: 'italic' }]), teks(', '), teks('bergaris bawah', [{ type: 'underline' }]), teks(', dan '), teks('tautan ke situs', [{ type: 'link', attrs: { href: 'https://contoh.id' } }]), teks('.')),
      { type: 'paragraph', attrs: { textAlign: 'center' }, content: [teks('Paragraf rata tengah', [{ type: 'bold' }])] },
      { type: 'paragraph', attrs: { textAlign: 'right' }, content: [teks('Paragraf rata kanan')] },
      { type: 'bulletList', content: ['Butir pertama', 'Butir kedua dengan teks yang cukup panjang agar membungkus ke baris berikutnya pada halaman PDF laporan.'].map((t) => ({ type: 'listItem', content: [para(teks(t))] })) },
      {
        type: 'table',
        content: [
          { type: 'tableRow', content: ['Indikator', 'Nilai', 'Keterangan'].map((t) => ({ type: 'tableHeader', content: [para(teks(t))] })) },
          { type: 'tableRow', content: ['Pemenuhan hak', '100,00', 'Baik'].map((t) => ({ type: 'tableCell', content: [para(teks(t))] })) },
          { type: 'tableRow', content: ['Pelaksanaan kewajiban', '32,78', 'Perlu ditingkatkan'].map((t) => ({ type: 'tableCell', content: [para(teks(t))] })) },
        ],
      },
      { type: 'image', attrs: { src: '/x', berkasId: 1 } },
    ],
  }
  const simpulan: Dok = {
    type: 'doc',
    content: [
      sub('Simpulan'),
      para(teks(PARAGRAF_PANJANG)),
      sub('Saran dan Tindak Lanjut'),
      {
        type: 'orderedList',
        content: [
          'Memfasilitasi penyelesaian RKPS dan RKT dengan memperhatikan kondisi aktual areal, perlindungan hutan, pengembangan usaha, serta rencana pemulihan tutupan lahan.',
          'Melakukan verifikasi lapangan terhadap bukaan lahan, penanaman sawit, pertambahan permukiman, dan informasi penebangan sebagai dasar penanganan bersama pihak terkait.',
        ].map((t) => ({ type: 'listItem', content: [para(teks(t))] })),
      },
    ],
  }
  return {
    ...awal,
    bagian: awal.bagian.map((b) => {
      if (b.jenis === 'petugas') {
        return {
          ...b,
          instansi: [
            { kunci: 'GUNADI FIRDAUS, S.HUT., M.SI.', instansi: 'Direktorat PPS' },
            { kunci: 'R RESA ADAM GUNAWAN, S.T.', instansi: 'Direktorat PPS' },
            { kunci: 'DR. MARCUS OCTAVIANUS SUSATYO, S.HUT., M.P.', instansi: 'Direktorat PPS' },
          ],
        }
      }
      if (b.id === 'hasil' && b.jenis === 'teks') return { ...b, isi: hasil }
      if (b.id === 'simpulan' && b.jenis === 'teks') return { ...b, isi: simpulan }
      return b
    }),
  }
}
