export const weightUnit = () => (localStorage.getItem('wUnit') === 'lbs' ? 'lbs' : 'kg')
export const toUnit = (kg: number, u = weightUnit()) => Math.round((u === 'lbs' ? kg * 2.20462 : kg) * 10) / 10
export const toKg = (v: number, u = weightUnit()) => (u === 'lbs' ? Math.round((v / 2.20462) * 100) / 100 : v)
export function ageFrom(dob: string, now = new Date()) {
  const [y = 0, m = 0, d = 0] = dob.split('-').map(Number)
  const had = now.getMonth() + 1 > m || (now.getMonth() + 1 === m && now.getDate() >= d)
  return now.getFullYear() - y - (had ? 0 : 1)
}
