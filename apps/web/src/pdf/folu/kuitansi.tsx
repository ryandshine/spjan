import { Page, StyleSheet, Text, View } from '@react-pdf/renderer'
import { INSTANSI_BAWAAN, type PelaksanaHasil, type PelaksanaPayload } from '@spjan/shared'

import { angka, type DataDokumen } from '../data'
import { PDF_FONT } from '../fonts'
import { GARIS, tempatTanggalFolu, uraianPembayaranFolu } from './teks'
import { Ttd } from './umum'

const s = StyleSheet.create({
  page: { paddingTop: 30, paddingBottom: 26, paddingHorizontal: 36, fontFamily: PDF_FONT, fontSize: 9.5, lineHeight: 1.3 },
  bingkai: { border: GARIS },
  baris: { flexDirection: 'row' },
  judulBesar: { fontWeight: 700, fontSize: 11.5, textAlign: 'center' },
  isian: { flexDirection: 'row', paddingHorizontal: 8, paddingVertical: 3 },
  label: { width: 100 },
  titik: { width: 12 },
})

function Isian({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={s.isian} wrap={false}>
      <Text style={s.label}>{label}</Text>
      <Text style={s.titik}>:</Text>
      <View style={{ flex: 1 }}>{children}</View>
    </View>
  )
}

/** Kuitansi format FOLU: kode dan nama akun FOLU, dibayar Pemegang Dana Operasional, diperiksa Koordinator Teknis. */
export function KuitansiFoluPage({ d, p, payload }: { d: DataDokumen; p: PelaksanaHasil; payload?: PelaksanaPayload }) {
  const pp = d.pengaturan
  return (
    <Page size="A4" style={s.page}>
      <View style={s.bingkai}>
        <View style={[s.baris, { alignItems: 'center', padding: 8, borderBottom: GARIS }]}>
          <Text style={[s.judulBesar, { flex: 1 }]}>KUITANSI PEMBAYARAN</Text>
          <View style={{ width: 236, border: GARIS }}>
            {(
              [
                ['TA', String(pp.tahunAnggaran)],
                ['Nomor Bukti', p.nomorBukti],
                ['Kode Akun', d.kodeAkun],
                ['Nama Akun', d.namaAkun],
              ] as const
            ).map(([label, nilai], i) => (
              <View key={label} style={[s.baris, { paddingHorizontal: 4, paddingVertical: 1.5 }, i > 0 ? { borderTop: GARIS } : {}]}>
                <Text style={{ width: 62 }}>{label}</Text>
                <Text style={{ width: 10 }}>:</Text>
                <Text style={{ flex: 1, fontStyle: label === 'TA' ? 'normal' : 'italic' }}>{nilai}</Text>
              </View>
            ))}
          </View>
        </View>

        <Text style={[s.judulBesar, { paddingVertical: 6, borderBottom: GARIS }]}>KUITANSI / BUKTI PEMBAYARAN</Text>

        <View style={{ paddingTop: 6 }}>
          <Isian label="Sudah terima dari">
            <Text>Kuasa Pengguna Anggaran / Pejabat Pembuat Komitmen</Text>
            <Text>{INSTANSI_BAWAAN}</Text>
          </Isian>
          <Isian label="Jumlah Uang">
            <Text style={{ fontWeight: 700, fontStyle: 'italic' }}>Rp. {angka(p.total)}</Text>
          </Isian>
          <Isian label="Terbilang">
            <Text style={{ fontWeight: 700, fontStyle: 'italic' }}>{p.terbilang}</Text>
          </Isian>
          <Isian label="Untuk Pembayaran">
            <Text>{uraianPembayaranFolu(d, p, payload)}</Text>
          </Isian>
        </View>

        <View style={[s.baris, { justifyContent: 'flex-end', paddingRight: 16, paddingTop: 14, paddingBottom: 8 }]} wrap={false}>
          <View style={{ width: 220 }}>
            <Text>{tempatTanggalFolu(d, p)}</Text>
            <Ttd jabatan={['Penerima Uang,']} orang={{ nama: p.nama, nip: p.nip }} ruang={46} tebal />
          </View>
        </View>

        <View style={[s.baris, { borderTop: GARIS }]} wrap={false}>
          <View style={{ flex: 1, padding: 8 }}>
            <Text>Setuju dibebankan pada mata anggaran berkenaan,</Text>
            <Text>An. Kuasa Pengguna Anggaran</Text>
            <Ttd jabatan={['Pejabat Pembuat Komitmen']} orang={d.folu.ppk} ruang={46} tebal />
          </View>
          <View style={{ flex: 1, padding: 8, borderLeft: GARIS }}>
            <Text>Lunas Dibayar Tanggal,</Text>
            <Text> </Text>
            <Ttd jabatan={['Pemegang Dana Operasional']} orang={d.folu.pemegangDana} ruang={46} tebal />
          </View>
        </View>

        <View style={{ borderTop: GARIS, padding: 8 }} wrap={false}>
          <Text>Barang/pekerjaan tersebut telah diterima/diselesaikan dengan lengkap dan baik</Text>
          <Ttd jabatan={['Koordinator Teknis']} orang={d.folu.koordinator} ruang={46} tebal />
        </View>
      </View>
    </Page>
  )
}
