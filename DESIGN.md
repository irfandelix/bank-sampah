# DESIGN.md

## Visual World: Fresh Leaf Minimalist
Clean, calm environmental ledger combining crisp white surfaces, olive-leaf accents, and generous spacing for both mobile and desktop use.

## Mode
- **Primary mode:** Operate (task-oriented weighing, approvals, accounting, receipt printing)

## Palette Tokens
- Page canvas: `#f6f8f4`
- Card surface: `#ffffff`
- Recessed / soft surface: `#f1f5ec`
- Soft accent tint (icon circles, active tabs): `#ecf3e5`
- Hairline border: `#e1e7db`
- Primary ink: `#171d14`
- Heading ink: `#1f3318`
- Muted ink: `#525e4c`
- Placeholder ink: `#5b6472`
- Primary action (olive leaf): `#487126` (hover `#3a5c1e`, white text contrast ~5.9:1)
- Brand badge gradient: `linear-gradient(135deg, #4e7929 0%, #3a5c1e 100%)`
- Text selection: `#dce9cf` on `#1f3318`

## Typography & Data
- Font: `Inter` (`--font-inter`), `tabular-nums` on every Rupiah, kg, date, and account number.
- Headings: `text-wrap: balance`, `h1` tracking `-0.02em`.
- Labels keep 80/20 wording calm: hero uses `Saldo Tabungan Aktif`, price tables use `Harga Acuan` and `Terima Bersih`, while full 80/20 transparency lives in detail rows, receipts, and footnotes.

## Icons & Controls
- Icons: `lucide-react` (shadcn/ui standard set), `aria-hidden` when decorative.
- Elevation declared once (hairline border, no ghost shadows under borders).
- Nasabah home uses a white balance card with circular quick-action icon buttons and a 2-column action strip.
- Minimum touch target `44px` on interactive controls; visible focus ring (`2px solid #487126`).
- Honors `prefers-reduced-motion: reduce`.

## Print / PDF Rules
- `@page { size: A4; margin: 12mm; }`
- `break-inside: avoid` on cards, receipts, footers, and table rows.
- Full-width layout on print (`.print-receipt` expands to 100% width with no duplicate inner header/footer).
- `thead` repeats across pages; `tfoot` stays attached.
