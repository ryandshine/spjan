import { Document, Page, StyleSheet, Text, View } from '@react-pdf/renderer'
import { formatAngka, proper, type BarisBiaya, type PelaksanaHasil, type RabForm, type RabHasil } from '@spjan/shared'

import { PDF_FONT } from './fonts'

const B = '0.75pt solid #000'
const KOL = { no: 30, vol: 46, sat: 56, harga: 92, jumlah: 100, ket: 190 }
const s = StyleSheet.create({
  page: { paddingTop: 34, paddingBottom: 34, paddingHorizontal: 42, fontFamily: PDF_FONT, fontSize: 10, lineHeight: 1.25 },
  judul: { textAlign: 'center', fontWeight: 700, fontSize: 13 },
  subjudul: { textAlign: 'center', fontSize: 10.5, marginTop: 2, marginBottom: 12 },
  info: { flexDirection: 'row' },
  infoLabel: { width: 110 },
  infoTitik: { width: 12 },
  baris: { flexDirection: 'row' },
  sel: { paddingHorizontal: 5, paddingVertical: 3, borderLeft: B },
  kanan: { textAlign: 'right' },
  tengah: { textAlign: 'center' },
})

function Sel({ lebar, rata, children, tebal }: { lebar?: number; rata?: 'kanan' | 'tengah'; children?: React.ReactNode; tebal?: boolean }) {
  return (
    <View style={[s.sel, lebar ? { width: lebar } : { flex: 1 }]}>
      <Text style={[rata === 'kanan' ? s.kanan : {}, rata === 'tengah' ? s.tengah : {}, tebal ? { fontWeight: 700 } : {}]}>{children}</Text>
    </View>
  )
}

function KepalaTabel() {
  const x = { fontWeight: 700 as const }
  return (
    <View style={[s.baris, { borderTop: B, borderBottom: B, borderRight: B, backgroundColor: '#e6e6e6' }]}>
      <View style={{ width: KOL.no, borderLeft: B, paddingVertical: 4 }}><Text style={[s.tengah, x]}>No.</Text></View>
      <Sel tebal rata="tengah">Uraian</Sel>
      <Sel lebar={KOL.vol} tebal rata="tengah">Volume</Sel>
      <Sel lebar={KOL.sat} tebal rata="tengah">Satuan</Sel>
      <Sel lebar={KOL.harga} tebal rata="tengah">Harga Satuan (Rp)</Sel>
      <Sel lebar={KOL.jumlah} tebal rata="tengah">Jumlah (Rp)</Sel>
      <Sel lebar={KOL.ket} tebal rata="tengah">Keterangan</Sel>
    </View>
  )
}

/** Teks baris hasil hitung ditujukan untuk SPJ ("Bukti terlampir"); untuk rencana disesuaikan. */
function untukRencana(b: BarisBiaya, ketTiket: string): BarisBiaya {
  const taksi = b.uraian.startsWith('Taksi')
  return {
    ...b,
    uraian: b.uraian || 'Uang harian luar kota',
    satuan: b.satuan ?? (taksi ? 'PP' : 'tiket'),
    keterangan: b.keterangan.replace(/,?\s*Bukti terlampir/, '').trim() || (b.uraian.startsWith('Tiket') ? ketTiket : taksi ? 'Pagu SBM' : ''),
  }
}

function BarisData({ no, b: asli, ketTiket }: { no: string; b: BarisBiaya; ketTiket: string }) {
  const b = untukRencana(asli, ketTiket)
  const volume = b.qty ?? 1
  const harga = b.qty ? (b.tarif ?? 0) : b.jumlah
  return (
    <View style={[s.baris, { borderBottom: B, borderRight: B }]} wrap={false}>
      <View style={{ width: KOL.no, borderLeft: B, paddingHorizontal: 5, paddingVertical: 3 }}><Text style={s.tengah}>{no}</Text></View>
      <Sel>{b.uraian || '-'}</Sel>
      <Sel lebar={KOL.vol} rata="tengah">{volume}</Sel>
      <Sel lebar={KOL.sat} rata="tengah">{b.satuan ?? 'tiket'}</Sel>
      <Sel lebar={KOL.harga} rata="kanan">{formatAngka(harga)}</Sel>
      <Sel lebar={KOL.jumlah} rata="kanan">{formatAngka(b.jumlah)}</Sel>
      <Sel lebar={KOL.ket}>{b.keterangan}</Sel>
    </View>
  )
}

