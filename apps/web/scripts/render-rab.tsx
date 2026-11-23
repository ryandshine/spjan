// Membuat RAB perjalanan dinas contoh (Kepulauan Riau, 25-27 November 2026) sebagai PDF A4 landscape.
// Pakai: npx tsx --tsconfig tsconfig.scripts.json scripts/render-rab.tsx [berkasKeluaran.pdf] [--rombongan]
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { renderToFile } from '@react-pdf/renderer'

import { SBM_2026, susunRab, type RabForm, type RabPelaksanaForm } from '@spjan/shared'

import { daftarkanFont } from '../src/pdf/fonts'
import { RabDocument } from '../src/pdf/rab'

const aku = path.dirname(fileURLToPath(import.meta.url))
const args = process.argv.slice(2)
const rombongan = args.includes('--rombongan')
const keluar = path.resolve(args.find((a) => !a.startsWith('--')) ?? '/tmp/rab-kepri.pdf')
daftarkanFont(path.resolve(aku, '../public/fonts'))

const riandi: RabPelaksanaForm = {
  nama: 'Riandi Eko Priantoro, S.Kom.',
  nip: '198404212023211020',
  jabatan: 'Pranata Komputer Ahli Pertama',
  status: 'ESELON_IV_GOL_III_II_I',
}
const tambahan: RabPelaksanaForm[] = [
  { nama: 'R Resa Adam Gunawan, S.T.', nip: '199508222023211008', jabatan: 'Surveyor Pemetaan Ahli Pertama', status: 'ESELON_IV_GOL_III_II_I' },
  { nama: 'Pejabat Contoh Dengan Nama Yang Sangat Panjang Sekali Untuk Menguji Pembungkusan Baris, M.Si., M.Sc.', nip: '197001011990011001', jabatan: 'Direktur Pengendalian Perhutanan Sosial', status: 'ESELON_I' },
]

const form: RabForm = {
  kotaKedudukan: 'Jakarta',
  provinsiKedudukan: 'D.K.I. JAKARTA',
  provinsiTujuan: 'Kepulauan Riau',
  kotaTujuan: 'Batam',
  berangkat: '2026-11-25',
  pulang: '2026-11-27',
  pelaksana: rombongan ? [riandi, ...tambahan] : [riandi],
  tarifTiketPp: null,
  tarifHotel: null,
}

const rab = susunRab(form, SBM_2026, 'PMK 32 Tahun 2025')
await renderToFile(<RabDocument rab={rab} form={form} />, keluar)
console.log('ditulis', keluar, 'total', rab.hasil.total, 'peringatan', rab.peringatan)
