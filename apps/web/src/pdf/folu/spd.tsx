import { Image, Page, StyleSheet, Text, View } from '@react-pdf/renderer'
import { INSTANSI_BAWAAN, type PelaksanaHasil, type PelaksanaPayload } from '@spjan/shared'

import { nipCetak, type DataDokumen } from '../data'
import { PDF_FONT } from '../fonts'
import { lamaPerjalanan } from '../lama-perjalanan'
import { LOGO_FOLU_BASE64 } from '../logo-folu'
import { getAlatAngkutan, getTempatTujuan, getTingkatBiaya } from '../spd-teks'
import { GARIS } from './teks'
import { Ttd } from './umum'

const s = StyleSheet.create({
  page: { paddingTop: 26, paddingBottom: 22, paddingHorizontal: 36, fontFamily: PDF_FONT, fontSize: 9, lineHeight: 1.3 },
  kop: { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
  logo: { width: 52, height: 52, marginRight: 8 },
  kopTeks: { flex: 1, fontWeight: 700, fontSize: 8.5 },
  meta: { width: 214 },
  baris: { flexDirection: 'row' },
  judul: { textAlign: 'center', fontWeight: 700, fontSize: 11, marginBottom: 10 },
  tabel: { borderTop: GARIS, borderLeft: GARIS, borderRight: GARIS },
  butir: { flexDirection: 'row', borderBottom: GARIS },
  no: { width: 22, borderRight: GARIS, textAlign: 'center', paddingVertical: 2.5 },
  label: { width: 168, borderRight: GARIS, paddingHorizontal: 4, paddingVertical: 2.5 },
  isi: { flex: 1, paddingHorizontal: 4, paddingVertical: 2.5 },
  huruf: { width: 14 },
})

function Meta({ label, nilai }: { label: string; nilai: string }) {
  return (
    <View style={s.baris}>
      <Text style={{ width: 52 }}>{label}</Text>
      <Text style={{ width: 10 }}>:</Text>
      <Text style={{ flex: 1 }}>{nilai}</Text>
    </View>
  )
}

/** Satu butir bernomor; `label` dan `isi` boleh berupa beberapa baris (a., b., c.) yang sejajar. */
function Butir({ no, label, isi }: { no: string; label: React.ReactNode; isi: React.ReactNode }) {
  return (
    <View style={s.butir} wrap={false}>
      <Text style={s.no}>{no}</Text>
      <View style={s.label}>{label}</View>
      <View style={s.isi}>{isi}</View>
    </View>
  )
}

/** Baris berawalan huruf (a., b., c.) di kolom isi. */
function Huruf({ h, children }: { h: string; children: React.ReactNode }) {
  return (
    <View style={s.baris}>
      <Text style={s.huruf}>{h}.</Text>
      <View style={{ flex: 1 }}>{typeof children === 'string' ? <Text>{children}</Text> : children}</View>
    </View>
  )
}

/** SPD lembar depan format FOLU: kop FOLU Net Sink 2030, pembebanan anggaran memakai kode dan nama akun FOLU. */
export function SpdFoluPage({ d, p, payload }: { d: DataDokumen; p: PelaksanaHasil; payload?: PelaksanaPayload }) {
  const pp = d.pengaturan
  const etape = payload?.etape ?? []
  const { lama, berangkat, kembali } = lamaPerjalanan(etape)
  const asal = p.kotaKedudukan || pp.kotaKedudukan
  const maksud = etape.find((e) => e.kegiatan?.trim())?.kegiatan?.trim() || d.st.catatan || '-'
  const instansi = payload?.instansi || INSTANSI_BAWAAN

  return (
    <Page size="A4" style={s.page}>
      <View style={s.kop}>
        <Image src={LOGO_FOLU_BASE64} style={s.logo} />
        <View style={s.kopTeks}>
          <Text>INDONESIA&apos;S FORESTRY AND LAND USE</Text>
          <Text>NET SINK 2030</Text>
          <Text>DIREKTORAT PENGENDALIAN PERHUTANAN SOSIAL</Text>
          <Text>NORWAY&apos;S CONTRIBUTION FOLU NC 2&amp;3</Text>
        </View>
        <View style={s.meta}>
          <Meta label="Lembar ke" nilai="" />
          <Meta label="Kode No." nilai="" />
          <Meta label="Nomor" nilai={p.noSpd} />
        </View>
      </View>

      <Text style={s.judul}>SURAT PERJALANAN DINAS (SPD)</Text>

      <View style={s.tabel}>
        <Butir no="1" label={<Text>Pejabat Pembuat Komitmen</Text>} isi={<Text>{INSTANSI_BAWAAN}</Text>} />
        <Butir
          no="2"
          label={
            <>
              <Text>Nama dan NIP</Text>
              <Text>(yang melakukan perjalanan dinas)</Text>
            </>
          }
          isi={
            <>
              <Text>{p.nama}</Text>
              <Text>{nipCetak(p.nip)}</Text>
            </>
          }
        />
        <Butir
          no="3"
          label={
            <>
              <Text>a. Pangkat dan Golongan</Text>
              <Text>b. Jabatan/Instansi</Text>
              <Text>c. Tingkat Biaya Perjalanan Dinas</Text>
            </>
          }
          isi={
            <>
              <Huruf h="a">{payload?.pangkatGolongan?.trim() || '-'}</Huruf>
              <Huruf h="b">{`${p.jabatan || '-'}/${instansi}`}</Huruf>
              <Huruf h="c">{getTingkatBiaya(p.status)}</Huruf>
            </>
          }
        />
        <Butir no="4" label={<Text>Maksud Perjalanan Dinas</Text>} isi={<Text>{maksud}</Text>} />
        <Butir no="5" label={<Text>Alat Angkutan yang Dipergunakan</Text>} isi={<Text>{getAlatAngkutan(payload)}</Text>} />
        <Butir
          no="6"
          label={
            <>
              <Text>a. Tempat Berangkat</Text>
              <Text>b. Tempat Tujuan</Text>
            </>
          }
          isi={
            <>
              <Huruf h="a">{asal}</Huruf>
              <Huruf h="b">{getTempatTujuan(etape, asal)}</Huruf>
            </>
          }
        />
        <Butir
          no="7"
          label={
            <>
              <Text>a. Lamanya Perjalanan Dinas</Text>
              <Text>b. Tanggal Berangkat</Text>
              <Text>c. Tanggal Harus Kembali</Text>
            </>
          }
          isi={
            <>
              <Huruf h="a">{lama}</Huruf>
              <Huruf h="b">{berangkat}</Huruf>
              <Huruf h="c">{kembali}</Huruf>
            </>
          }
        />
        <View style={s.butir} wrap={false}>
          <Text style={s.no}>8</Text>
          <View style={[s.label, { flexDirection: 'row' }]}>
            <Text style={{ width: 52 }}>Pengikut</Text>
            <Text>: Nama</Text>
          </View>
          <View style={[s.isi, { flexDirection: 'row', paddingHorizontal: 0, paddingVertical: 0 }]}>
            <Text style={{ flex: 1, textAlign: 'center', borderRight: GARIS, paddingVertical: 2.5 }}>Tanggal Lahir</Text>
            <Text style={{ flex: 1, textAlign: 'center', paddingVertical: 2.5 }}>Keterangan</Text>
          </View>
        </View>
        <View style={s.butir} wrap={false}>
          <Text style={s.no} />
          <View style={s.label}>
            <Text>1.</Text>
            <Text>2.</Text>
            <Text>3.</Text>
          </View>
          <View style={[s.isi, { flexDirection: 'row', paddingHorizontal: 0, paddingVertical: 0 }]}>
            <View style={{ flex: 1, borderRight: GARIS }} />
            <View style={{ flex: 1 }} />
          </View>
        </View>
        <Butir
          no="9"
          label={
            <>
              <Text>Pembebanan Anggaran</Text>
              <Text>a. Instansi</Text>
              <Text>b. Mata Anggaran</Text>
            </>
          }
          isi={
            <>
              <Text> </Text>
              <Huruf h="a">{INSTANSI_BAWAAN}</Huruf>
              <Huruf h="b">
                <Text>{d.kodeAkun || '-'}</Text>
                {d.namaAkun ? <Text>{d.namaAkun}</Text> : null}
              </Huruf>
            </>
          }
        />
        <Butir
          no="10"
          label={<Text>Keterangan Lain-lain</Text>}
          isi={<Text>{d.st.nomor ? `Surat Tugas Nomor: ${d.st.nomor} tanggal ${d.teksTanggalSt}` : ' '}</Text>}
        />
        <View style={s.butir} wrap={false}>
          <View style={{ width: 190, borderRight: GARIS }} />
          <View style={[s.isi, { paddingVertical: 6 }]}>
            <View style={s.baris}>
              <Text style={{ width: 70 }}>Dikeluarkan di</Text>
              <Text style={{ width: 10 }}>:</Text>
              <Text>{pp.kotaKedudukan}</Text>
            </View>
            <View style={[s.baris, { marginBottom: 2 }]}>
              <Text style={{ width: 70 }}>Tanggal</Text>
              <Text style={{ width: 10 }}>:</Text>
              <Text>{p.teksTanggalSpd || d.teksTanggalDokumen}</Text>
            </View>
            <Ttd jabatan={['Pejabat Pembuat Komitmen,']} orang={d.folu.ppk} ruang={46} />
          </View>
        </View>
      </View>
    </Page>
  )
}
