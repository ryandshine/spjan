import { PlusIcon, Trash2Icon } from 'lucide-react'
import { acuanTarifRab, formatAngka, norm, pelaksanaRabKosong, type GalatRab, type PegawaiDto, type RabForm, type Sbm } from '@spjan/shared'

import { RupiahInput } from '@/components/st/rupiah-input'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { InputTanggal } from '@/components/ui/input-tanggal'
import { Select } from '@/components/ui/select'
import { saranKota } from '@/lib/saran-kota'

export type KunciIsian = keyof GalatRab

/** Isian RAB: pelaksana, tujuan dan tanggal, tarif opsional. Galat hanya tampil untuk isian yang sudah disentuh. */
export function FormRab({
  form,
  onUbah,
  pegawai,
  sbm,
  galat,
  tersentuh,
  onSentuh,
}: {
  form: RabForm
  onUbah: (patch: Partial<RabForm>) => void
  pegawai: PegawaiDto[]
  sbm: Sbm
  galat: GalatRab
  tersentuh: Partial<Record<KunciIsian, boolean>>
  onSentuh: (k: KunciIsian) => void
}) {
  const tampil = (k: KunciIsian) => (tersentuh[k] ? galat[k] : undefined)
  const acuan = acuanTarifRab(form, sbm)
  const barisKosong = form.pelaksana.findIndex((p) => p.nama.trim() === '')
  const provinsi = Object.keys(sbm.uangHarian).sort((a, b) => a.localeCompare(b, 'id'))

  function pilihPegawai(indeks: number, id: string) {
    const g = pegawai.find((x) => x.id === Number(id))
    const baru = g ? { nama: g.nama, nip: g.nip, jabatan: g.jabatan, status: g.status } : pelaksanaRabKosong()
    onUbah({ pelaksana: form.pelaksana.map((p, i) => (i === indeks ? baru : p)) })
  }

  return (
    <div className="grid gap-5">
      <fieldset className="grid gap-3">
        <legend className="mb-1 text-sm font-medium">Pelaksana</legend>
        {form.pelaksana.map((p, i) => {
          const nilai = pegawai.find((g) => g.nip === p.nip && p.nip !== '')?.id ?? ''
          const dipakaiLain = new Set(form.pelaksana.filter((_, j) => j !== i).map((x) => x.nip))
          return (
            <div key={i} className="flex items-end gap-2">
              <Field
                label={`Pelaksana ${i + 1}`}
                htmlFor={`rab-pel-${i}`}
                mode="wajib"
                error={i === barisKosong ? tampil('pelaksana') : undefined}
                className="min-w-0 flex-1"
              >
                <Select id={`rab-pel-${i}`} value={nilai} onChange={(e) => pilihPegawai(i, e.target.value)} onBlur={() => onSentuh('pelaksana')}>
                  <option value="">- pilih pegawai -</option>
                  {pegawai.map((g) => (
                    <option key={g.id} value={g.id} disabled={dipakaiLain.has(g.nip)}>
                      {g.nama}
                    </option>
                  ))}
                </Select>
              </Field>
              {form.pelaksana.length > 1 ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  title={`Hapus pelaksana ${i + 1}`}
                  aria-label={`Hapus pelaksana ${i + 1}`}
                  onClick={() => onUbah({ pelaksana: form.pelaksana.filter((_, j) => j !== i) })}
                >
                  <Trash2Icon className="size-4 text-destructive" aria-hidden />
                </Button>
              ) : null}
            </div>
          )
        })}
        <Button type="button" variant="outline" className="justify-self-start" onClick={() => onUbah({ pelaksana: [...form.pelaksana, pelaksanaRabKosong()] })}>
          <PlusIcon className="size-4" aria-hidden /> Tambah pelaksana
        </Button>
      </fieldset>

      <fieldset className="grid gap-3">
        <legend className="mb-1 text-sm font-medium">Tujuan dan tanggal</legend>
        <Field label="Provinsi tujuan" htmlFor="rab-prov" mode="wajib" error={tampil('provinsiTujuan')}>
          <Select
            id="rab-prov"
            value={norm(form.provinsiTujuan)}
            onChange={(e) => onUbah({ provinsiTujuan: e.target.value, kotaTujuan: '' })}
            onBlur={() => onSentuh('provinsiTujuan')}
          >
            <option value="">- pilih provinsi -</option>
            {provinsi.map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Kota tujuan" htmlFor="rab-kota" mode="wajib" error={tampil('kotaTujuan')}>
          <Input
            id="rab-kota"
            list="rab-list-kota"
            value={form.kotaTujuan}
            onChange={(e) => onUbah({ kotaTujuan: e.target.value })}
            onBlur={() => onSentuh('kotaTujuan')}
          />
          <datalist id="rab-list-kota">
            {saranKota(sbm, form.provinsiTujuan).map((nama) => (
              <option key={nama} value={nama} />
            ))}
          </datalist>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Berangkat" htmlFor="rab-brkt" mode="wajib" error={tampil('berangkat')}>
            <div onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) onSentuh('berangkat') }}>
              <InputTanggal id="rab-brkt" label="Tanggal berangkat" nilai={form.berangkat} onUbah={(iso) => onUbah({ berangkat: iso ?? '' })} />
            </div>
          </Field>
          <Field label="Pulang" htmlFor="rab-plg" mode="wajib" error={tampil('pulang')}>
            <div onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) onSentuh('pulang') }}>
              <InputTanggal id="rab-plg" label="Tanggal pulang" nilai={form.pulang} onUbah={(iso) => onUbah({ pulang: iso ?? '' })} />
            </div>
          </Field>
        </div>
      </fieldset>

      <fieldset className="grid gap-3">
        <legend className="mb-1 text-sm font-medium">Tarif (opsional)</legend>
        <Field
          label="Tiket pergi-pulang per orang"
          htmlFor="rab-tiket"
          mode="otomatis"
          otomatisAktif={form.tarifTiketPp === null}
          onKembaliOtomatis={() => onUbah({ tarifTiketPp: null })}
          hint="Pagu SBM; harga sebenarnya mengikuti bukti pembelian."
        >
          <RupiahInput
            id="rab-tiket"
            awalan
            value={form.tarifTiketPp}
            onChange={(v) => onUbah({ tarifTiketPp: v })}
            placeholder={acuan.paguTiketPp !== null ? formatAngka(acuan.paguTiketPp) : ''}
          />
        </Field>
        <Field
          label="Hotel per malam"
          htmlFor="rab-hotel"
          mode="otomatis"
          otomatisAktif={form.tarifHotel === null}
          onKembaliOtomatis={() => onUbah({ tarifHotel: null })}
          hint="Berlaku untuk semua pelaksana."
        >
          <RupiahInput
            id="rab-hotel"
            awalan
            value={form.tarifHotel}
            onChange={(v) => onUbah({ tarifHotel: v })}
            placeholder={acuan.tarifHotelSbm !== null ? formatAngka(acuan.tarifHotelSbm) : ''}
          />
        </Field>
      </fieldset>
    </div>
  )
}
