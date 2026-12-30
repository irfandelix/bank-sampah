# DESIGN.md

## Visual World: Eco Civic Modern
Calm, modern public-service ledger crafted for high readability on both outdoor mobile screens and desktop administrative desks.

## Mode
- **Primary mode:** Operate (task-oriented weighing, approvals, accounting, receipt printing)

## Palette Tokens
- Page canvas: `#f3f5f4`
- Card surface: `#ffffff`
- Recessed surface: `#f7f9f8`
- Hairline border: `#e1e5e3`
- Primary ink: `#0a0a0a`
- Heading ink: `#1a3d4a`
- Muted ink: `#4b5563`
- Placeholder ink: `#5b6472`
- Civic primary action: `#0f766e` (hover `#0d645d`)
- Hero gradient (single focal card): `linear-gradient(135deg, #1a3d4a 0%, #2d5a4f 100%)`
- Text selection: `#cceae4` on `#0d3b38`

## Typography & Data
- Font: `Inter` (`--font-inter`), `tabular-nums` on every Rupiah, kg, date, and account number.
- Headings: `text-wrap: balance`, `h1` tracking `-0.02em`.
- Labels keep 80/20 wording calm: hero uses `Saldo Tabungan Aktif`, price tables use `Harga Acuan` and `Terima Bersih`, while full 80/20 transparency lives in detail rows, receipts, and footnotes.

## Icons & Controls
- Icons: `lucide-react` (shadcn/ui standard set), `aria-hidden` when decorative.
- Elevation declared once (hairline border, no ghost shadows under borders).
- Minimum touch target `44px` on interactive controls; visible focus ring (`2px solid #0f766e`).
- Honors `prefers-reduced-motion: reduce`.

## Print / PDF Rules
- `@page { size: A4; margin: 12mm; }`
- `break-inside: avoid` on cards, receipts, footers, and table rows.
- Full-width layout on print (`.print-receipt` expands to 100% width with no duplicate inner header/footer).
- `thead` repeats across pages; `tfoot` stays attached.
