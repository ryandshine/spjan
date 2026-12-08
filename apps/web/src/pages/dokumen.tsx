import '../pdf/polyfill-buffer'
import type * as React from 'react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeftIcon, ChevronDownIcon, DownloadIcon, TriangleAlertIcon, UserIcon } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { buatLaporanAwal, idGambarLaporan, susunLaporan, type FotoDokumentasi } from '@spjan/shared'

import { PageHeader } from '@/components/page-header'
import { PdfPreview } from '@/components/pdf-preview'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Select } from '@/components/ui/select'
import { keteranganFoto } from '@/lib/gambar'
import { muatDataUri } from '@/lib/berkas-data-uri'
import { pesanGalat } from '@/lib/format'
import { useParamUrl } from '@/lib/use-param-url'
import { ringkasPeringatan } from '@/lib/periksa'
import { useDaftarBerkas, useHasilSuratTugas, useLaporan } from '@/lib/queries'
import { unduhBlob } from '@/lib/unduh'
import { cn } from '@/lib/utils'
import { siapkanDokumen, type DataDokumen } from '@/pdf/data'
import { daftarkanFont } from '@/pdf/fonts'
import { DOKUMEN_FORMAT } from '@/pdf/format'
import { SpjDocument, type JenisDokumen } from '@/pdf/spj-document'

daftarkanFont(`${window.location.origin}/fonts`)

interface Pilihan {
  kunci: string
  label: string
  jenis: JenisDokumen
  indeks?: number
}

/** Kelompok tombol bersambung (segmented control). */
function Segmen({ children, ...props }: React.ComponentProps<'div'>) {
  return (
    <div role="group" className="inline-flex max-w-full flex-wrap overflow-hidden rounded-md border bg-card" {...props}>
      {children}
    </div>
  )
}

function ItemSegmen({ aktif, className, ...props }: { aktif: boolean } & React.ComponentProps<'button'>) {
  return (
    <button
      type="button"
      aria-pressed={aktif}
      className={cn(
        'inline-flex h-9 items-center gap-1.5 border-r px-3 text-sm transition-colors last:border-r-0 hover:bg-accent focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40',
        aktif ? 'bg-accent font-medium text-foreground' : 'text-muted-foreground',
        className,
      )}
      {...props}
    />
  )
}

const FOTO_KOSONG: FotoDokumentasi[] = []

function buatNamaFileDokumen(d: DataDokumen, terpilih: Pilihan): string {
  const tglMentah = d.st.tanggal || d.st.tanggalSpj
  let tgl = new Date().toISOString().slice(0, 10)
  if (tglMentah) {
    const m = String(tglMentah).match(/\d{4}-\d{2}-\d{2}/)
    if (m) tgl = m[0]
  }

  const nomorSt = (d.st.nomor || 'ST').trim().replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '')

  let namaPersonil = ''
  if (terpilih.indeks !== undefined && d.pelaksana[terpilih.indeks]) {
    const pel = d.pelaksana[terpilih.indeks]
    if (pel?.nama) {
      namaPersonil = pel.nama.trim().replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '')
    }
  }

  let labelDok = 'Dokumen'
  switch (terpilih.jenis) {
    case 'sptb':
      labelDok = 'SPTB'
      break
    case 'spd':
      labelDok = namaPersonil ? `SPD_${namaPersonil}` : 'SPD'
      break
    case 'rincian':
      labelDok = namaPersonil ? `Rincian_Biaya_${namaPersonil}` : 'Rincian_Biaya'
      break
    case 'kuitansi':
      labelDok = namaPersonil ? `Kuitansi_${namaPersonil}` : 'Kuitansi'
      break
    case 'dpr':
      labelDok = namaPersonil ? `DPR_${namaPersonil}` : 'DPR'
      break
    case 'rekap':
      labelDok = 'Rekap_Pembayaran'
      break
    case 'laporan':
      labelDok = 'Laporan_Perjalanan_Dinas'
      break
    case 'semua':
      labelDok = 'Semua_Berkas_SPJ'
      break
  }

  return `${tgl}_${d.format === 'FOLU' ? 'FOLU_' : ''}${labelDok}_${nomorSt}.pdf`
}

