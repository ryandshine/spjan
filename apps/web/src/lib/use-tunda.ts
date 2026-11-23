import { useEffect, useState } from 'react'

/** Nilai yang menyusul `nilai` setelah `ms` milidetik tanpa perubahan (mengurangi render ulang PDF saat mengetik). */
export function useTunda<T>(nilai: T, ms = 400): T {
  const [tunda, setTunda] = useState(nilai)
  useEffect(() => {
    const t = window.setTimeout(() => setTunda(nilai), ms)
    return () => window.clearTimeout(t)
  }, [nilai, ms])
  return tunda
}
