import { ConfigService } from '@nestjs/config'

export const AI_CONFIG = 'AI_CONFIG'

export interface AiConfig {
    apiKey: string
    baseUrl: string
    model: string
    timeoutMs: number
    temperature: number
    maxTokens: number
}

function toNumber(value: string | undefined, fallback: number): number {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : fallback
}

export function createAiConfig(config: ConfigService): AiConfig {
    return {
        apiKey: (config.get<string>('AI_API_KEY') || '').trim(),
        baseUrl: (
            config.get<string>('AI_BASE_URL') || 'https://api.openai.com/v1'
        ).replace(/\/+$/, ''),
        model: config.get<string>('AI_MODEL') || 'gpt-4o-mini',
        timeoutMs: toNumber(config.get<string>('AI_TIMEOUT_MS'), 30000),
        temperature: toNumber(config.get<string>('AI_TEMPERATURE'), 0.2),
        maxTokens: toNumber(config.get<string>('AI_MAX_TOKENS'), 1200)
    }
}
