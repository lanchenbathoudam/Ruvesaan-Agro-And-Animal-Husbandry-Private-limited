export const inr = (value: number | string | null | undefined, decimals = 0): string => {
  const n = Number(value ?? 0)
  if (!Number.isFinite(n)) return '₹0'
  return `₹${n.toLocaleString('en-IN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}`
}

/** YYYY-MM-DD for a Date in the device's LOCAL time zone (toISOString() would give the UTC day). */
export const localISO = (d: Date): string => {
  const off = d.getTimezoneOffset()
  return new Date(d.getTime() - off * 60000).toISOString().split('T')[0]
}

export const todayLocalISO = (): string => localISO(new Date())

export const todayISO = (): string => todayLocalISO()

export const monthStartISO = (): string => todayISO().slice(0, 8) + '01'
