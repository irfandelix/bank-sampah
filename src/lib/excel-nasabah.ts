import * as XLSX from "xlsx";
import type { NasabahType } from "./types";

export const EXPECTED_NASABAH_HEADERS = ["nama", "tipe", "no_hp"] as const;

export interface ParsedNasabahRow {
  nama: string;
  tipeNasabah: NasabahType;
  noHp?: string;
}

export type NasabahParseResult =
  | { ok: true; rows: ParsedNasabahRow[] }
  | { ok: false; message: string };

export function validateNasabahMatrix(rawRows: unknown[][]): NasabahParseResult {
  if (!rawRows || rawRows.length === 0) {
    return { ok: false, message: "File kosong. Unduh template Excel terlebih dahulu." };
  }

  const headerRaw = (rawRows[0] ?? []).map((cell) => String(cell ?? "").trim());
  // Trim trailing completely empty header cells? No: reject ANY extra non-empty header cell,
  // and check exact length after trimming trailing blanks that Excel sometimes leaves.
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
      message: `Format kolom tidak sesuai. Wajib persis 3 kolom berurutan: nama, tipe, no_hp (tanpa menambah/mengubah/menghapus kolom). Ditemukan: ${found}`,
    };
  }

  const parsed: ParsedNasabahRow[] = [];
  for (let r = 1; r < rawRows.length; r++) {
    const row = (rawRows[r] ?? []).map((cell) => String(cell ?? "").trim());
    const isAllEmpty = row.every((c) => c === "");
    if (isAllEmpty) continue;

    // Tolak jika ada data di kolom ke-4 dst.
    const extraNonEmpty = row.slice(3).some((c) => c !== "");
    if (extraNonEmpty) {
      return {
        ok: false,
        message: `Baris ${r + 1} memiliki data di kolom tambahan (di luar nama, tipe, no_hp). Hapus kolom tambahan lalu upload ulang.`,
      };
    }

    const nama = row[0] ?? "";
    const tipeRaw = (row[1] ?? "").toLowerCase();
    const noHpRaw = row[2] ?? "";

    if (!nama) {
      return { ok: false, message: `Baris ${r + 1}: kolom "nama" wajib diisi.` };
    }
    if (tipeRaw !== "" && tipeRaw !== "perorangan" && tipeRaw !== "unit") {
      return {
        ok: false,
        message: `Baris ${r + 1}: kolom "tipe" harus berisi "perorangan", "unit", atau dikosongkan. Ditemukan: "${row[1]}".`,
      };
    }

    parsed.push({
      nama,
      tipeNasabah: tipeRaw === "unit" ? "unit" : "perorangan",
      noHp: noHpRaw || undefined,
    });
  }

  if (parsed.length === 0) {
    return { ok: false, message: "Tidak ada baris data nasabah di bawah header." };
  }
  return { ok: true, rows: parsed };
}

export function downloadNasabahTemplateExcel(): void {
  const data = [
    ["nama", "tipe", "no_hp"],
    ["Contoh Nama Pegawai", "perorangan", "081234567890"],
    ["Unit Contoh", "unit", ""],
  ];
  const ws = XLSX.utils.aoa_to_sheet(data);
  ws["!cols"] = [{ wch: 28 }, { wch: 16 }, { wch: 18 }];
  // Format kolom no_hp sebagai teks agar angka 0 di depan tidak hilang di Excel
  for (let r = 1; r < data.length; r++) {
    const addr = XLSX.utils.encode_cell({ r, c: 2 });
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
