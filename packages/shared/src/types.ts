export const STATUS_KODE = [
  "PEJABAT_NEGARA_WAMEN",
  "ESELON_I",
  "ESELON_II",
  "ESELON_III_GOL_IV",
  "ESELON_IV_GOL_III_II_I",
] as const;
export type StatusKode = (typeof STATUS_KODE)[number];

export const STATUS_LABEL: Record<StatusKode, string> = {
  PEJABAT_NEGARA_WAMEN: "Pejabat Negara/Wakil Menteri",
  ESELON_I: "Pejabat Eselon I",
  ESELON_II: "Pejabat Eselon II",
  ESELON_III_GOL_IV: "Eselon III/Golongan IV",
  ESELON_IV_GOL_III_II_I: "Eselon IV/Golongan III/II/I",
};

export const JENIS_BIAYA = [
  "TIKET_PERGI",
  "TIKET_KEMBALI",
  "TIKET_KERETA",
  "TIKET_KAPAL",
  "TAKSI_KEDUDUKAN",
  "TRANSPORT_DARAT",
  "TRANSPORT_JAKARTA_SEKITAR",
  "TRANSPORT_KEGIATAN_PP",
  "BBM_KENDARAAN",
  "TOL_ETOLL",
  "TAKSI_TERMINAL",
  "SEWA_RODA4",
  "SEWA_RODA6",
  "SEWA_BUS_BESAR",
  "AIRPORT_TAX_BAGASI",
  "KERETA_BUS_LAIN",
  "LAINNYA",
  "PENGINAPAN_LAIN",
  "UANG_HARIAN_LAIN",
] as const;
export type JenisBiaya = (typeof JENIS_BIAYA)[number];

export const JENIS_LABEL: Record<JenisBiaya, string> = {
  TIKET_PERGI: "Tiket pesawat pergi",
  TIKET_KEMBALI: "Tiket pesawat kembali",
  TIKET_KERETA: "Tiket kereta api",
  TIKET_KAPAL: "Tiket kapal laut",
  TAKSI_KEDUDUKAN: "Taksi dari tempat kedudukan - bandara",
  TRANSPORT_DARAT: "Transport darat ibukota ke kab/kota",
  TRANSPORT_JAKARTA_SEKITAR: "Transport Jakarta ke kota sekitar",
  TRANSPORT_KEGIATAN_PP: "Transport kegiatan dalam kab/kota PP",
  BBM_KENDARAAN: "BBM kendaraan (PP)",
  TOL_ETOLL: "E-Toll (PP)",
  TAKSI_TERMINAL: "Taksi/transport dari-ke bandara/terminal",
  SEWA_RODA4: "Sewa kendaraan roda 4 per hari",
  SEWA_RODA6: "Sewa kendaraan roda 6/bus sedang per hari",
  SEWA_BUS_BESAR: "Sewa kendaraan bus besar per hari",
  AIRPORT_TAX_BAGASI: "Airport tax / bagasi / retribusi",
  KERETA_BUS_LAIN: "Kereta api / bus / lainnya",
  LAINNYA: "Rincian bebas (ketik sendiri)",
  PENGINAPAN_LAIN: "Biaya penginapan lainnya",
  UANG_HARIAN_LAIN: "Uang harian lainnya",
};

export type KelasTiket = "Bisnis" | "Ekonomi";

export interface StatusKonfigurasi {
  /** 1..4 = kolom tarif hotel pada tabel SBM Penginapan */
  kolomHotel: 1 | 2 | 3 | 4;
  /** 0 = tidak berhak; 1..3 = baris tabel SBM Uang Representasi */
  barisRepresentasi: 0 | 1 | 2 | 3;
  kelasTiket: KelasTiket;
}

/** Semua kunci provinsi/kota memakai huruf besar (lihat norm()). */
export interface Sbm {
  tahunAnggaran: number;
  uangHarian: Record<string, { luarKota: number; dalamKota8Jam: number; diklat: number }>;
  representasi: Array<{ uraian: string; luarKota: number; dalamKota: number }>;
  penginapan: Record<string, [number, number, number, number]>;
  terminal: Record<string, number>;
  tiketPp: Array<{ asal: string; tujuan: string; bisnis: number; ekonomi: number }>;
  transportIbukota: Array<{ provinsi: string; ibukota: string; kabKota: string; besaran: number }>;
  transportJakarta: Array<{ kabKota: string; besaran: number }>;
  transportKegiatanPp: number;
  /** Uang harian rapat/pertemuan di luar kantor paket fullboard per orang per hari (Lampiran 31.2) */
  uangHarianFullboard: number;
  sewaKendaraan: Record<string, { roda4: number; roda6BusSedang: number; busBesar: number }>;
  statusKonfigurasi: Record<StatusKode, StatusKonfigurasi>;
}

