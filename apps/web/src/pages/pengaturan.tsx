import { useState, type FormEvent, type ReactNode } from 'react'
import { toast } from 'sonner'
import { PengaturanSchema, type PegawaiDto, type PengaturanPayload } from '@spjan/shared'

import { ModelAiCard } from '@/components/model-ai-card'
import { PemakaianAiCard } from '@/components/pemakaian-ai-card'
import { PageHeader } from '@/components/page-header'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { InputKotaKedudukan } from '@/components/st/input-kota-kedudukan'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { pesanGalat } from '@/lib/format'
import { peringatanKotaKedudukan } from '@/lib/saran-kota'
import { cariPegawaiDariNamaNip, nipDenganAwalan } from '@/lib/st-editor'
import { usePegawai, usePengaturan, useSbm, useSimpanPengaturan, useVersiSbm } from '@/lib/queries'

type Galat = Partial<Record<keyof PengaturanPayload, string>>

function Bagian({ judul, children }: { judul: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{judul}</CardTitle>
      </CardHeader>
      <CardContent className="grid items-start gap-4 sm:grid-cols-2">{children}</CardContent>
    </Card>
  )
}

function PilihPegawai({
  id,
  label,
  daftar,
  nama,
  nip,
  labelKosong,
  otomatis,
  onPilih,
  onKosong,
}: {
  id: string
  label: string
  daftar: PegawaiDto[]
  nama: string | null | undefined
  nip: string | null | undefined
  labelKosong: string
  otomatis?: { aktif: boolean; onKembali: () => void }
  onPilih: (pegawai: PegawaiDto) => void
  onKosong?: () => void
}) {
  const cocok = cariPegawaiDariNamaNip(daftar, nama, nip)
  return (
    <Field
      label={label}
      htmlFor={id}
      className="sm:col-span-2"
      mode={otomatis ? 'otomatis' : undefined}
      otomatisAktif={otomatis?.aktif}
      onKembaliOtomatis={otomatis?.onKembali}
    >
      <Select
        id={id}
        value={cocok?.id ?? ''}
        onChange={(e) => {
          const dipilih = daftar.find((g) => g.id === Number(e.target.value))
          if (dipilih) onPilih(dipilih)
          else onKosong?.()
        }}
      >
        <option value="">{labelKosong}</option>
        {daftar.map((g) => (
          <option key={g.id} value={g.id}>
            {g.nama}
            {g.nip ? ` (${g.nip})` : ''}
            {g.jabatan ? ` - ${g.jabatan}` : ''}
          </option>
        ))}
      </Select>
    </Field>
  )
}