export default function DokumenPage() {
  const { id: idParam } = useParams()
  const id = Number(idParam)
  const stIdValid = Number.isInteger(id) && id > 0 ? id : undefined
  const hasil = useHasilSuratTugas(stIdValid)
  const berkasQuery = useDaftarBerkas(stIdValid ?? null)
  const laporanQuery = useLaporan(stIdValid)

  // Hanya foto dokumentasi; gambar bukti biaya (kuitansi, tiket) tidak ikut lembar foto.
  const fotoFiles = useMemo(
    () => (berkasQuery.data ?? []).filter((b) => b.jenis === 'dokumentasi'),
    [berkasQuery.data],
  )
  const [termuat, setTermuat] = useState<{ untuk: typeof fotoFiles; data: FotoDokumentasi[] } | null>(null)
  // Hasil unduhan hanya berlaku untuk daftar berkas yang sama; selain itu dianggap belum siap (turunan, bukan setState di efek).
  const siap = termuat !== null && termuat.untuk === fotoFiles
  const fotoDokumentasi = siap ? termuat.data : FOTO_KOSONG
  const sedangMuatFoto = fotoFiles.length > 0 && !siap

  // Ambil data foto dokumentasi dan ubah ke data URI agar @react-pdf/renderer merender gambar secara mulus
  useEffect(() => {
    if (fotoFiles.length === 0) return

    let batal = false

    ;(async () => {
      try {
        const fotoArray: FotoDokumentasi[] = await Promise.all(
          fotoFiles.map(async (b) => {
            try {
              const res = await fetch(`/api/berkas/${b.id}/isi`, { credentials: 'same-origin' })
              const blob = await res.blob()
              const dataUrl = await new Promise<string>((resolve, reject) => {
                const reader = new FileReader()
                reader.onloadend = () => resolve(reader.result as string)
                reader.onerror = reject
                reader.readAsDataURL(blob)
              })
              return {
                id: b.id,
                namaAsli: b.namaAsli,
                keterangan: keteranganFoto(b),
                mime: b.mime,
                src: dataUrl,
                createdAt: b.createdAt,
              }
            } catch {
              // Fallback ke direct URL bila fetch data URI gagal
              return {
                id: b.id,
                namaAsli: b.namaAsli,
                keterangan: keteranganFoto(b),
                mime: b.mime,
                src: `/api/berkas/${b.id}/isi`,
                createdAt: b.createdAt,
              }
            }
          }),
        )
        if (!batal) setTermuat({ untuk: fotoFiles, data: fotoArray })
      } catch {
        // Abaikan galat konversi gambar
      }
    })()

    return () => {
      batal = true
    }
  }, [fotoFiles])

  const d = useMemo(
    () => (hasil.data ? siapkanDokumen(hasil.data) : null),
    [hasil.data],
  )
  const modelLaporan = useMemo(
    () => (d ? susunLaporan(d.st, d.pengaturan, laporanQuery.data?.isi ?? buatLaporanAwal(), fotoDokumentasi) : null),
    [d, laporanQuery.data, fotoDokumentasi],
  )
  // Gambar yang disisipkan di teks laporan dimuat sebagai data URI sebelum PDF dirender.
  const idGambar = useMemo(() => (modelLaporan ? idGambarLaporan(modelLaporan) : []), [modelLaporan])
  const kunciGambar = idGambar.join(',')
  const [gambarTermuat, setGambarTermuat] = useState<{ kunci: string; data: Record<number, string> } | null>(null)
  useEffect(() => {
    if (idGambar.length === 0) return
    let batal = false
    ;(async () => {
      const data: Record<number, string> = {}
      await Promise.all(
        idGambar.map(async (id) => {
          try {
            data[id] = await muatDataUri(id)
          } catch {
            // Gambar yang gagal dimuat dilewati saat mencetak.
          }
        }),
      )
      if (!batal) setGambarTermuat({ kunci: kunciGambar, data })
    })()
    return () => {
      batal = true
    }
  }, [idGambar, kunciGambar])
  const gambarSiap = idGambar.length === 0 || gambarTermuat?.kunci === kunciGambar
  const gambarLaporan = gambarTermuat?.kunci === kunciGambar ? gambarTermuat.data : undefined
  const { params: paramUrl, ubah: ubahUrl } = useParamUrl()
  const kunci = paramUrl.get('dok') ?? 'sptb'
  const setKunci = (k: string) => ubahUrl({ dok: k === 'sptb' ? null : k })
  const nomorUrl = Number(paramUrl.get('pelaksana'))
  const pelIdx = Number.isInteger(nomorUrl) && nomorUrl > 0 ? nomorUrl - 1 : 0
  const setPelIdx = (i: number) => ubahUrl({ pelaksana: i > 0 ? String(i + 1) : null })
  const blobTerakhir = useRef<Blob | null>(null)

  const pilihan: Pilihan[] = useMemo(() => {
    const opsi = DOKUMEN_FORMAT[d?.format ?? 'APBN']
    const daftar: Pilihan[] = opsi.sptb ? [{ kunci: 'sptb', label: 'SPTB', jenis: 'sptb' }] : []
    if (opsi.rekap) daftar.push({ kunci: 'rekap', label: 'Rekap Pembayaran', jenis: 'rekap' })
    d?.pelaksana.forEach((p, i) => {
      daftar.push({ kunci: `spd:${i}`, label: 'SPD', jenis: 'spd', indeks: i })
      daftar.push({ kunci: `rincian:${i}`, label: 'Rincian', jenis: 'rincian', indeks: i })
      daftar.push({ kunci: `kuitansi:${i}`, label: 'Kuitansi', jenis: 'kuitansi', indeks: i })
      if (opsi.dpr && p.pengeluaranRiil && p.pengeluaranRiil.length > 0) {
        daftar.push({ kunci: `dpr:${i}`, label: 'DPR', jenis: 'dpr', indeks: i })
      }
    })
    daftar.push({ kunci: 'laporan', label: 'Laporan Perjalanan Dinas', jenis: 'laporan' })
    daftar.push({ kunci: 'semua', label: 'Semua dokumen (satu berkas)', jenis: 'semua' })
    return daftar
  }, [d])

  const terpilih = pilihan.find((p) => p.kunci === kunci) ?? pilihan[0]

  const dokumen = useMemo(
    () =>
      d && terpilih && !(terpilih.jenis === 'laporan' && !gambarSiap) ? (
        <SpjDocument d={d} jenis={terpilih.jenis} indeks={terpilih.indeks} laporan={modelLaporan ?? undefined} gambarLaporan={gambarLaporan} />
      ) : null,
    [d, terpilih, modelLaporan, gambarSiap, gambarLaporan],
  )
  const simpanBlob = useCallback((b: Blob) => {
    blobTerakhir.current = b
  }, [])

  function unduh() {
    const blob = blobTerakhir.current
    if (!blob || !d || !terpilih) return
    unduhBlob(blob, buatNamaFileDokumen(d, terpilih))
  }

  if (hasil.isError) return <Alert variant="destructive">{pesanGalat(hasil.error)}</Alert>
  if (!d) return <p className="text-sm text-muted-foreground">Memuat...</p>

  // Pemilih pelaksana hanya muncul bila ada lebih dari satu; satu pelaksana sudah jelas dari isi dokumen.
  const banyakPelaksana = d.pelaksana.length > 1
  const idx = Math.min(pelIdx, Math.max(d.pelaksana.length - 1, 0))
  const umum = pilihan.filter((p) => p.indeks === undefined)
  const jenisPelaksana = pilihan.filter((p) => p.indeks === idx)
  function gantiPelaksana(baru: number) {
    setPelIdx(baru)
    const jenisSekarang = terpilih?.indeks !== undefined ? terpilih.jenis : 'spd'
    const tujuan = pilihan.find((p) => p.indeks === baru && p.jenis === jenisSekarang) ?? pilihan.find((p) => p.indeks === baru && p.jenis === 'spd')
    if (tujuan) setKunci(tujuan.kunci)
  }
  const bermasalah = d.pelaksana.filter((p) => p.peringatan.length > 0)
  return (
    <div>
      <PageHeader
        title="Dokumen"
        rapat
        description={`${d.st.nomor} · Format ${d.format}`}
        actions={
          <>
            <Link to={`/st/${id}`} className={buttonVariants({ variant: 'outline' })}>
              <ArrowLeftIcon className="size-4" /> Kembali ke editor
            </Link>
            <Button onClick={unduh} disabled={sedangMuatFoto}>
              <DownloadIcon /> Unduh PDF
            </Button>
          </>
        }
      />
      {bermasalah.length > 0 ? (
        <Alert variant="warning" className="mb-4 py-2">
          <details>
            <summary className="flex cursor-pointer flex-wrap items-center gap-x-2 gap-y-1">
              <TriangleAlertIcon className="size-4 shrink-0 text-warning-foreground" aria-hidden />
              <span className="font-medium">
                Data belum lengkap: {bermasalah.length} dari {d.pelaksana.length} pelaksana
              </span>
              <span className="text-muted-foreground">Dokumen tetap bisa dibuat, periksa dulu sebelum dicetak.</span>
              <span className="ml-auto inline-flex items-center gap-1 text-xs font-medium text-primary">
                Lihat rincian <ChevronDownIcon className="size-3.5" aria-hidden />
              </span>
            </summary>
            <ul className="mt-2 grid max-h-60 gap-2 overflow-y-auto border-t pt-2">
              {ringkasPeringatan(bermasalah).map((g) => (
                <li key={g.masalah}>
                  <p className="font-medium">
                    {g.masalah} <span className="font-normal text-muted-foreground">({g.nama.length} orang)</span>
                  </p>
                  <p className="text-xs text-muted-foreground">{g.nama.join(', ')}</p>
                </li>
              ))}
            </ul>
          </details>
        </Alert>
      ) : null}
      <div className="grid gap-2">
        <nav className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b pb-2" aria-label="Daftar dokumen">
          <Segmen aria-label="Dokumen umum">
            {umum.map((p) => (
              <ItemSegmen key={p.kunci} aktif={terpilih?.kunci === p.kunci} onClick={() => setKunci(p.kunci)}>
                {p.label}
              </ItemSegmen>
            ))}
          </Segmen>
          {jenisPelaksana.length > 0 ? (
            <>
              <span className="hidden h-6 w-px bg-border sm:block" aria-hidden />
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                {banyakPelaksana ? (
                  <div className="relative w-full sm:w-72">
                    <UserIcon className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
                    <Select
                      aria-label="Pelaksana"
                      className="pl-8"
                      value={idx}
                      onChange={(e) => gantiPelaksana(Number(e.target.value))}
                    >
                      {d.pelaksana.map((p, i) => (
                        <option key={i} value={i}>
                          {p.nama || `Pelaksana ${i + 1}`}
                          {p.peringatan.length > 0 ? ' (data belum lengkap)' : ''}
                        </option>
                      ))}
                    </Select>
                  </div>
                ) : null}
                <Segmen aria-label="Dokumen pelaksana">
                  {jenisPelaksana.map((p) => (
                    <ItemSegmen key={p.kunci} aktif={terpilih?.kunci === p.kunci} onClick={() => setKunci(p.kunci)}>
                      {p.label}
                    </ItemSegmen>
                  ))}
                </Segmen>
                {(d.pelaksana[idx]?.peringatan.length ?? 0) > 0 ? <Badge variant="warning">Data belum lengkap</Badge> : null}
              </div>
            </>
          ) : null}
        </nav>
        <div className="h-[calc(100vh-11.5rem)] min-h-[560px]">
          {(sedangMuatFoto || (terpilih?.jenis === 'laporan' && !gambarSiap)) && !dokumen ? (
            <div className="flex h-full items-center justify-center rounded-lg border bg-card text-sm text-muted-foreground">
              Menyiapkan foto dan gambar untuk dokumen...
            </div>
          ) : dokumen ? (
            <PdfPreview dokumen={dokumen} onSiap={simpanBlob} />
          ) : null}
        </div>
      </div>
    </div>
  )
}