function Judul({ no, teks, jumlah }: { no: string; teks: string; jumlah: number }) {
  return (
    <View style={[s.baris, { borderBottom: B, borderRight: B, backgroundColor: '#f3f3f3' }]} wrap={false}>
      <View style={{ width: KOL.no, borderLeft: B, paddingHorizontal: 5, paddingVertical: 3 }}><Text style={[s.tengah, { fontWeight: 700 }]}>{no}</Text></View>
      <Sel tebal>{teks}</Sel>
      <Sel lebar={KOL.vol} />
      <Sel lebar={KOL.sat} />
      <Sel lebar={KOL.harga} />
      <Sel lebar={KOL.jumlah} rata="kanan" tebal>{formatAngka(jumlah)}</Sel>
      <Sel lebar={KOL.ket} />
    </View>
  )
}

function BarisJumlah({ teks, jumlah }: { teks: string; jumlah: number }) {
  return (
    <View style={[s.baris, { borderBottom: B, borderRight: B, backgroundColor: '#e6e6e6' }]}>
      <View style={{ width: KOL.no + KOL.vol + KOL.sat + KOL.harga, borderLeft: B, paddingHorizontal: 5, paddingVertical: 4, flexGrow: 1 }}>
        <Text style={[s.kanan, { fontWeight: 700 }]}>{teks}</Text>
      </View>
      <Sel lebar={KOL.jumlah} rata="kanan" tebal>{formatAngka(jumlah)}</Sel>
      <Sel lebar={KOL.ket} />
    </View>
  )
}

function kelompok(p: PelaksanaHasil) {
  return [
    { judul: 'Biaya transportasi', baris: p.transport, jumlah: p.totalTransport },
    { judul: 'Uang harian', baris: [...p.uangHarian, ...p.representasi], jumlah: p.totalUangHarian + p.totalRepresentasi },
    { judul: 'Biaya penginapan', baris: p.penginapan, jumlah: p.totalPenginapan },
  ].filter((k) => k.baris.length > 0)
}

function Info({ baris }: { baris: [string, string][] }) {
  return (
    <View style={{ marginBottom: 10 }}>
      {baris.map(([label, nilai]) => (
        <View key={label} style={s.info}>
          <Text style={s.infoLabel}>{label}</Text>
          <Text style={s.infoTitik}>:</Text>
          <Text style={{ flex: 1 }}>{nilai}</Text>
        </View>
      ))}
    </View>
  )
}

function Dasar({ dasar }: { dasar: string[] }) {
  return (
    <View style={{ marginTop: 12 }}>
      <Text style={{ fontWeight: 700, marginBottom: 2 }}>Dasar perhitungan</Text>
      {dasar.map((t, i) => (
        <Text key={i}>{i + 1}. {t}</Text>
      ))}
    </View>
  )
}

function Kepala({ rab }: { rab: RabHasil }) {
  return (
    <>
      <Text style={s.judul}>RENCANA ANGGARAN BIAYA PERJALANAN DINAS</Text>
      <Text style={s.subjudul}>Direktorat Pengendalian Perhutanan Sosial · Tahun Anggaran {rab.tahunAnggaran}</Text>
    </>
  )
}

