import { describe, expect, it } from 'vitest'
import {
  describeRuntimeNote,
  detectHealthRuntime,
  isNativePermissionsComplete,
} from '../src/lib/nativeHealth.ts'

describe('nativeHealth bridge helpers', () => {
  it('checks native permission completeness strictly', () => {
    expect(
      isNativePermissionsComplete({
        activityRecognition: 'granted',
        locationForeground: 'granted',
        locationBackground: 'granted',
        healthStoreRead: 'granted',
      }),
    ).toBe(true)

    expect(
      isNativePermissionsComplete({
        activityRecognition: 'granted',
        locationForeground: 'prompt',
        locationBackground: 'unavailable',
        healthStoreRead: 'granted',
      }),
    ).toBe(false)

    expect(
      isNativePermissionsComplete({
        activityRecognition: 'denied',
        locationForeground: 'granted',
        locationBackground: 'granted',
        healthStoreRead: 'granted',
      }),
    ).toBe(false)
  })

  it('returns clear honest runtime notes for web vs native modes', () => {
    expect(detectHealthRuntime()).toBe('web_standard')
    expect(describeRuntimeNote('native_health_connect')).toContain('Health Connect')
    expect(describeRuntimeNote('native_healthkit')).toContain('HealthKit')
    expect(describeRuntimeNote('web_iframe_restricted')).toContain('embedded')
    expect(describeRuntimeNote('web_standard')).toContain('Browser mode')
  })
})
