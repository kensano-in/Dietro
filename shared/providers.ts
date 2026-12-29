/** Single source of truth for what the gateway may call. URLs are never taken from the client. */
export const PROVIDER_IDS = ['gemini', 'nvidia', 'groq', 'openrouter'] as const
export type ProviderId = (typeof PROVIDER_IDS)[number]

export interface ProviderSpec {
  label: string
  url: string
  envKey: string
  /** First entry is the default. */
  textModels: readonly [string, ...string[]]
  visionModels: readonly [string, ...string[]]
}

export const PROVIDERS: Record<ProviderId, ProviderSpec> = {
  gemini: {
    label: 'Google Gemini',
    url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
    envKey: 'GEMINI_API_KEY',
    textModels: ['gemini-3.5-flash-lite', 'gemini-3.5-flash'],
    visionModels: ['gemini-3.5-flash-lite', 'gemini-3.5-flash'],
  },
  nvidia: {
    label: 'NVIDIA NIM',
    url: 'https://integrate.api.nvidia.com/v1/chat/completions',
    envKey: 'NVIDIA_API_KEY',
    textModels: ['nvidia/nemotron-3.5-bolt-e4b', 'nvidia/nemotron-3.5-lightning-30b-a3b'],
    visionModels: ['nvidia/nemotron-3.5-super-vl-120b-a12b'],
  },
  groq: {
    label: 'Groq',
    url: 'https://api.groq.com/openai/v1/chat/completions',
    envKey: 'GROQ_API_KEY',
    textModels: ['openai/gpt-oss-20b', 'openai/gpt-oss-120b'],
    visionModels: ['qwen/qwen3.8-27b'],
  },
  openrouter: {
    label: 'OpenRouter (free)',
    url: 'https://openrouter.ai/api/v1/chat/completions',
    envKey: 'OPENROUTER_API_KEY',
    textModels: ['nvidia/nemotron-3.5-lightning:free', 'google/gemma-4-31b-it:free'],
    visionModels: ['google/gemma-4-31b-it:free', 'nvidia/nemotron-3.5-super-vl:free'],
  },
}

export const GROQ_TRANSCRIBE_URL = 'https://api.groq.com/openai/v1/audio/transcriptions'
export const GROQ_TRANSCRIBE_MODEL = 'whisper-large-v3'
