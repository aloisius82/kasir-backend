import {
    BadGatewayException,
    Inject,
    Injectable,
    Logger,
    ServiceUnavailableException
} from '@nestjs/common'
import OpenAI from 'openai'
import { AI_CONFIG, AiConfig } from './ai.config'

export type AiMessage =
    | { role: 'system'; content: string }
    | { role: 'user'; content: string }
    | { role: 'assistant'; content: string }

export interface AiChatOptions {
    temperature?: number
    maxTokens?: number
    json?: boolean
}

@Injectable()
export class AiClient {
    private readonly logger = new Logger(AiClient.name)
    private readonly client?: OpenAI

    constructor(@Inject(AI_CONFIG) private readonly config: AiConfig) {
        if (config.apiKey) {
            this.client = new OpenAI({
                apiKey: config.apiKey,
                baseURL: config.baseUrl,
                timeout: config.timeoutMs,
                maxRetries: 0
            })
        }
    }

    get isConfigured(): boolean {
        return this.client !== undefined
    }

    get model(): string {
        return this.config.model
    }

    async chat(
        messages: AiMessage[],
        options: AiChatOptions = {}
    ): Promise<string> {
        if (!this.client) {
            throw new ServiceUnavailableException(
                'AI belum dikonfigurasi. Set AI_API_KEY (dan opsional AI_BASE_URL, AI_MODEL) di file .env'
            )
        }

        try {
            const response = await this.client.chat.completions.create({
                model: this.config.model,
                messages,
                temperature: options.temperature ?? this.config.temperature,
                max_tokens: options.maxTokens ?? this.config.maxTokens,
                ...(options.json
                    ? { response_format: { type: 'json_object' } }
                    : {})
            })

            const content = response.choices[0]?.message.content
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

            if (
                error instanceof OpenAI.APIError &&
                error.status !== undefined
            ) {
                this.logger.error(`AI request gagal (HTTP ${error.status})`)
                throw new BadGatewayException(
                    `Permintaan ke penyedia AI gagal (HTTP ${error.status})`
                )
            }

            const reason =
                error instanceof OpenAI.APIConnectionTimeoutError
                    ? `timeout setelah ${this.config.timeoutMs}ms`
                    : error instanceof Error
                      ? error.message
                      : String(error)
            this.logger.error(`AI request error: ${reason}`)
            throw new ServiceUnavailableException(
                `Tidak dapat menghubungi penyedia AI: ${reason}`
            )
        }
    }
}
