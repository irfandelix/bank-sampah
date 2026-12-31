// Format nomor rekening: 17 + kodeUnit (2 digit) + nomorUrut (4 digit), tanpa tanda hubung.
// Contoh: 17010001 (DLH Pusat / 01), 17020001 (Unit 02), 17030001 (Unit 03).
export function formatUnitCode(num: number): string {
  return String(num).padStart(2, "0");
}

export function generateAccountNumber(unitCode: string, sequence: number): string {
  const code = unitCode.padStart(2, "0").slice(-2);
  const padded = String(sequence).padStart(4, "0");
  return `17${code}${padded}`;
}

export function nextAccountSequence(existingNumbers: (string | undefined)[], unitCode: string): number {
  const prefix = `17${unitCode.padStart(2, "0").slice(-2)}`;
  let max = 0;
  for (const num of existingNumbers) {
    if (!num || !num.startsWith(prefix)) continue;
    const seq = Number.parseInt(num.slice(prefix.length), 10);
    if (Number.isFinite(seq) && seq > max) max = seq;
  }
  return max + 1;
}
