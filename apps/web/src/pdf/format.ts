/** Dokumen per format SPJ. FOLU tidak memakai SPTB dan DPR (tidak ada di templat FOLU). */
export const DOKUMEN_FORMAT = {
  APBN: { sptb: true, dpr: true },
  FOLU: { sptb: false, dpr: false },
} as const
