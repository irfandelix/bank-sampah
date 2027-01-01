import * as XLSX from "xlsx";

export const EXPECTED_NASABAH_HEADERS = ["nama", "no_hp", "unit_daftar"] as const;

export interface ParsedNasabahRow {
  nama: string;
  noHp?: string;
  unitDaftar?: string;
}

export type NasabahParseResult =
  | { ok: true; rows: ParsedNasabahRow[] }
  | { ok: false; message: string };

export function normalizeName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}

export function normalizePhone(raw?: string): string {
  if (!raw) return "";
  const digits = raw.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("62")) return "0" + digits.slice(2);
  if (digits.startsWith("8")) return "0" + digits;
  return digits;
}

export function buildMergeKey(nama: string, noHp?: string): string | null {
  const n = normalizeName(nama);
  const p = normalizePhone(noHp);
  if (!n || !p) return null;
  return `${n}|${p}`;
}

export function validateNasabahMatrix(rawRows: unknown[][]): NasabahParseResult {
  if (!rawRows || rawRows.length === 0) {
    return { ok: false, message: "File kosong. Unduh template Excel terlebih dahulu." };
  }

  const headerRaw = (rawRows[0] ?? []).map((cell) => String(cell ?? "").trim());
  while (headerRaw.length > 0 && headerRaw[headerRaw.length - 1] === "") {
    headerRaw.pop();
  }
  const headerNorm = headerRaw.map((h) => h.toLowerCase());

  const exactMatch =
    headerNorm.length === EXPECTED_NASABAH_HEADERS.length &&
    EXPECTED_NASABAH_HEADERS.every((h, idx) => headerNorm[idx] === h);

  if (!exactMatch) {
    const found = headerRaw.length > 0 ? headerRaw.join(", ") : "(kosong)";
    return {
      ok: false,
      message: `Format kolom tidak sesuai. Wajib persis 3 kolom berurutan: nama, no_hp, unit_daftar (tanpa menambah/mengubah/menghapus kolom). Ditemukan: ${found}`,
    };
  }

  const parsed: ParsedNasabahRow[] = [];
  for (let r = 1; r < rawRows.length; r++) {
    const row = (rawRows[r] ?? []).map((cell) => String(cell ?? "").trim());
    if (row.every((c) => c === "")) continue;

    if (row.slice(3).some((c) => c !== "")) {
      return {
        ok: false,
        message: `Baris ${r + 1} memiliki data di kolom tambahan (di luar nama, no_hp, unit_daftar). Hapus kolom tambahan lalu upload ulang.`,
      };
    }

    const nama = row[0] ?? "";
    const noHp = row[1] ?? "";
    const unitDaftar = row[2] ?? "";

    if (!nama) {
      return { ok: false, message: `Baris ${r + 1}: kolom "nama" wajib diisi.` };
    }

    parsed.push({
      nama,
      noHp: noHp || undefined,
      unitDaftar: unitDaftar || undefined,
    });
  }

  if (parsed.length === 0) {
    return { ok: false, message: "Tidak ada baris data nasabah di bawah header." };
  }
  return { ok: true, rows: parsed };
}

export function downloadNasabahTemplateExcel(): void {
  const data = [
    ["nama", "no_hp", "unit_daftar"],
    ["Contoh Nama Pegawai", "081234567890", "DLH Sragen"],
    ["Unit Contoh", "", "BS Masaran"],
  ];
  const ws = XLSX.utils.aoa_to_sheet(data);
  ws["!cols"] = [{ wch: 28 }, { wch: 18 }, { wch: 22 }];
  for (let r = 1; r < data.length; r++) {
    const addr = XLSX.utils.encode_cell({ r, c: 1 });
    if (ws[addr]) ws[addr].t = "s";
  }
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Nasabah");
  XLSX.writeFile(wb, "template-nasabah-dlh.xlsx");
}

export async function parseNasabahExcelFile(file: File): Promise<NasabahParseResult> {
  if (!/\.(xlsx|xls|csv)$/i.test(file.name)) {
    return { ok: false, message: "Gunakan file Excel (.xlsx / .xls) sesuai template." };
  }
  try {
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: "array", raw: false });
    const firstSheetName = wb.SheetNames[0];
    if (!firstSheetName) {
      return { ok: false, message: "File Excel tidak memiliki sheet." };
    }
    const ws = wb.Sheets[firstSheetName];
    const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, {
      header: 1,
      defval: "",
      blankrows: false,
    });
    return validateNasabahMatrix(rows);
  } catch {
    return { ok: false, message: "File tidak dapat dibaca. Pastikan file berupa .xlsx yang valid." };
  }
}
