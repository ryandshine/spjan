import { Image, Page, StyleSheet, Text, View } from '@react-pdf/renderer'
import { INSTANSI_BAWAAN, terbilangRupiah, type PelaksanaHasil } from '@spjan/shared'

import { angka, type DataDokumen } from '../data'
import { PDF_FONT } from '../fonts'
import { LOGO_FOLU_BASE64 } from '../logo-folu'
import { GARIS } from './teks'
import { Ttd } from './umum'

const s = StyleSheet.create({
  page: { paddingTop: 26, paddingBottom: 24, paddingHorizontal: 28, fontFamily: PDF_FONT, fontSize: 8.5, lineHeight: 1.3 },
  baris: { flexDirection: 'row' },
  kop: { flexDirection: 'row', alignItems: 'center', marginBottom: 8, paddingBottom: 6, borderBottom: GARIS },
  logo: { width: 42, height: 42, marginRight: 10 },
  kopTeks: { flex: 1 },
  kopJudul: { fontWeight: 700, fontSize: 9.5 },
  kopSub: { fontSize: 8 },
  judul: { textAlign: 'center', fontWeight: 700, fontSize: 10.5, marginBottom: 6 },
  metaGrid: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8, gap: 16 },
  metaKol: { flex: 1 },
  metaBaris: { flexDirection: 'row', marginBottom: 1.5 },
  metaLabel: { width: 82 },
  metaTitik: { width: 8 },
  tabel: { borderTop: GARIS, borderLeft: GARIS },
  sel: { borderRight: GARIS, borderBottom: GARIS, paddingHorizontal: 4, paddingVertical: 3.5, justifyContent: 'center' },
  th: { fontWeight: 700, textAlign: 'center', backgroundColor: '#f3f4f6' },
  tengah: { textAlign: 'center' },
  kanan: { textAlign: 'right' },
  tebal: { fontWeight: 700 },
  terbilang: { marginTop: 6, fontSize: 8.5 },
  ttdWrap: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 18, paddingHorizontal: 8, gap: 16 },
  ttdKol: { width: 205 },
})

function Sel({ w, style, children }: { w?: number; style?: object | object[]; children?: React.ReactNode }) {
  const dasar = w !== undefined ? { width: w } : { flex: 1 }
  return <View style={[s.sel, dasar, ...(Array.isArray(style) ? style : style ? [style] : [])]}>{children}</View>
}

function jumlahKolom(daftar: PelaksanaHasil[], pilih: (p: PelaksanaHasil) => number): number {
  return daftar.reduce((sum, p) => sum + pilih(p), 0)
}

