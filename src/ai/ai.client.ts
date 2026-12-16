import {
    BadGatewayException,
    Inject,
    Injectable,
    Logger,
    ServiceUnavailableException
} from '@nestjs/common'
import { AI_CONFIG, AiConfig } from './ai.config'

export interface AiMessage {
    role: 'system' | 'user' | 'assistant'
    content: string
}

export interface AiChatOptions {
    temperature?: number
    maxTokens?: number
    json?: boolean
}

interface ChatCompletionResponse {
    choices?: {
        message?: { content?: string | null }
        finish_reason?: string
    }[]
    error?: { message?: string }
}

@Injectable()
export class AiClient {
    private readonly logger = new Logger(AiClient.name)

    constructor(@Inject(AI_CONFIG) private readonly config: AiConfig) {}

    get isConfigured(): boolean {
        return this.config.apiKey.length > 0
    }

    get model(): string {
        return this.config.model
    }

    async chat(
        messages: AiMessage[],
        options: AiChatOptions = {}
    ): Promise<string> {
        if (!this.isConfigured) {
            throw new ServiceUnavailableException(
                'AI belum dikonfigurasi. Set AI_API_KEY (dan opsional AI_BASE_URL, AI_MODEL) di file .env'
            )
        }

        const controller = new AbortController()
        const timer = setTimeout(() => controller.abort(), this.config.timeoutMs)

        try {
            const response = await fetch(
                `${this.config.baseUrl}/chat/completions`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${this.config.apiKey}`
                    },
                    body: JSON.stringify({
                        model: this.config.model,
                        messages,
                        temperature:
                            options.temperature ?? this.config.temperature,
                        max_tokens: options.maxTokens ?? this.config.maxTokens,
                        ...(options.json
                            ? { response_format: { type: 'json_object' } }
                            : {})
                    }),
                    signal: controller.signal
                }
            )

            const raw = await response.text()

            if (!response.ok) {
                this.logger.error(
                    `AI request gagal (${response.status}): ${raw.slice(0, 500)}`
                )
                throw new BadGatewayException(
                    `Permintaan ke penyedia AI gagal (HTTP ${response.status})`
                )
            }

            let payload: ChatCompletionResponse
            try {
                payload = JSON.parse(raw) as ChatCompletionResponse
            } catch {
                this.logger.error('Respons AI bukan JSON yang valid')
                throw new BadGatewayException(
                    'Respons dari penyedia AI tidak dapat dibaca'
                )
            }

            const content = payload.choices?.[0]?.message?.content
            if (!content) {
                throw new BadGatewayException(
                    'Penyedia AI mengembalikan respons kosong'
                )
            }
            return content
        } catch (error) {
            if (
                error instanceof BadGatewayException ||
                error instanceof ServiceUnavailableException
            ) {
                throw error
            }
            const reason =
                error instanceof Error && error.name === 'AbortError'
                    ? `timeout setelah ${this.config.timeoutMs}ms`
                    : error instanceof Error
                      ? error.message
                      : String(error)
            this.logger.error(`AI request error: ${reason}`)
            throw new ServiceUnavailableException(
                `Tidak dapat menghubungi penyedia AI: ${reason}`
            )
        } finally {
            clearTimeout(timer)
        }
    }
}
