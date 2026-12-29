import { useState } from 'react'

/** Typed day / month / year: much faster than scrolling a calendar back to a birth year. */
export function DobInput({ value, onChange }: { value: string; onChange: (dob: string) => void }) {
  const [y0 = '', m0 = '', d0 = ''] = value.split('-')
  const [d, setD] = useState(d0)
  const [m, setM] = useState(m0)
  const [y, setY] = useState(y0)
  const date = new Date(Number(y), Number(m) - 1, Number(d))
  const real = y.length === 4 && date.getDate() === Number(d) && date.getMonth() === Number(m) - 1 && date <= new Date()
  function change(next: [string, string, string]) {
    const [nd, nm, ny] = next.map((v) => v.replace(/\D/g, '')) as [string, string, string]
    setD(nd); setM(nm); setY(ny)
    const t = new Date(Number(ny), Number(nm) - 1, Number(nd))
    if (ny.length === 4 && Number(ny) > 1900 && t.getDate() === Number(nd) && t.getMonth() === Number(nm) - 1 && t <= new Date()) {
      onChange(`${ny}-${nm.padStart(2, '0')}-${nd.padStart(2, '0')}`)
    }
  }
  return (
    <div>
      <div className="grid grid-cols-[1fr_1fr_1.5fr] gap-2">
        <input className="field text-center" inputMode="numeric" maxLength={2} placeholder="DD" aria-label="Birth day" value={d} onChange={(e) => change([e.target.value, m, y])} />
        <input className="field text-center" inputMode="numeric" maxLength={2} placeholder="MM" aria-label="Birth month" value={m} onChange={(e) => change([d, e.target.value, y])} />
        <input className="field text-center" inputMode="numeric" maxLength={4} placeholder="YYYY" aria-label="Birth year" value={y} onChange={(e) => change([d, m, e.target.value])} />
      </div>
      {y.length === 4 && !real && <p role="alert" className="mt-1 text-xs text-red-300">That date doesn’t exist. Check day and month.</p>}
    </div>
  )
}