export interface HotelTambahan {
  nama: string;
  tarif: number;
  /** Malam (YYYY-MM-DD) di tempat ini */
  tanggal: string[];
  /** Asal kartu; kosong dianggap manual. */
  sumber?: "manual" | "kuitansi";
  /** Kartu dari kuitansi yang sudah diubah pengguna. */
  diubah?: boolean;
  berkasId?: number | null;
  /** Jumlah malam tertulis di kuitansi, untuk mendeteksi tanggal yang bentrok. */
  malamKuitansi?: number | null;
}

export interface EtapeInput {
  provinsi: string;
  kota: string;
  /** Kabupaten yang dikunjungi; hanya untuk narasi dokumen, tidak memengaruhi hitungan. */
  kabupaten?: string[];
  kegiatan: string;
  /** YYYY-MM-DD */
  berangkat: string;
  /** YYYY-MM-DD */
  pulang: string;
  malamOverride?: number | null;
  hotelNama?: string | null;
  hotelTarif?: number | null;
  dinasJabatan?: boolean;
  /** Daftar tanggal (YYYY-MM-DD) pelaksanaan paket rapat/pertemuan fullboard */
  fullboardDates?: string[];
  /** Menginap tanpa fasilitas hotel: berhak 30% dari tarif SBM (PMK 113/PMK.05/2012) dan masuk ke DPR */
  hotel30Persen?: boolean | null;
  /** Daftar tanggal (YYYY-MM-DD) menginap tanpa fasilitas hotel (30% tarif SBM) */
  hotel30Dates?: string[];
  /** Daftar tanggal (YYYY-MM-DD) malam yang penginapannya ditanggung pihak lain (tidak dibebankan ke SPJ) */
  hotelPihakLainDates?: string[];
  /** Tempat menginap lain pada tujuan ini; hotel utama mencakup malam yang tidak dipilih di sini. */
  hotelTambahan?: HotelTambahan[];
  /** true = semua penginapan ada di hotelTambahan, bertanggal; malam tanpa kartu tidak dibayar. false = bentuk lama: hotelNama mengambil sisa malam. */
  hotelPerKartu?: boolean;
  /** Perjalanan dinas dalam kota / Jabodetabek lebih dari 8 jam (menggunakan tarif uang harian dalam kota) */
  dalamKota8Jam?: boolean | null;
  /** Daftar tanggal (YYYY-MM-DD) di mana uang harian / lumpsum tidak dibebankan ke SPJ (ditanggung pihak lain / panitia) */
  tanpaUangHarianDates?: string[];
  /** Daftar tanggal (YYYY-MM-DD) di mana uang harian dibayarkan 60% (mis. transpor lokal riil / tugas multi-lokasi / tugas singkat SBM) */
  uangHarian60Dates?: string[];
  /** Tarif uang harian per hari yang diisi manual; kosong = tarif SBM. Melebihi SBM hanya diberi peringatan. */
  uangHarianTarif?: number | null;
  /** Tarif uang harian lain untuk tanggal tertentu; tanggal lain memakai uangHarianTarif (atau SBM). Kartu pertama yang memuat tanggal menang. */
  uangHarianTarifLain?: { tarif: number; tanggal: string[] }[];
}

export type ArahTaksi = "pergi" | "pulang" | "pp";

export interface BiayaInput {
  /** Arah taksi tempat kedudukan; kosong (data lama): jumlah 2 atau lebih berarti pulang-pergi. */
  arah?: ArahTaksi | null;
  jenis: JenisBiaya;
  /** Provinsi untuk pagu (transport darat, terminal, sewa kendaraan). */
  provinsi?: string | null;
  /** Kosong = uraian otomatis. Untuk TRANSPORT_DARAT/JAKARTA_SEKITAR berisi nama kab/kota persis seperti PMK. */
  uraian?: string | null;
  qty?: number | null;
  satuan?: string | null;
  tarif: number;
  keterangan?: string | null;
  /** Indeks etape (0-based) untuk TIKET_PERGI / TIKET_KEMBALI. Default: TIKET_PERGI = 0, TIKET_KEMBALI = etape terakhir. */
  etapeIndex?: number | null;
  /** Ditandai sebagai pengeluaran riil tanpa kuitansi resmi (masuk ke Daftar Pengeluaran Riil Lampiran IX PMK 113). */
  pengeluaranRiil?: boolean | null;
}

export interface PelaksanaInput {
  nama: string;
  nip: string;
  jabatan: string;
  status: StatusKode | null;
  noSpd?: string | null;
  /** YYYY-MM-DD */
  tanggalSpd?: string | null;
  nomorBukti?: string | null;
  namaBank?: string | null;
  noRekening?: string | null;
  /** Kedudukan pelaksana; kosong = pakai kedudukan di SpjInput. */
  kotaKedudukan?: string | null;
  provinsiKedudukan?: string | null;
  etape: EtapeInput[];
  biaya: BiayaInput[];
}