/** RAB perjalanan dinas, A4 landscape. Satu halaman per pelaksana; bila lebih dari satu, ditutup halaman rekapitulasi. */
export function RabDocument({ rab, form }: { rab: RabHasil; form: RabForm }) {
  const pelaksana = rab.hasil.pelaksana
  const banyak = pelaksana.length > 1
  const tujuan: [string, string][] = [
    ['Tujuan', `Provinsi ${proper(form.provinsiTujuan)} (dihitung ${form.kotaTujuan})`],
    ['Tanggal pelaksanaan', `${rab.tanggalTeks} (${rab.lamaHari} hari, ${rab.malam} malam)`],
    ['Tempat kedudukan', form.kotaKedudukan],
  ]
  /** Keterangan baris tiket: harga manual tidak boleh mengaku pagu; selain itu kelas menurut status pelaksana. */
  const keteranganTiket = (i: number) =>
    form.tarifTiketPp !== null ? 'Diisi manual' : `Pagu SBM, ${(rab.rincian[i]?.kelasTiket ?? 'Ekonomi').toLowerCase()}`
  const judulBerkas = `RAB Perjalanan Dinas ${proper(form.provinsiTujuan)}${banyak ? '' : ` - ${pelaksana[0]?.nama ?? ''}`}`

  return (
    <Document title={judulBerkas} author="SPJAN" language="id">
      {pelaksana.map((p, i) => (
        <Page key={i} size="A4" orientation="landscape" style={s.page}>
          <Kepala rab={rab} />
          <Info
            baris={[
              [banyak ? `Pelaksana ${i + 1}` : 'Nama pelaksana', p.nama],
              ['NIP', p.nip],
              ['Jabatan', p.jabatan],
              ...tujuan,
            ]}
          />
          <KepalaTabel />
          {kelompok(p).map((k, j) => (
            <View key={k.judul}>
              <Judul no={String.fromCharCode(65 + j)} teks={k.judul} jumlah={k.jumlah} />
              {k.baris.map((b, n) => (
                <BarisData key={n} no={String(n + 1)} b={b} ketTiket={keteranganTiket(i)} />
              ))}
            </View>
          ))}
          <View wrap={false}>
            <BarisJumlah teks={banyak ? `JUMLAH ${p.nama.toUpperCase()}` : 'TOTAL ESTIMASI BIAYA'} jumlah={p.total} />
            {banyak ? null : (
              <Text style={{ marginTop: 6 }}>
                <Text style={{ fontWeight: 700 }}>Terbilang : </Text>
                {p.terbilang}
              </Text>
            )}
          </View>
          {banyak ? null : <Dasar dasar={rab.dasar} />}
        </Page>
      ))}
      {banyak ? (
        <Page size="A4" orientation="landscape" style={s.page}>
          <Kepala rab={rab} />
          <Text style={{ fontWeight: 700, marginBottom: 6 }}>Rekapitulasi</Text>
          <Info baris={tujuan} />
          <View style={[s.baris, { borderTop: B, borderBottom: B, borderRight: B, backgroundColor: '#e6e6e6' }]}>
            <View style={{ width: KOL.no, borderLeft: B, paddingVertical: 4 }}><Text style={[s.tengah, { fontWeight: 700 }]}>No.</Text></View>
            <Sel tebal rata="tengah">Nama pelaksana</Sel>
            <Sel lebar={KOL.jumlah} tebal rata="tengah">Jumlah (Rp)</Sel>
          </View>
          {pelaksana.map((p, i) => (
            <View key={i} style={[s.baris, { borderBottom: B, borderRight: B }]} wrap={false}>
              <View style={{ width: KOL.no, borderLeft: B, paddingHorizontal: 5, paddingVertical: 3 }}><Text style={s.tengah}>{i + 1}</Text></View>
              <Sel>{p.nama}</Sel>
              <Sel lebar={KOL.jumlah} rata="kanan">{formatAngka(p.total)}</Sel>
            </View>
          ))}
          <View wrap={false}>
            <View style={[s.baris, { borderBottom: B, borderRight: B, backgroundColor: '#e6e6e6' }]}>
              <View style={{ width: KOL.no, borderLeft: B, paddingVertical: 4 }} />
              <Sel tebal rata="kanan">TOTAL ESTIMASI BIAYA</Sel>
              <Sel lebar={KOL.jumlah} rata="kanan" tebal>{formatAngka(rab.hasil.total)}</Sel>
            </View>
            <Text style={{ marginTop: 6 }}>
              <Text style={{ fontWeight: 700 }}>Terbilang : </Text>
              {rab.hasil.terbilang}
            </Text>
          </View>
          <Dasar dasar={rab.dasar} />
        </Page>
      ) : null}
    </Document>
  )
}
