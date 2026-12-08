import { Document } from '@react-pdf/renderer'
import type { ModelLaporan } from '@spjan/shared'

import { DprPage } from './dpr'
import { DOKUMEN_FORMAT } from './format'
import { KuitansiFoluPage } from './folu/kuitansi'
import { RekapFoluPage } from './folu/rekap'
import { RincianFoluPage } from './folu/rincian'
import { SpdFoluPage } from './folu/spd'
import { KuitansiPage } from './kuitansi'
import { LaporanPages } from './laporan'
import type { DataDokumen } from './data'
import { RincianPage } from './rincian'
import { SpdPage } from './spd'
import { SptbPage } from './sptb'

export type JenisDokumen = 'spd' | 'sptb' | 'rincian' | 'kuitansi' | 'dpr' | 'rekap' | 'laporan' | 'semua'

/**
 * Satu berkas PDF. `indeks` membatasi SPD/Rincian/Kuitansi/DPR ke satu pelaksana (0-based);
 * tanpa `indeks` semua pelaksana dicetak berurutan. 'semua' = SPTB lalu SPD, Rincian, Kuitansi, DPR (bila ada biaya riil) tiap pelaksana; format FOLU tanpa SPTB dan DPR.
 */
export function SpjDocument({ d, jenis, indeks, laporan, gambarLaporan }: { d: DataDokumen; jenis: JenisDokumen; indeks?: number; laporan?: ModelLaporan; gambarLaporan?: Record<number, string> }) {
  const terpilih = d.pelaksana.map((p, i) => ({ p, i })).filter(({ i }) => indeks === undefined || i === indeks)

  const folu = d.format === 'FOLU'
  const opsi = DOKUMEN_FORMAT[d.format]
  const Spd = folu ? SpdFoluPage : SpdPage
  const Kuitansi = folu ? KuitansiFoluPage : KuitansiPage
  const Rincian = folu ? RincianFoluPage : RincianPage
  const adaDpr = (p: (typeof d.pelaksana)[number]) => opsi.dpr && (p.pengeluaranRiil?.length ?? 0) > 0

  return (
    <Document title={`${jenis === 'laporan' ? 'Laporan' : 'SPJ'} ${d.st.nomor}`} author="SPJAN" language="id">
      {(jenis === 'sptb' || jenis === 'semua') && opsi.sptb ? <SptbPage d={d} /> : null}
      {(jenis === 'rekap' || jenis === 'semua') && opsi.rekap ? <RekapFoluPage d={d} /> : null}
      {jenis === 'semua'
        ? terpilih.flatMap(({ p, i }) => [
            <Spd key={`spd${i}`} d={d} p={p} payload={d.st.pelaksana?.[i]} />,
            <Rincian key={`r${i}`} d={d} p={p} />,
            <Kuitansi key={`k${i}`} d={d} p={p} payload={d.st.pelaksana?.[i]} />,
            ...(adaDpr(p) ? [<DprPage key={`dpr${i}`} d={d} p={p} />] : []),
          ])
        : null}
      {jenis === 'spd' ? terpilih.map(({ p, i }) => <Spd key={i} d={d} p={p} payload={d.st.pelaksana?.[i]} />) : null}
      {jenis === 'rincian' ? terpilih.map(({ p, i }) => <Rincian key={i} d={d} p={p} />) : null}
      {jenis === 'kuitansi' ? terpilih.map(({ p, i }) => <Kuitansi key={i} d={d} p={p} payload={d.st.pelaksana?.[i]} />) : null}
      {jenis === 'dpr' && opsi.dpr ? terpilih.map(({ p, i }) => <DprPage key={i} d={d} p={p} />) : null}
      {jenis === 'laporan' && laporan ? <LaporanPages m={laporan} gambar={gambarLaporan} /> : null}
    </Document>
  )
}
