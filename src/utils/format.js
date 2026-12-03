export function formatMoneyInput(value) {
  if(value === null || value === undefined || value === '') return ''
  const normalized = String(value).replace(/[^\d]/g, '')
  if(!normalized) return ''
  const digits = normalized.replace(/^0+(?=\d)/, '') || '0'
  return Number(digits).toLocaleString('es-ES')
}

export function parseMoneyValue(value) {
  if(value === null || value === undefined || value === '') return 0
  const digits = String(value).replace(/\./g, '').replace(/,/g, '').replace(/[^\d-]/g, '')
  if(digits === '' || digits === '-') return 0
  const parsed = Number(digits)
  return Number.isFinite(parsed) ? parsed : 0
}

export function formatMoneyDisplay(value) {
  const numeric = Number(value || 0)
  if(!Number.isFinite(numeric)) return '0'
  return new Intl.NumberFormat('es-ES').format(Math.max(0, Math.round(numeric)))
}

export function formatPlayerValueDisplay(value) {
  const numeric = typeof value === 'number'
    ? value
    : parseMoneyValue(value)
  if(!Number.isFinite(numeric)) return '0'

  if(numeric < 1000) {
    return new Intl.NumberFormat('es-ES', {maximumFractionDigits:0}).format(Math.max(0, Math.round(numeric)))
  }

  if(numeric < 1000000) {
    const thousands = Math.floor(numeric / 1000)
    return `${new Intl.NumberFormat('es-ES', {maximumFractionDigits:0}).format(thousands)} mil`
  }

  const inMillions = numeric / 1000000
  const formatted = inMillions.toFixed(2).replace(/0+$/, '').replace(/\.$/, '.0').replace('.', ',')
  return `${formatted} M`
}
