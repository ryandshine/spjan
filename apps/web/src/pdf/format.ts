/** Dokumen per format SPJ. FOLU tidak memakai SPTB dan DPR, tetapi memakai Rekap Pembayaran. */
export const DOKUMEN_FORMAT = {
  APBN: { sptb: true, dpr: true, rekap: false },
  FOLU: { sptb: false, dpr: false, rekap: true },
} as const
