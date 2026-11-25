import { Text, View } from '@react-pdf/renderer'

import { nipCetak, type Penandatangan } from '../data'

/** Blok tanda tangan: jabatan di atas, ruang tanda tangan, lalu nama dan NIP. */
export function Ttd({ jabatan, orang, ruang = 40, tebal = false }: { jabatan: string[]; orang: Penandatangan; ruang?: number; tebal?: boolean }) {
  const gaya = tebal ? { fontWeight: 700 } : {}
  return (
    <View>
      {jabatan.map((j, i) => (
        <Text key={i}>{j}</Text>
      ))}
      <View style={{ height: ruang }} />
      <Text style={gaya}>{orang.nama || ' '}</Text>
      <Text style={gaya}>{orang.nip ? nipCetak(orang.nip) : ' '}</Text>
    </View>
  )
}
