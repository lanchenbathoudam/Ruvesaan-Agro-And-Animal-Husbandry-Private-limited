export const inr = (value: number | string | null | undefined, decimals = 0): string => {
  const n = Number(value ?? 0)
  if (!Number.isFinite(n)) return '₹0'
  return `₹${n.toLocaleString('en-IN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}`
}

export const todayISO = (): string => {
  const d = new Date()
  const off = d.getTimezoneOffset()
  return new Date(d.getTime() - off * 60000).toISOString().split('T')[0]
}

export const monthStartISO = (): string => todayISO().slice(0, 8) + '01'