/** Rekapitulasi Pembayaran format FOLU (A4 landscape) dengan kolom Nama Bank dan No. Rekening terpisah. */
export function RekapFoluPage({ d }: { d: DataDokumen }) {
  const pp = d.pengaturan
  const adaRep = d.pelaksana.some((p) => p.totalRepresentasi > 0)
  const totalUh = jumlahKolom(d.pelaksana, (p) => p.totalUangHarian)
  const totalRep = jumlahKolom(d.pelaksana, (p) => p.totalRepresentasi)
  const totalTrans = jumlahKolom(d.pelaksana, (p) => p.totalTransport)
  const totalHotel = jumlahKolom(d.pelaksana, (p) => p.totalPenginapan)
  const totalSemua = jumlahKolom(d.pelaksana, (p) => p.total)
  const tempatTanggal = `${d.pelaksana[0]?.kotaKedudukan || pp.kotaKedudukan}, ${d.teksTanggalDokumen}`

  const W = {
    no: 22,
    nama: adaRep ? 112 : 122,
    bukti: 62,
    tujuan: adaRep ? 92 : 108,
    uh: 62,
    rep: 54,
    trans: 64,
    hotel: 64,
    jumlah: 70,
    bank: 56,
    rek: 84,
  }

  return (
    <Page size="A4" orientation="landscape" style={s.page}>
      <View style={s.kop}>
        <Image src={LOGO_FOLU_BASE64} style={s.logo} />
        <View style={s.kopTeks}>
          <Text style={s.kopJudul}>INDONESIA&apos;S FORESTRY AND LAND USE (FOLU) NET SINK 2030</Text>
          <Text style={s.kopSub}>{INSTANSI_BAWAAN}</Text>
          <Text style={s.kopSub}>NORWAY&apos;S CONTRIBUTION FOLU NC 2&amp;3</Text>
        </View>
      </View>

      <Text style={s.judul}>REKAPITULASI PEMBAYARAN PERJALANAN DINAS</Text>

      <View style={s.metaGrid}>
        <View style={s.metaKol}>
          <View style={s.metaBaris}>
            <Text style={s.metaLabel}>Surat Tugas</Text>
            <Text style={s.metaTitik}>:</Text>
            <Text style={{ flex: 1 }}>
              {d.st.nomor} tanggal {d.teksTanggalSt}
            </Text>
          </View>
          <View style={s.metaBaris}>
            <Text style={s.metaLabel}>Tahun Anggaran</Text>
            <Text style={s.metaTitik}>:</Text>
            <Text style={{ flex: 1 }}>{pp.tahunAnggaran}</Text>
          </View>
        </View>
        <View style={s.metaKol}>
          <View style={s.metaBaris}>
            <Text style={s.metaLabel}>Kode Akun</Text>
            <Text style={s.metaTitik}>:</Text>
            <Text style={{ flex: 1 }}>{d.kodeAkun || '-'}</Text>
          </View>
          <View style={s.metaBaris}>
            <Text style={s.metaLabel}>Nama Akun</Text>
            <Text style={s.metaTitik}>:</Text>
            <Text style={{ flex: 1 }}>{d.namaAkun || '-'}</Text>
          </View>
        </View>
      </View>

      <View style={s.tabel}>
        <View style={s.baris} wrap={false}>
          <Sel w={W.no} style={s.th}>
            <Text>No</Text>
          </Sel>
          <Sel w={W.nama} style={s.th}>
            <Text>Nama / NIP</Text>
          </Sel>
          <Sel w={W.bukti} style={s.th}>
            <Text>No. Bukti</Text>
          </Sel>
          <Sel w={W.tujuan} style={s.th}>
            <Text>Tujuan</Text>
          </Sel>
          <Sel w={W.uh} style={s.th}>
            <Text>Uang Harian</Text>
          </Sel>
          {adaRep ? (
            <Sel w={W.rep} style={s.th}>
              <Text>Representasi</Text>
            </Sel>
          ) : null}
          <Sel w={W.trans} style={s.th}>
            <Text>Transport</Text>
          </Sel>
          <Sel w={W.hotel} style={s.th}>
            <Text>Penginapan</Text>
          </Sel>
          <Sel w={W.jumlah} style={s.th}>
            <Text>Jumlah</Text>
          </Sel>
          <Sel w={W.bank} style={s.th}>
            <Text>Nama Bank</Text>
          </Sel>
          <Sel w={W.rek} style={s.th}>
            <Text>No. Rekening</Text>
          </Sel>
          <Sel style={s.th}>
            <Text>Ket.</Text>
          </Sel>
        </View>

        {d.pelaksana.map((p, i) => (
          <View key={i} style={s.baris} wrap={false}>
            <Sel w={W.no}>
              <Text style={s.tengah}>{i + 1}</Text>
            </Sel>
            <Sel w={W.nama}>
              <Text style={s.tebal}>{p.nama}</Text>
              {p.nip ? <Text>{p.nip}</Text> : null}
            </Sel>
            <Sel w={W.bukti}>
              <Text>{p.nomorBukti || '-'}</Text>
            </Sel>
            <Sel w={W.tujuan}>
              <Text>{p.rute || '-'}</Text>
            </Sel>
            <Sel w={W.uh}>
              <Text style={s.kanan}>{angka(p.totalUangHarian)}</Text>
            </Sel>
            {adaRep ? (
              <Sel w={W.rep}>
                <Text style={s.kanan}>{angka(p.totalRepresentasi)}</Text>
              </Sel>
            ) : null}
            <Sel w={W.trans}>
              <Text style={s.kanan}>{angka(p.totalTransport)}</Text>
            </Sel>
            <Sel w={W.hotel}>
              <Text style={s.kanan}>{angka(p.totalPenginapan)}</Text>
            </Sel>
            <Sel w={W.jumlah}>
              <Text style={[s.kanan, s.tebal]}>{angka(p.total)}</Text>
            </Sel>
            <Sel w={W.bank}>
              <Text>{p.namaBank || '-'}</Text>
            </Sel>
            <Sel w={W.rek}>
              <Text>{p.noRekening || '-'}</Text>
            </Sel>
            <Sel>
              <Text>{p.noSpd ? `SPD: ${p.noSpd}` : ''}</Text>
            </Sel>
          </View>
        ))}

        <View style={s.baris} wrap={false}>
          <Sel w={W.no + W.nama + W.bukti + W.tujuan}>
            <Text style={[s.tengah, s.tebal]}>JUMLAH TOTAL</Text>
          </Sel>
          <Sel w={W.uh}>
            <Text style={[s.kanan, s.tebal]}>{angka(totalUh)}</Text>
          </Sel>
          {adaRep ? (
            <Sel w={W.rep}>
              <Text style={[s.kanan, s.tebal]}>{angka(totalRep)}</Text>
            </Sel>
          ) : null}
          <Sel w={W.trans}>
            <Text style={[s.kanan, s.tebal]}>{angka(totalTrans)}</Text>
          </Sel>
          <Sel w={W.hotel}>
            <Text style={[s.kanan, s.tebal]}>{angka(totalHotel)}</Text>
          </Sel>
          <Sel w={W.jumlah}>
            <Text style={[s.kanan, s.tebal]}>{angka(totalSemua)}</Text>
          </Sel>
          <Sel w={W.bank} />
          <Sel w={W.rek} />
          <Sel />
        </View>
      </View>

      <Text style={s.terbilang}>
        <Text style={s.tebal}>Terbilang: </Text>
        <Text>{terbilangRupiah(totalSemua)}</Text>
      </Text>

      <View style={s.ttdWrap} wrap={false}>
        <View style={s.ttdKol}>
          <Ttd jabatan={['Mengetahui / Menyetujui,', 'Pejabat Pembuat Komitmen,']} orang={d.folu.ppk} ruang={40} tebal />
        </View>
        <View style={s.ttdKol}>
          <Ttd jabatan={['Diperiksa Oleh,', 'Koordinator Teknis,']} orang={d.folu.koordinator} ruang={40} tebal />
        </View>
        <View style={s.ttdKol}>
          <Text>{tempatTanggal}</Text>
          <Ttd jabatan={['Pemegang Dana Operasional,']} orang={d.folu.pemegangDana} ruang={40} tebal />
        </View>
      </View>
    </Page>
  )
}
