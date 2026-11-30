export function fromMilli(qtyMilli: number): number {
  return Math.round(qtyMilli) / 1000;
}

export function formatQty(qtyMilli: number, unit: string): string {
  const val = fromMilli(qtyMilli);
  const str = Number.isInteger(val) ? val.toString() : Number(val.toFixed(3)).toString();
  return `${str} ${unit}`;
}

export function formatRupees(paisa: number): string {
  const sign = paisa < 0 ? '-' : '';
  const abs = Math.abs(paisa) / 100;
  return `${sign}₹${abs.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatPct(pct: number): string {
  const sign = pct > 0 ? '+' : '';
  return `${sign}${pct.toFixed(2)}%`;
}

export function formatDateShort(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}
