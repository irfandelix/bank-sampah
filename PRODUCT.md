# PRODUCT.md

## Identity
- **Product:** Bank Sampah DLH Sragen (Digital Passbook & Operations Portal)
- **Institution:** Dinas Lingkungan Hidup Kabupaten Sragen
- **Unit Scope:** `dlh-sragen` (schema prepared for multi-unit expansion across Kabupaten Sragen)
- **Stage:** Interactive Next.js prototype (`localStorage` mock data). Production target: Vercel (`.vercel.app`) + Firebase (Auth & Firestore via Admin SDK).

## Users & Roles (MVP)
1. **Bendahara (`bendahara`):** Manages accounts (no public self-signup), updates weekly waste prices, approves/processes full cash withdrawals (balance resets to Rp 0), records adjustment journals, manages pengelola cashbook & collector sales (`JUAL`), prints complete kg recaps, sends WhatsApp summaries, and reads audit logs.
2. **Petugas (`petugas`):** Records mobile-first waste deposits for `aktif` nasabah only. Input in decimal kg (stored as integer grams). Read-only session history (append-only, no edit/delete).
3. **Nasabah (`nasabah`):** Views active balance, monthly weight & savings growth chart, locked transaction history, Friday carry-forward price schedule, requests full cash withdrawal, and prints/saves PDF receipts (1 month or 1 week).

## Core Domain Rules
- **Revenue split:** 80% goes to nasabah savings, 20% goes to operational management fund (`Dana Pengelolaan`). Exact calculation per line item; full-Rupiah rounding (`Math.round`) happens **only** at the final transaction total.
- **Price snapshot:** Transactions store `hargaPerKgSaatTransaksi` and `namaSaatTransaksi`. Historical transactions never recalculate when master prices change.
- **Friday carry-forward:** Weekly reference labels use `Minggu X (update per tanggal dd/mm/yyyy)` counted per month anchored on Friday. Weeks without an update inherit the last set price.
- **Account numbers:** Placeholder format `172026001` isolated in `src/lib/account-number.ts` pending final confirmation.
- **Account status:** `aktif`, `nonaktif`, `arsip` (archiving requires zero balance).
- **Withdrawal:** Cash only, requires bendahara approval, always withdraws full balance down to Rp 0 (two entry points: nasabah request or direct bendahara entry).
- **Session timeout:** Short idle timeout configured in `src/lib/config.ts` (15 minutes for staff, 30 minutes for nasabah).
- **Waste categories:** 15 `Rp/KG` categories seeded from `1. Edit Fix Per 21 BS 2025 (20 Feb 2026).xlsb` (temporary pending revision).
