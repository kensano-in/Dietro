import { useEffect, useRef, useState } from 'react'

export function CountUp({ value }: { value: number }) {
  const [shown, setShown] = useState(0)
  const last = useRef(0)
  useEffect(() => {
    const from = last.current
    const start = performance.now()
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let frame = 0
    const tick = (now: number) => {
      const t = still ? 1 : Math.min(1, (now - start) / 600)
      last.current = Math.round(from + (value - from) * (1 - (1 - t) ** 3))
      setShown(last.current)
      if (t < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [value])
  return <>{shown}</>
}