export interface SpjInput {
  nomorSt: string;
  /** YYYY-MM-DD */
  tanggalSt: string;
  /** YYYY-MM-DD */
  tanggalSpj?: string | null;
  kotaKedudukan: string;
  /** Kunci provinsi tempat kedudukan, untuk pagu taksi dari kedudukan. */
  provinsiKedudukan: string;
  pelaksana: PelaksanaInput[];
}

export type KodePeringatan =
  | "DATA_BELUM_LENGKAP"
  | "TANGGAL_SALAH"
  | "STATUS_PEGAWAI_KOSONG"
  | "NIP_KOSONG"
  | "NO_SPD_KOSONG"
  | "TARIF_HOTEL_KOSONG"
  | "HOTEL_MELEBIHI_BATAS"
  | "TIKET_KOTA_SAMA"
  | "MALAM_BERLEBIH"
  | "MALAM_BELUM_TERISI"
  | "TUJUAN_KOSONG"
  | "UANG_HARIAN_MELEBIHI_SBM";

export interface Peringatan {
  kode: KodePeringatan;
  pesan: string;
  /** Indeks etape (0-based) bila peringatan terkait satu etape. */
  etape?: number;
}

export interface BarisBiaya {
  uraian: string;
  /** Hanya terisi bila qty > 1 (ditampilkan "n satuan @ tarif"). */
  qty: number | null;
  satuan: string | null;
  tarif: number | null;
  jumlah: number;
  keterangan: string;
  /** Catatan pagu PMK (informasi saja). */
  catatan?: string;
}

export interface PelaksanaHasil {
  nama: string;
  nip: string;
  jabatan: string;
  status: StatusKode | null;
  noSpd: string;
  tanggalSpd: string | null;
  nomorBukti: string;
  namaBank: string;
  noRekening: string;
  teksTanggalSpd: string;
  /** Kota kedudukan yang dipakai menghitung pelaksana ini (kedudukan sendiri atau dari Pengaturan). */
  kotaKedudukan: string;
  rute: string;
  transport: BarisBiaya[];
  uangHarian: BarisBiaya[];
  representasi: BarisBiaya[];
  penginapan: BarisBiaya[];
  pengeluaranRiil: BarisBiaya[];
  totalTransport: number;
  totalUangHarian: number;
  totalRepresentasi: number;
  totalPenginapan: number;
  totalPengeluaranRiil: number;
  terbilangPengeluaranRiil: string;
  total: number;
  terbilang: string;
  uraianSptb: string;
  /** Kegiatan tiap tujuan beserta lama dan tanggalnya ("... selama 7 (tujuh) hari pada tanggal ..."), tanpa kalimat pembuka/penutup. */
  uraianKegiatan: string;
  peringatan: Peringatan[];
  /** Catatan informatif tingkat pelaksana (kelas tiket, pagu tiket, hak representasi). */
  catatan: string[];
}

export interface SpjHasil {
  pelaksana: PelaksanaHasil[];
  total: number;
  terbilang: string;
  teksTanggalSt: string;
  teksTanggalSpj: string;
}

export type ModeNomorSt = "srikandi" | "manual";

export interface NaskahStPelaksanaItem {
  id?: number;
  pegawaiId?: number | null;
  nama: string;
  nip: string;
  jabatan: string;
}

export interface NaskahStDto {
  id: number;
  nomor: string;
  modeNomor: ModeNomorSt;
  tanggal: string | null;
  tempatNaskah: string;
  maksudTugas: string;
  lokasiTugas: string;
  tanggalMulai: string;
  tanggalSelesai: string;
  lamaHari: number;
  dasarHukum: string[];
  dasarSpesifik: string;
  pelaporanHari: number;
  pembebananAnggaran: string;
  penandatanganJabatan: string;
  penandatanganNama: string;
  penandatanganNip: string;
  tembusan: string[];
  spjId: number | null;
  dibuatOleh: number | null;
  dibuatOlehNama?: string | null;
  pelaksana: NaskahStPelaksanaItem[];
  createdAt: string;
  updatedAt: string;
}

export interface NaskahStRingkasDto {
  id: number;
  nomor: string;
  modeNomor: ModeNomorSt;
  tanggal: string | null;
  maksudTugas: string;
  lokasiTugas: string;
  tanggalMulai: string;
  tanggalSelesai: string;
  lamaHari: number;
  jumlahPelaksana: number;
  spjId: number | null;
  dibuatOleh: number | null;
  dibuatOlehNama?: string | null;
  createdAt: string;
  updatedAt: string;
}

