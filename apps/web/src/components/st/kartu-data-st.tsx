import { formatSpj, type FormatSpj, type PengaturanPayload, type SumberDana, type SuratTugasPayload } from '@spjan/shared'

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { InputTanggal } from '@/components/ui/input-tanggal'
import { Textarea } from '@/components/ui/textarea'
import { tanggalPanjang } from '@/lib/format'
import type { PetaGalat } from '@/lib/validasi'

const PILIHAN_SUMBER_DANA: ReadonlyArray<{ nilai: SumberDana; label: string }> = [
  { nilai: 'RM', label: 'Rupiah Murni (RM)' },
  { nilai: 'PNBP', label: 'PNBP' },
]

const PILIHAN_FORMAT: ReadonlyArray<{ nilai: FormatSpj; label: string }> = [
  { nilai: 'APBN', label: 'APBN' },
  { nilai: 'FOLU', label: 'FOLU' },
]

const KETERANGAN_FORMAT: Record<FormatSpj, string> = {
  APBN: 'Dokumen: SPTB, SPD, Rincian, Kuitansi, dan DPR bila ada pengeluaran riil.',
  FOLU: 'Dokumen: SPD, Rincian, dan Kuitansi berkop FOLU, ditandatangani Pemegang Dana Operasional (atur di Pengaturan).',
}

/** Isian utama surat tugas dalam dua kartu: identitas surat (nomor, tanggal, catatan) dan anggaran (tahun, sumber dana, kode akun). */
export function KartuDataSt({
  st,
  peta,
  pengaturan,
  onUbah,
  onUbahSumberDana,
  onUbahFormat,
}: {
  st: SuratTugasPayload
  peta: PetaGalat
  pengaturan: PengaturanPayload
  onUbah: (patch: Partial<SuratTugasPayload>) => void
  onUbahSumberDana: (sumberDana: SumberDana) => void
  onUbahFormat: (format: FormatSpj) => void
}) {
  const sumberDanaAktif = st.sumberDana ?? 'RM'
  const format = formatSpj(st)

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Identitas surat</CardTitle>
        </CardHeader>
        <CardContent className="grid items-start gap-4 sm:grid-cols-2">
          <Field label="Nomor surat tugas" htmlFor="st-nomor" className="sm:col-span-2" error={peta.nomor} mode="wajib">
            <Input id="st-nomor" value={st.nomor} onChange={(e) => onUbah({ nomor: e.target.value })} placeholder="ST.226/PPS/PEMPS/PSL.04.02/B/09/2026" />
          </Field>
          <Field label="Tanggal surat tugas" htmlFor="st-tanggal" error={peta.tanggal} hint={tanggalPanjang(st.tanggal) || undefined} mode="wajib">
            <InputTanggal id="st-tanggal" label="Tanggal surat tugas" nilai={st.tanggal} onUbah={(iso) => onUbah({ tanggal: iso ?? '' })} />
          </Field>
          <Field
            label="Tanggal SPJ (tanggal dokumen)"
            htmlFor="st-spj"
            mode="otomatis"
            otomatisAktif={!st.tanggalSpj}
            onKembaliOtomatis={() => onUbah({ tanggalSpj: null })}
            hint={tanggalPanjang(st.tanggalSpj) || 'Otomatis: tanggal saat dokumen dibuat.'}
          >
            <InputTanggal id="st-spj" label="Tanggal SPJ" nilai={st.tanggalSpj} onUbah={(iso) => onUbah({ tanggalSpj: iso })} />
          </Field>
          <Field label="Catatan" htmlFor="st-catatan" className="sm:col-span-2" mode="opsional">
            <Textarea id="st-catatan" rows={2} value={st.catatan} onChange={(e) => onUbah({ catatan: e.target.value })} />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Anggaran</CardTitle>
        </CardHeader>
        <CardContent className="grid items-start gap-4 sm:grid-cols-2">
          <Field
            label="Tahun anggaran"
            htmlFor="st-tahun"
            mode="otomatis"
            otomatisAktif={st.tahunAnggaran == null}
            onKembaliOtomatis={() => onUbah({ tahunAnggaran: null })}
            hint={`Otomatis: ${pengaturan.tahunAnggaran} (dari Pengaturan).`}
          >
            <Input
              id="st-tahun"
              type="number"
              inputMode="numeric"
              value={st.tahunAnggaran ?? ''}
              placeholder={String(pengaturan.tahunAnggaran)}
              onChange={(e) => {
                const isian = e.target.value.trim()
                onUbah({ tahunAnggaran: isian === '' ? null : Number(isian) })
              }}
            />
          </Field>
          <Field
            label="Format SPJ"
            htmlFor="st-format"
            mode="wajib"
            hint={KETERANGAN_FORMAT[format]}
            warning={
              format === 'FOLU' && !pengaturan.foluPemegangDanaNama?.trim()
                ? 'Pemegang Dana Operasional belum diatur di Pengaturan, jadi nama penandatangannya kosong di Rincian dan Kuitansi.'
                : undefined
            }
          >
            <div id="st-format" role="radiogroup" aria-label="Format SPJ" className="flex items-center gap-4 pt-1.5">
              {PILIHAN_FORMAT.map(({ nilai, label }) => (
                <label key={nilai} className="flex cursor-pointer items-center gap-2 text-sm font-medium">
                  <input
                    type="radio"
                    name="formatSpj"
                    value={nilai}
                    checked={format === nilai}
                    onChange={() => onUbahFormat(nilai)}
                    className="size-4 text-primary focus:ring-primary"
                  />
                  {label}
                </label>
              ))}
            </div>
          </Field>
          {format === 'APBN' ? (
            <Field label="Sumber dana (mata anggaran)" htmlFor="st-sumber-dana" mode="wajib" hint="Memilih RM atau PNBP menyesuaikan kode akun otomatis.">
              <div className="flex items-center gap-4 pt-1.5">
                {PILIHAN_SUMBER_DANA.map(({ nilai, label }) => (
                  <label key={nilai} className="flex cursor-pointer items-center gap-2 text-sm font-medium">
                    <input
                      type="radio"
                      name="sumberDana"
                      value={nilai}
                      checked={sumberDanaAktif === nilai}
                      onChange={() => onUbahSumberDana(nilai)}
                      className="size-4 text-primary focus:ring-primary"
                    />
                    {label}
                  </label>
                ))}
              </div>
            </Field>
          ) : null}
          <Field
            label={format === 'FOLU' ? 'Kode akun' : 'Kode akun (mata anggaran)'}
            htmlFor="st-akun"
            className="sm:col-span-2"
            error={peta.kodeAkun}
            mode="wajib"
            hint={format === 'FOLU' ? 'Kode kegiatan FOLU, mis. A.2.2.4.' : undefined}
          >
            <Input id="st-akun" value={st.kodeAkun} onChange={(e) => onUbah({ kodeAkun: e.target.value })} />
          </Field>
          {format === 'FOLU' ? (
            <Field label="Nama akun" htmlFor="st-nama-akun" className="sm:col-span-2" error={peta.namaAkun} mode="opsional" hint="Tercetak di bawah kode akun pada SPD dan Kuitansi.">
              <Input
                id="st-nama-akun"
                value={st.namaAkun ?? ''}
                placeholder={pengaturan.foluNamaAkunDefault ?? undefined}
                onChange={(e) => onUbah({ namaAkun: e.target.value === '' ? null : e.target.value })}
              />
            </Field>
          ) : null}
        </CardContent>
      </Card>
    </>
  )
}
