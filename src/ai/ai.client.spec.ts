import {
    BadGatewayException,
    ServiceUnavailableException
} from '@nestjs/common'
import { AiClient } from './ai.client'
import { AiConfig } from './ai.config'

describe('AiClient', () => {
    const config: AiConfig = {
        apiKey: 'test-key',
        baseUrl: 'https://provider.example/v1',
        model: 'test-model',
        timeoutMs: 5000,
        temperature: 0.3,
        maxTokens: 200
    }

    afterEach(() => {
        jest.restoreAllMocks()
    })

    it('sends chat completion requests through the configured OpenAI client', async () => {
        const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue(
            new Response(
                JSON.stringify({
                    choices: [
                        {
                            message: {
                                role: 'assistant',
                                content: '{"ok":true}'
                            }
                        }
                    ]
                }),
                { status: 200, headers: { 'Content-Type': 'application/json' } }
            )
        )
        const client = new AiClient(config)

        await expect(
            client.chat([{ role: 'user', content: 'hello' }], { json: true })
        ).resolves.toBe('{"ok":true}')

        const [url, init] = fetchMock.mock.calls[0]
        expect(String(url)).toBe('https://provider.example/v1/chat/completions')
        expect(JSON.parse(String(init?.body))).toMatchObject({
            model: 'test-model',
            messages: [{ role: 'user', content: 'hello' }],
            temperature: 0.3,
            max_tokens: 200,
            response_format: { type: 'json_object' }
        })
    })

    it('maps provider HTTP errors to a gateway exception', async () => {
        jest.spyOn(global, 'fetch').mockResolvedValue(
            new Response(
                JSON.stringify({
                    error: { message: 'provider failure', type: 'server_error' }
                }),
                { status: 503, headers: { 'Content-Type': 'application/json' } }
            )
        )
        const client = new AiClient(config)

        await expect(
            client.chat([{ role: 'user', content: 'hello' }])
        ).rejects.toBeInstanceOf(BadGatewayException)
    })

    it('rejects requests when no API key is configured', async () => {
        const fetchMock = jest.spyOn(global, 'fetch')
        const client = new AiClient({ ...config, apiKey: '' })

        await expect(
            client.chat([{ role: 'user', content: 'hello' }])
        ).rejects.toBeInstanceOf(ServiceUnavailableException)
        expect(fetchMock).not.toHaveBeenCalled()
    })
})
