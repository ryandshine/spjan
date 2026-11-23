import '../pdf/polyfill-buffer'
import { useCallback, useMemo, useState } from 'react'
import { DownloadIcon, TriangleAlertIcon } from 'lucide-react'
import { toast } from 'sonner'
import { galatRabForm, pelaksanaRabKosong, proper, susunRab, type RabForm } from '@spjan/shared'

import { FormRab, type KunciIsian } from '@/components/rab/form-rab'
import { PageHeader } from '@/components/page-header'
import { PdfPreview } from '@/components/pdf-preview'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { pesanGalat, rupiah } from '@/lib/format'
import { usePegawai, usePengaturan, useSbm, useVersiSbm } from '@/lib/queries'
import { unduhBlob } from '@/lib/unduh'
import { useTunda } from '@/lib/use-tunda'
import { daftarkanFont } from '@/pdf/fonts'
import { RabDocument } from '@/pdf/rab'

daftarkanFont(`${window.location.origin}/fonts`)

const NAMA_KUNCI: Record<KunciIsian, string> = {
  pelaksana: 'pelaksana',
  provinsiTujuan: 'provinsi tujuan',
  kotaTujuan: 'kota tujuan',
  berangkat: 'tanggal berangkat',
  pulang: 'tanggal pulang',
}

const slug = (t: string) => t.trim().replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '')

export default function RabPage() {
  const pegawai = usePegawai(true)
  const versi = useVersiSbm()
  const idAktif = versi.data?.find((v) => v.aktif)?.id
  const sbm = useSbm(idAktif)
  const pengaturan = usePengaturan()

  const [ubahan, setUbahan] = useState<Partial<RabForm>>({})
  const [tersentuh, setTersentuh] = useState<Partial<Record<KunciIsian, boolean>>>({})
  const [hasilBlob, setHasilBlob] = useState<{ untuk: unknown; blob: Blob } | null>(null)

  // Kedudukan dari Pengaturan; isian lain dimulai kosong. Hanya perubahan pengguna yang disimpan di `ubahan`.
  // `form` harus stabil antar render (useMemo): objek baru tiap render membuat `useTunda` menjadwalkan ulang tanpa henti.
  const form = useMemo<RabForm>(
    () => ({
      kotaKedudukan: pengaturan.data?.kotaKedudukan || 'Jakarta',
      provinsiKedudukan: pengaturan.data?.provinsiKedudukan || 'D.K.I. JAKARTA',
      provinsiTujuan: '',
      kotaTujuan: '',
      berangkat: '',
      pulang: '',
      pelaksana: [pelaksanaRabKosong()],
      tarifTiketPp: null,
      tarifHotel: null,
      ...ubahan,
    }),
    [pengaturan.data, ubahan],
  )
  const ubah = useCallback((patch: Partial<RabForm>) => setUbahan((u) => ({ ...u, ...patch })), [])
  const sentuh = useCallback((k: KunciIsian) => setTersentuh((t) => (t[k] ? t : { ...t, [k]: true })), [])

  const galat = useMemo(() => galatRabForm(form), [form])
  const kurang = (Object.keys(galat) as KunciIsian[]).map((k) => NAMA_KUNCI[k])
  const formTunda = useTunda(form)
  const rab = useMemo(
    () => (sbm.data && Object.keys(galatRabForm(formTunda)).length === 0 ? susunRab(formTunda, sbm.data.data, sbm.data.versi.dasarHukum) : null),
    [formTunda, sbm.data],
  )
  const dokumen = useMemo(() => (rab ? <RabDocument rab={rab} form={formTunda} /> : null), [rab, formTunda])
  const simpanBlob = useCallback((blob: Blob) => setHasilBlob({ untuk: dokumen, blob }), [dokumen])
  const siapUnduh = dokumen !== null && formTunda === form && hasilBlob?.untuk === dokumen

  function unduh() {
    if (!siapUnduh || !hasilBlob) return
    const tujuan = slug(proper(formTunda.provinsiTujuan))
    const pertama = slug(formTunda.pelaksana[0]?.nama ?? '')
    const nama = `${formTunda.berangkat}_RAB_${tujuan}_${pertama}${formTunda.pelaksana.length > 1 ? '_dkk' : ''}.pdf`
    unduhBlob(hasilBlob.blob, nama)
    toast.success('RAB diunduh')
  }

  const galatData = pegawai.isError ? pegawai.error : versi.isError ? versi.error : sbm.isError ? sbm.error : pengaturan.isError ? pengaturan.error : null
  const memuat = pegawai.isPending || versi.isPending || pengaturan.isPending || (idAktif !== undefined && sbm.isPending)
  const adaPegawai = (pegawai.data?.length ?? 0) > 0

  return (
    <div>
      <PageHeader
        title="RAB Perjalanan Dinas"
        rapat
        description="Rencana anggaran biaya dari SBM. Tidak disimpan di sistem."
        actions={
          <>
            {rab ? <span className="text-sm tabular-nums lg:hidden">Total {rupiah(rab.hasil.total)}</span> : null}
            <Button onClick={unduh} disabled={!siapUnduh}>
              <DownloadIcon /> Unduh PDF
            </Button>
          </>
        }
      />
      {galatData ? (
        <Alert variant="destructive" className="mb-4">
          <p>{pesanGalat(galatData)}</p>
          <Button
            variant="outline"
            className="mt-2"
            onClick={() => {
              void pegawai.refetch()
              void versi.refetch()
              void sbm.refetch()
              void pengaturan.refetch()
            }}
          >
            Coba lagi
          </Button>
        </Alert>
      ) : memuat ? (
        <p className="text-sm text-muted-foreground">Memuat...</p>
      ) : !adaPegawai ? (
        <Alert className="mb-4">Belum ada pegawai aktif. Tambahkan di menu Pegawai.</Alert>
      ) : idAktif === undefined ? (
        <Alert className="mb-4">Belum ada versi SBM aktif. Aktifkan di menu Tabel SBM.</Alert>
      ) : sbm.data ? (
        <div className="grid gap-6 lg:grid-cols-[22rem_minmax(0,1fr)]">
          <aside className="lg:sticky lg:top-4 lg:max-h-[calc(100vh-7rem)] lg:self-start lg:overflow-y-auto lg:px-1">
            <FormRab form={form} onUbah={ubah} pegawai={pegawai.data ?? []} sbm={sbm.data.data} galat={galat} tersentuh={tersentuh} onSentuh={sentuh} />
          </aside>
          <section className="grid min-w-0 content-start gap-3">
            {rab && rab.peringatan.length > 0 ? (
              <Alert variant="warning" className="py-2">
                <p className="flex items-center gap-2 font-medium">
                  <TriangleAlertIcon className="size-4 shrink-0 text-warning-foreground" aria-hidden />
                  Periksa dulu sebelum dicetak
                </p>
                <ul className="mt-1 list-disc pl-5 text-sm">
                  {rab.peringatan.map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                </ul>
              </Alert>
            ) : null}
            <div className="h-[calc(100vh-11.5rem)] min-h-[560px]">
              {dokumen ? (
                <PdfPreview dokumen={dokumen} onSiap={simpanBlob} />
              ) : (
                <div className="flex h-full items-center justify-center rounded-lg border bg-card p-6 text-center text-sm text-muted-foreground">
                  <p>Isi pelaksana, tujuan, dan tanggal untuk melihat RAB.{kurang.length > 0 ? ` Belum terisi: ${kurang.join(', ')}.` : ''}</p>
                </div>
              )}
            </div>
          </section>
        </div>
      ) : null}
    </div>
  )
}
