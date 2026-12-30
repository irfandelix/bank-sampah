// shortcut: format nomor rekening masih menunggu konfirmasi akhir, ganti di satu file ini saat sudah final.
export function generateAccountNumber(year: number, sequence: number): string {
  const padded = String(sequence).padStart(3, "0");
  return `17${year}${padded}`;
}

export function nextAccountSequence(existingNumbers: (string | undefined)[], year: number): number {
  const prefix = `17${year}`;
  let max = 0;
  for (const num of existingNumbers) {
    if (!num || !num.startsWith(prefix)) continue;
    const seq = Number.parseInt(num.slice(prefix.length), 10);
    if (Number.isFinite(seq) && seq > max) max = seq;
  }
  return max + 1;
}
