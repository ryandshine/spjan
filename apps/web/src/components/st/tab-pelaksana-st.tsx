import { memo } from 'react'
import type { FormatSpj, PegawaiDto, PelaksanaHasil, PelaksanaPayload, Sbm } from '@spjan/shared'

import { DaftarPelaksanaSt } from '@/components/st/daftar-pelaksana-st'
import { PelaksanaCard } from '@/components/st/pelaksana-card'
import type { BagianPelaksana } from '@/lib/periksa'
import { cakupanGalat, type PetaGalat } from '@/lib/validasi'

/**
 * Langkah Pelaksana: satu pelaksana terpilih ditampilkan penuh. Daftar pelaksananya ada di sidebar aplikasi;
 * pada layar sempit (tanpa sidebar) daftar itu tampil sebagai baris di atas kartu. `kunci` harus sejajar dengan `pelaksana`.
 */
function TabPelaksanaStIsi({
  format,
  pelaksana,
  kunci,
  hasil,
  sbm,
  pegawai,
  provinsi,
  provinsiKedudukan,
  kotaKedudukan,
  peta,
  terkunci,
  aktif,
  bagian,
  onPilih,
  onBagian,
  onUbah,
  onHapus,
  onTambah,
}: {
  format: FormatSpj
  pelaksana: PelaksanaPayload[]
  kunci: string[]
  hasil: PelaksanaHasil[]
  sbm: Sbm
  pegawai: PegawaiDto[]
  provinsi: string[]
  provinsiKedudukan: string
  kotaKedudukan: string
  peta: PetaGalat
  terkunci: boolean
  /** Indeks pelaksana yang sedang dibuka. */
  aktif: number
  bagian: BagianPelaksana
  onPilih: (indeks: number) => void
  onBagian: (bagian: BagianPelaksana) => void
  onUbah: (indeks: number, fn: (p: PelaksanaPayload) => PelaksanaPayload) => void
  onHapus: (indeks: number) => void
  onTambah: () => void
}) {
  const i = Math.min(aktif, pelaksana.length - 1)
  const p = pelaksana[i]

  return (
    <div>
      <div className="md:hidden">
        <DaftarPelaksanaSt
          baris
          pelaksana={pelaksana}
          kunci={kunci}
          hasil={hasil}
          peta={peta}
          terkunci={terkunci}
          aktif={aktif}
          onPilih={onPilih}
          onTambah={onTambah}
        />
      </div>
      {p ? (
        <PelaksanaCard
          key={kunci[i] ?? i}
          nomor={i + 1}
          format={format}
          bagian={bagian}
          onBagian={onBagian}
          p={p}
          hasil={hasil[i]}
          sbm={sbm}
          pegawai={pegawai}
          provinsi={provinsi}
          provinsiKedudukan={provinsiKedudukan}
          kotaKedudukan={kotaKedudukan}
          galat={cakupanGalat(peta, `pelaksana.${i}`)}
          terkunci={terkunci}
          onUbah={(fn) => onUbah(i, fn)}
          onHapus={() => onHapus(i)}
        />
      ) : (
        <p className="hidden rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground md:block">
          Belum ada pelaksana. Tambahkan lewat daftar Pelaksana di menu samping.
        </p>
      )}
    </div>
  )
}

/** Di-memo: hanya dirender ulang bila props berubah (dipakai sebagai panel tab editor SPJ). */
export const TabPelaksanaSt = memo(TabPelaksanaStIsi)
