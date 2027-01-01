"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";

export function AccountQrCode({ value, label }: { value: string; label?: string }) {
  const [dataUrl, setDataUrl] = useState("");

  useEffect(() => {
    let active = true;
    if (!value) return;
    QRCode.toDataURL(value, {
      width: 220,
      margin: 2,
      color: { dark: "#1f3318", light: "#ffffff" },
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl("");
      });
    return () => {
      active = false;
    };
  }, [value]);

  if (!dataUrl) {
    return (
      <div className="w-[180px] h-[180px] rounded-xl bg-white border border-[#e1e7db] flex items-center justify-center text-xs text-[#525e4c]">
        Membuat QR...
      </div>
    );
  }

  return (
    <img
      src={dataUrl}
      alt={label ?? `QR Code rekening ${value}`}
      width={180}
      height={180}
      className="w-[180px] h-[180px] rounded-xl border border-[#e1e7db] bg-white"
    />
  );
}