function FormPengaturan({ awal }: { awal: PengaturanPayload }) {
  const simpanMut = useSimpanPengaturan()
  const versi = useVersiSbm()
  const sbm = useSbm(versi.data?.[0]?.id)
  const pegawai = usePegawai(true)
  const daftarPegawai = pegawai.data ?? []
  const provinsi = Object.keys(sbm.data?.data.uangHarian ?? {})
  const [form, setForm] = useState<PengaturanPayload>(awal)
  const [galat, setGalat] = useState<Galat>({})
  const [galatServer, setGalatServer] = useState<string | null>(null)

  const set = <K extends keyof PengaturanPayload>(k: K, v: PengaturanPayload[K]) => setForm((f) => ({ ...f, [k]: v }))
  const setBanyak = (patch: Partial<PengaturanPayload>) => setForm((f) => ({ ...f, ...patch }))
  const teks = (
    k: keyof PengaturanPayload,
    label: string,
    opsi?: {
      hint?: string
      opsional?: boolean
      kelas?: string
      wajib?: boolean
      placeholder?: string
      otomatis?: { aktif: boolean; onKembali?: () => void }
    },
  ) => (
    <Field
      label={label}
      htmlFor={k}
      error={galat[k]}
      hint={opsi?.hint}
      className={opsi?.kelas}
      mode={opsi?.otomatis ? 'otomatis' : opsi?.wajib ? 'wajib' : undefined}
      otomatisAktif={opsi?.otomatis?.aktif}
      onKembaliOtomatis={opsi?.otomatis?.onKembali}
    >
      <Input
        id={k}
        placeholder={opsi?.placeholder}
        value={(form[k] as string | null | undefined) ?? ''}
        onChange={(e) => set(k, (opsi?.opsional && e.target.value === '' ? null : e.target.value) as never)}
      />
    </Field>
  )

  const pembuatDaftarOtomatis = !form.pembuatDaftarNama?.trim() && !form.pembuatDaftarNip?.trim()
  const foluPpkOtomatis = !form.foluPpkNama?.trim() && !form.foluPpkNip?.trim()
  const foluPpkEfektifNama = form.foluPpkNama?.trim() || form.ppkNama
  const foluPpkEfektifNip = form.foluPpkNip?.trim() || form.ppkNip
  const foluKoordinatorOtomatis = !form.foluKoordinatorNama?.trim() && !form.foluKoordinatorNip?.trim()

  async function simpan(e: FormEvent) {
    e.preventDefault()
    setGalatServer(null)
    const hasil = PengaturanSchema.safeParse(form)
    if (!hasil.success) {
      const g: Galat = {}
      for (const isu of hasil.error.issues) g[isu.path[0] as keyof PengaturanPayload] ??= isu.message
      setGalat(g)
      toast.error('Periksa isian yang bertanda merah.')
      return
    }
    setGalat({})
    try {
      await simpanMut.mutateAsync(hasil.data)
      toast.success('Pengaturan disimpan.')
    } catch (error) {
      setGalatServer(pesanGalat(error))
    }
  }

  const tombolSimpan = (kelas?: string) => (
    <Button type="submit" form="form-pengaturan" className={kelas} disabled={simpanMut.isPending}>
      {simpanMut.isPending ? 'Menyimpan...' : 'Simpan pengaturan'}
    </Button>
  )

  return (
    <div>
      <PageHeader
        lengket
        title="Pengaturan"
        description="Data satuan kerja, pejabat, dan model pembaca dokumen yang dipakai di semua SPJ."
        actions={tombolSimpan('hidden md:inline-flex')}
      />
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
          <form id="form-pengaturan" onSubmit={simpan} className="grid gap-6">
            {galatServer ? <Alert variant="destructive">{galatServer}</Alert> : null}
            <Bagian judul="Satuan kerja">
              {teks('kodeSatker', 'Kode satker')}
              <Field label="Tahun anggaran" htmlFor="tahunAnggaran" error={galat.tahunAnggaran} mode="wajib">
                <Input
                  id="tahunAnggaran"
                  type="number"
                  inputMode="numeric"
                  value={form.tahunAnggaran}
                  onChange={(e) => set('tahunAnggaran', Number(e.target.value))}
                />
              </Field>
              {teks('namaSatker', 'Nama satker', { kelas: 'sm:col-span-2' })}
              {teks('dasarDipa', 'Tanggal dan nomor DIPA', { kelas: 'sm:col-span-2' })}
              {teks('kodeAkunDefault', 'Kode akun (mata anggaran) bawaan', { kelas: 'sm:col-span-2' })}
            </Bagian>
            <Bagian judul="Pejabat penandatangan">
              <PilihPegawai
                id="ppk-pegawai"
                label="Pejabat Pembuat Komitmen - pilih dari daftar pegawai"
                daftar={daftarPegawai}
                nama={form.ppkNama}
                nip={form.ppkNip}
                labelKosong="- ketik manual di bawah -"
                onPilih={(g) => setBanyak({ ppkNama: g.nama, ppkNip: nipDenganAwalan(g.nip) })}
              />
              {teks('ppkNama', 'Pejabat Pembuat Komitmen - nama')}
              {teks('ppkNip', 'Pejabat Pembuat Komitmen - NIP', { hint: 'Tulis seperti yang tercetak, mis. NIP. 19740218 200212 1 003' })}

              <PilihPegawai
                id="bendahara-pegawai"
                label="Bendahara Pengeluaran Pembantu - pilih dari daftar pegawai"
                daftar={daftarPegawai}
                nama={form.bendaharaNama}
                nip={form.bendaharaNip}
                labelKosong="- ketik manual di bawah -"
                onPilih={(g) => setBanyak({ bendaharaNama: g.nama, bendaharaNip: nipDenganAwalan(g.nip) })}
              />
              {teks('bendaharaNama', 'Bendahara Pengeluaran Pembantu - nama')}
              {teks('bendaharaNip', 'Bendahara Pengeluaran Pembantu - NIP')}

              <PilihPegawai
                id="pj-pegawai"
                label="Pejabat yang bertanggung jawab - pilih dari daftar pegawai"
                daftar={daftarPegawai}
                nama={form.pjNama}
                nip={form.pjNip}
                labelKosong="- ketik manual di bawah -"
                onPilih={(g) => setBanyak({ pjNama: g.nama, pjNip: nipDenganAwalan(g.nip), ...(g.jabatan ? { pjJabatan: g.jabatan } : {}) })}
              />
              {teks('pjNama', 'Pejabat yang bertanggung jawab - nama')}
              {teks('pjNip', 'Pejabat yang bertanggung jawab - NIP')}
              {teks('pjJabatan', 'Pejabat yang bertanggung jawab - jabatan', { kelas: 'sm:col-span-2' })}

              <PilihPegawai
                id="pembuat-daftar-pegawai"
                label="Pembuat daftar - pilih dari daftar pegawai (opsional)"
                daftar={daftarPegawai}
                nama={form.pembuatDaftarNama}
                nip={form.pembuatDaftarNip}
                labelKosong="- Otomatis (pelaksana pertama pada SPJ) -"
                otomatis={{ aktif: pembuatDaftarOtomatis, onKembali: () => setBanyak({ pembuatDaftarNama: null, pembuatDaftarNip: null }) }}
                onPilih={(g) => setBanyak({ pembuatDaftarNama: g.nama, pembuatDaftarNip: nipDenganAwalan(g.nip) || null })}
                onKosong={() => setBanyak({ pembuatDaftarNama: null, pembuatDaftarNip: null })}
              />
              {teks('pembuatDaftarNama', 'Pembuat daftar - nama (opsional)', {
                opsional: true,
                hint: 'Kosong = pelaksana pertama pada SPJ.',
                otomatis: { aktif: pembuatDaftarOtomatis, onKembali: () => setBanyak({ pembuatDaftarNama: null, pembuatDaftarNip: null }) },
              })}
              {teks('pembuatDaftarNip', 'Pembuat daftar - NIP (opsional)', {
                opsional: true,
                otomatis: { aktif: pembuatDaftarOtomatis },
              })}
            </Bagian>
            <Bagian judul="Format FOLU">
              <p className="text-sm text-muted-foreground sm:col-span-2">
                Bawaan untuk SPJ berformat FOLU. Kode dan nama akun mengisi SPJ FOLU baru; penandatangan tercetak di SPD, Rincian, dan Kuitansi FOLU.
              </p>
              {teks('foluKodeAkunDefault', 'Kode akun bawaan', { opsional: true, hint: 'Mis. A.2.2.4' })}
              {teks('foluNamaAkunDefault', 'Nama akun bawaan', { opsional: true, hint: 'Mis. Pengawasan dan Pengendalian Perhutanan Sosial' })}

              <PilihPegawai
                id="folu-pemegang-dana-pegawai"
                label="Pemegang Dana Operasional - pilih dari daftar pegawai"
                daftar={daftarPegawai}
                nama={form.foluPemegangDanaNama}
                nip={form.foluPemegangDanaNip}
                labelKosong="- ketik manual di bawah -"
                onPilih={(g) => setBanyak({ foluPemegangDanaNama: g.nama, foluPemegangDanaNip: nipDenganAwalan(g.nip) || null })}
              />
              {teks('foluPemegangDanaNama', 'Pemegang Dana Operasional - nama', { opsional: true })}
              {teks('foluPemegangDanaNip', 'Pemegang Dana Operasional - NIP', { opsional: true })}

              <PilihPegawai
                id="folu-ppk-pegawai"
                label="Pejabat Pembuat Komitmen FOLU - pilih dari daftar pegawai"
                daftar={daftarPegawai}
                nama={form.foluPpkNama}
                nip={form.foluPpkNip}
                labelKosong={`- Otomatis (ikut PPK: ${form.ppkNama || 'Belum diatur'}) -`}
                otomatis={{ aktif: foluPpkOtomatis, onKembali: () => setBanyak({ foluPpkNama: null, foluPpkNip: null }) }}
                onPilih={(g) => setBanyak({ foluPpkNama: g.nama, foluPpkNip: nipDenganAwalan(g.nip) || null })}
                onKosong={() => setBanyak({ foluPpkNama: null, foluPpkNip: null })}
              />
              {teks('foluPpkNama', 'Pejabat Pembuat Komitmen FOLU - nama', {
                opsional: true,
                placeholder: form.ppkNama ? `Otomatis: ${form.ppkNama}` : undefined,
                hint: 'Kosong = Pejabat Pembuat Komitmen di atas.',
                otomatis: { aktif: foluPpkOtomatis, onKembali: () => setBanyak({ foluPpkNama: null, foluPpkNip: null }) },
              })}
              {teks('foluPpkNip', 'Pejabat Pembuat Komitmen FOLU - NIP', {
                opsional: true,
                placeholder: form.ppkNip ? `Otomatis: ${form.ppkNip}` : undefined,
                otomatis: { aktif: foluPpkOtomatis },
              })}

              <PilihPegawai
                id="folu-koordinator-pegawai"
                label="Koordinator Teknis - pilih dari daftar pegawai"
                daftar={daftarPegawai}
                nama={form.foluKoordinatorNama}
                nip={form.foluKoordinatorNip}
                labelKosong={`- Otomatis (ikut PPK FOLU: ${foluPpkEfektifNama || 'Belum diatur'}) -`}
                otomatis={{ aktif: foluKoordinatorOtomatis, onKembali: () => setBanyak({ foluKoordinatorNama: null, foluKoordinatorNip: null }) }}
                onPilih={(g) => setBanyak({ foluKoordinatorNama: g.nama, foluKoordinatorNip: nipDenganAwalan(g.nip) || null })}
                onKosong={() => setBanyak({ foluKoordinatorNama: null, foluKoordinatorNip: null })}
              />
              {teks('foluKoordinatorNama', 'Koordinator Teknis - nama', {
                opsional: true,
                placeholder: foluPpkEfektifNama ? `Otomatis: ${foluPpkEfektifNama}` : undefined,
                hint: 'Kosong = Pejabat Pembuat Komitmen FOLU.',
                otomatis: { aktif: foluKoordinatorOtomatis, onKembali: () => setBanyak({ foluKoordinatorNama: null, foluKoordinatorNip: null }) },
              })}
              {teks('foluKoordinatorNip', 'Koordinator Teknis - NIP', {
                opsional: true,
                placeholder: foluPpkEfektifNip ? `Otomatis: ${foluPpkEfektifNip}` : undefined,
                otomatis: { aktif: foluKoordinatorOtomatis },
              })}
            </Bagian>
            <Bagian judul="Tempat kedudukan">
              <Field label="Provinsi tempat kedudukan" htmlFor="provinsiKedudukan" error={galat.provinsiKedudukan} mode="wajib">
                {provinsi.length > 0 ? (
                  <Select id="provinsiKedudukan" value={form.provinsiKedudukan} onChange={(e) => set('provinsiKedudukan', e.target.value)}>
                    {!provinsi.includes(form.provinsiKedudukan) ? <option value={form.provinsiKedudukan}>{form.provinsiKedudukan}</option> : null}
                    {provinsi.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </Select>
                ) : (
                  <Input id="provinsiKedudukan" value={form.provinsiKedudukan} onChange={(e) => set('provinsiKedudukan', e.target.value)} />
                )}
              </Field>
              <Field
                label="Kota tempat kedudukan"
                htmlFor="kotaKedudukan"
                error={galat.kotaKedudukan}
                warning={peringatanKotaKedudukan(sbm.data?.data, form.provinsiKedudukan, form.kotaKedudukan)}
                hint="Pilih dari saran sesuai provinsi, atau ketik sendiri."
                mode="wajib"
              >
                <InputKotaKedudukan
                  id="kotaKedudukan"
                  value={form.kotaKedudukan}
                  provinsi={form.provinsiKedudukan}
                  sbm={sbm.data?.data}
                  onChange={(kota) => set('kotaKedudukan', kota)}
                />
              </Field>
            </Bagian>
            <div className="md:hidden">{tombolSimpan()}</div>
          </form>
        <div className="grid gap-6 xl:sticky xl:top-24">
          <ModelAiCard />
          <PemakaianAiCard />
        </div>
      </div>
    </div>
  )
}

export default function PengaturanPage() {
  const data = usePengaturan()
  if (data.data) return <FormPengaturan awal={data.data} />
  return (
    <div>
      <PageHeader title="Pengaturan" />
      {data.isError ? <Alert variant="destructive">{pesanGalat(data.error)}</Alert> : <p className="text-sm text-muted-foreground">Memuat...</p>}
    </div>
  )
}
