/**
 * Anthropic (Claude) Provider
 * 
 * Implementation of AIProvider using Anthropic's Messages API.
 * Uses fetch() directly — no extra SDK dependency needed.
 */

import { Logger } from '@nestjs/common';
import {
    AIProvider,
    AIProviderConfig,
    AIMessage,
    AIResponse,
    AIStructuredResponse,
    DEFAULT_MODELS,
} from './ai-provider.interface';

export class AnthropicProvider implements AIProvider {
    readonly name = 'anthropic' as const;
    private readonly logger = new Logger(AnthropicProvider.name);
    private readonly apiKey: string;
    private readonly defaultModel: string;
    private readonly defaultTemperature: number;
    private readonly defaultMaxTokens: number;
    private readonly baseUrl: string;

    constructor(config: AIProviderConfig) {
        if (!config.apiKey) {
            throw new Error('Anthropic API key is required');
        }
        this.apiKey = config.apiKey;
        this.defaultModel = config.model || DEFAULT_MODELS.anthropic;
        this.defaultTemperature = config.temperature ?? 0.7;
        this.defaultMaxTokens = config.maxTokens ?? 4096;
        this.baseUrl = 'https://api.anthropic.com/v1';
    }

    async chat(
        messages: AIMessage[],
        options?: Partial<AIProviderConfig>,
    ): Promise<AIResponse> {
        const model = options?.model || this.defaultModel;

        // Anthropic uses a separate `system` parameter
        let systemPrompt = '';
        const apiMessages: Array<{ role: string; content: string }> = [];

        for (const msg of messages) {
            if (msg.role === 'system') {
                systemPrompt += (systemPrompt ? '\n\n' : '') + msg.content;
            } else {
                apiMessages.push({
                    role: msg.role === 'assistant' ? 'assistant' : 'user',
                    content: msg.content,
                });
            }
        }

        // Anthropic requires at least one user message
        if (apiMessages.length === 0 && systemPrompt) {
            apiMessages.push({ role: 'user', content: systemPrompt });
            systemPrompt = '';
        }

        const body: Record<string, unknown> = {
            model,
            messages: apiMessages,
            max_tokens: options?.maxTokens ?? this.defaultMaxTokens,
            temperature: options?.temperature ?? this.defaultTemperature,
        };
        if (systemPrompt) {
            body.system = systemPrompt;
        }

        try {
            const response = await fetch(`${this.baseUrl}/messages`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'x-api-key': this.apiKey,
                    'anthropic-version': '2023-06-01',
                },
                body: JSON.stringify(body),
            });

            if (!response.ok) {
                const errorBody = await response.text();
                throw new Error(`Anthropic API error ${response.status}: ${errorBody}`);
            }

            const data = await response.json() as any;
            const text = data.content
                ?.filter((b: any) => b.type === 'text')
                .map((b: any) => b.text)
                .join('') || '';

            return {
                content: text,
                usage: data.usage ? {
                    promptTokens: data.usage.input_tokens || 0,
                    completionTokens: data.usage.output_tokens || 0,
                    totalTokens: (data.usage.input_tokens || 0) + (data.usage.output_tokens || 0),
                } : undefined,
            };
        } catch (error) {
            this.logger.error('Anthropic chat error:', error);
            throw new Error(`Anthropic API error: ${(error as Error).message}`);
        }
    }

    async generateStructured<T>(
        prompt: string,
        schema: object,
        options?: Partial<AIProviderConfig>,
    ): Promise<AIStructuredResponse<T>> {
        const structuredPrompt = `${prompt}

You must respond with a valid JSON object that matches this schema:
${JSON.stringify(schema, null, 2)}

Respond ONLY with valid JSON, no additional text or markdown code blocks.`;

        const response = await this.chat(
            [{ role: 'user', content: structuredPrompt }],
            { ...(options || {}), temperature: options?.temperature ?? 0.3 } as Partial<AIProviderConfig>,
        );

        const text = response.content;

        let parsed: T;
        try {
            let cleanText = text.trim();
            if (cleanText.startsWith('```json')) cleanText = cleanText.slice(7);
            if (cleanText.startsWith('```')) cleanText = cleanText.slice(3);
            if (cleanText.endsWith('```')) cleanText = cleanText.slice(0, -3);
            parsed = JSON.parse(cleanText.trim()) as T;
        } catch (parseError) {
            this.logger.error('Failed to parse Anthropic response as JSON:', text);
            throw new Error(`Invalid JSON response from Anthropic: ${(parseError as Error).message}`);
        }

        const confidence = typeof (parsed as Record<string, unknown>).confidence === 'number'
            ? (parsed as Record<string, unknown>).confidence as number
            : undefined;

        return { data: parsed, raw: text, confidence };
    }
}
