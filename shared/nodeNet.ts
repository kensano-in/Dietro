/**
 * Node-only. Phone networks often advertise IPv6 routes that don't work and have slow
 * handshakes; Node's defaults then hang or give up early (common in Termux).
 */
import dns from 'node:dns'
import net from 'node:net'

export function tuneNetwork() {
  dns.setDefaultResultOrder('ipv4first')
  net.setDefaultAutoSelectFamilyAttemptTimeout?.(2500)
}
