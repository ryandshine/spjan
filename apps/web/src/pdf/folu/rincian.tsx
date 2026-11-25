import { Page, StyleSheet, Text, View } from '@react-pdf/renderer'
import type { Style } from '@react-pdf/types'
import type { BarisBiaya, PelaksanaHasil } from '@spjan/shared'

import { angka, type DataDokumen } from '../data'
import { PDF_FONT } from '../fonts'
import { GARIS, tempatTanggalFolu } from './teks'
import { Ttd } from './umum'

const COL = { no: 24, rp: 18, jumlah: 72, ket: 130 }

const s = StyleSheet.create({
  page: { paddingTop: 32, paddingBottom: 26, paddingHorizontal: 36, fontFamily: PDF_FONT, fontSize: 9.5, lineHeight: 1.3 },
  judul: { textAlign: 'center', fontWeight: 700, fontSize: 11, textDecoration: 'underline', marginBottom: 12 },
  baris: { flexDirection: 'row' },
  kanan: { textAlign: 'right' },
  tabel: { border: GARIS, marginTop: 8 },
})

/** Satu baris tabel: No | Perincian | Rp | Jumlah | Keterangan. */
function Baris({ no, rp, jumlah, ket, children, gaya }: { no?: string; rp?: boolean; jumlah?: string; ket?: string; children?: React.ReactNode; gaya?: Style }) {
  return (
    <View style={[s.baris, gaya ?? {}]} wrap={false}>
      <Text style={{ width: COL.no, textAlign: 'center', paddingVertical: 1.5 }}>{no}</Text>
      <View style={{ flex: 1, borderLeft: GARIS, paddingHorizontal: 4, paddingVertical: 1.5 }}>{children}</View>
      <Text style={{ width: COL.rp, borderLeft: GARIS, paddingLeft: 3, paddingVertical: 1.5 }}>{rp ? 'Rp' : ''}</Text>
      <Text style={[s.kanan, { width: COL.jumlah, paddingRight: 4, paddingVertical: 1.5 }]}>{jumlah}</Text>
      <Text style={{ width: COL.ket, borderLeft: GARIS, paddingHorizontal: 4, paddingVertical: 1.5 }}>{ket}</Text>
    </View>
  )
}

/** "7 hari x Rp 370.000,-" seperti pada templat FOLU. */
const volume = (b: BarisBiaya): string => (b.qty ? `${b.qty} ${b.satuan ?? ''} x Rp ${angka(b.tarif ?? 0)},-` : '')

/** Baris kosong pemberi jarak; garis kolom tetap bersambung. */
const Jarak = () => <Baris gaya={{ height: 5 }} />

function Bagian({ no, judul, baris }: { no: string; judul: string; baris: BarisBiaya[] }) {
  return (
    <>
      <Jarak />
      <Baris no={no}>
        <Text>{judul}</Text>
      </Baris>
      {baris.length === 0 ? (
        <Baris rp jumlah="-">
          <Text style={{ paddingLeft: 10 }}>-</Text>
        </Baris>
      ) : (
        baris.map((b, i) => {
          const adaNilai = b.jumlah > 0 || Boolean(b.qty)
          return (
            <Baris key={i} rp={adaNilai} jumlah={adaNilai ? angka(b.jumlah) : ''} ket={adaNilai ? b.keterangan || 'Bukti Terlampir' : ''}>
              <View style={{ paddingLeft: 10 }}>
                {b.uraian ? <Text>{b.uraian}</Text> : null}
                {b.qty ? <Text>{volume(b)}</Text> : null}
              </View>
            </Baris>
          )
        })
      )}
    </>
  )
}

/** Rincian Biaya Perjalanan Dinas format FOLU: uang harian, transportasi, penginapan; dibayar Pemegang Dana Operasional. */
export function RincianFoluPage({ d, p }: { d: DataDokumen; p: PelaksanaHasil }) {
  const total = angka(p.total)
  return (
    <Page size="A4" style={s.page}>
      <Text style={s.judul}>RINCIAN BIAYA PERJALANAN DINAS</Text>
      {(
        [
          ['Lampiran SPD Nomor', p.noSpd || '-'],
          ['Tanggal', p.teksTanggalSpd || d.teksTanggalSt],
        ] as const
      ).map(([label, nilai]) => (
        <View key={label} style={s.baris}>
          <Text style={{ width: 120 }}>{label}</Text>
          <Text style={{ width: 12 }}>:</Text>
          <Text style={{ flex: 1 }}>{nilai}</Text>
        </View>
      ))}

      <View style={s.tabel}>
        <View fixed>
          <Baris gaya={{ borderBottom: GARIS, fontWeight: 700 }} no="No" jumlah="Jumlah" ket="Keterangan">
            <Text style={{ textAlign: 'center' }}>Perincian Biaya</Text>
          </Baris>
        </View>
        <Bagian no="1" judul="Uang Harian" baris={[...p.uangHarian, ...p.representasi]} />
        <Bagian no="2" judul="Transportasi" baris={p.transport} />
        <Bagian no="3" judul="Biaya Penginapan" baris={p.penginapan} />
        <Jarak />
        <Baris gaya={{ borderTop: GARIS }} rp jumlah={total} ket={p.terbilang}>
          <Text style={[s.kanan, { fontWeight: 700 }]}>Jumlah</Text>
        </Baris>
      </View>

      <View wrap={false}>
        <View style={[s.baris, { marginTop: 16 }]}>
          <View style={{ flex: 1, paddingRight: 16 }}>
            <Text> </Text>
            <Text>Telah dibayarkan sejumlah :</Text>
            <Text>
              Rp. {total}
              {'  '}
              {p.terbilang}
            </Text>
            <View style={{ height: 10 }} />
            <Ttd jabatan={['Pemegang Dana Operasional']} orang={d.folu.pemegangDana} />
          </View>
          <View style={{ flex: 1, paddingLeft: 16 }}>
            <Text>{tempatTanggalFolu(d, p)}</Text>
            <Text>Telah diterima jumlah uang sebesar :</Text>
            <Text>
              Rp. {total}
              {'  '}
              {p.terbilang}
            </Text>
            <View style={{ height: 10 }} />
            <Ttd jabatan={['Yang bepergian']} orang={{ nama: p.nama, nip: p.nip }} />
          </View>
        </View>

        <View style={{ borderTop: GARIS, marginTop: 10, paddingTop: 10 }}>
          {(
            [
              ['Ditetapkan sejumlah', total],
              ['Yang telah dibayar semula', '-'],
              ['Sisa kurang/lebih', total],
            ] as const
          ).map(([label, nilai]) => (
            <View key={label} style={[s.baris, { marginLeft: 150 }]}>
              <Text style={{ width: 150 }}>{label}</Text>
              <Text style={{ width: 12 }}>:</Text>
              <Text style={{ width: 22 }}>Rp</Text>
              <Text style={[s.kanan, { width: 76 }]}>{nilai}</Text>
            </View>
          ))}
          <View style={{ marginLeft: 262, marginTop: 14 }}>
            <Ttd jabatan={['Pejabat Pembuat Komitmen']} orang={d.folu.ppk} />
          </View>
        </View>
      </View>
    </Page>
  )
}
