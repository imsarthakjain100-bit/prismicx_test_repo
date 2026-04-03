/**
 * OpenAI Provider
 * 
 * Implementation of AIProvider using OpenAI's Chat Completions API.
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

export class OpenAIProvider implements AIProvider {
    readonly name = 'openai' as const;
    private readonly logger = new Logger(OpenAIProvider.name);
    private readonly apiKey: string;
    private readonly defaultModel: string;
    private readonly defaultTemperature: number;
    private readonly defaultMaxTokens: number;
    private readonly baseUrl: string;

    constructor(config: AIProviderConfig) {
        if (!config.apiKey) {
            throw new Error('OpenAI API key is required');
        }
        this.apiKey = config.apiKey;
        this.defaultModel = config.model || DEFAULT_MODELS.openai;
        this.defaultTemperature = config.temperature ?? 0.7;
        this.defaultMaxTokens = config.maxTokens ?? 4096;
        this.baseUrl = 'https://api.openai.com/v1';
    }

    async chat(
        messages: AIMessage[],
        options?: Partial<AIProviderConfig>,
    ): Promise<AIResponse> {
        const model = options?.model || this.defaultModel;

        const body = {
            model,
            messages: messages.map(m => ({ role: m.role, content: m.content })),
            temperature: options?.temperature ?? this.defaultTemperature,
            max_tokens: options?.maxTokens ?? this.defaultMaxTokens,
        };

        try {
            const response = await fetch(`${this.baseUrl}/chat/completions`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${this.apiKey}`,
                },
                body: JSON.stringify(body),
            });

            if (!response.ok) {
                const errorBody = await response.text();
                throw new Error(`OpenAI API error ${response.status}: ${errorBody}`);
            }

            const data = await response.json() as any;
            const choice = data.choices?.[0];

            return {
                content: choice?.message?.content || '',
                usage: data.usage ? {
                    promptTokens: data.usage.prompt_tokens || 0,
                    completionTokens: data.usage.completion_tokens || 0,
                    totalTokens: data.usage.total_tokens || 0,
                } : undefined,
            };
        } catch (error) {
            this.logger.error('OpenAI chat error:', error);
            throw new Error(`OpenAI API error: ${(error as Error).message}`);
        }
    }

    async generateStructured<T>(
        prompt: string,
        schema: object,
        options?: Partial<AIProviderConfig>,
    ): Promise<AIStructuredResponse<T>> {
        const model = options?.model || this.defaultModel;

        const structuredPrompt = `${prompt}

You must respond with a valid JSON object that matches this schema:
${JSON.stringify(schema, null, 2)}

Respond ONLY with valid JSON, no additional text.`;

        const body = {
            model,
            messages: [{ role: 'user', content: structuredPrompt }],
            temperature: options?.temperature ?? 0.3,
            max_tokens: options?.maxTokens ?? this.defaultMaxTokens,
            response_format: { type: 'json_object' },
        };

        try {
            const response = await fetch(`${this.baseUrl}/chat/completions`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${this.apiKey}`,
                },
                body: JSON.stringify(body),
            });

            if (!response.ok) {
                const errorBody = await response.text();
                throw new Error(`OpenAI API error ${response.status}: ${errorBody}`);
            }

            const data = await response.json() as any;
            const text = data.choices?.[0]?.message?.content || '{}';

            let parsed: T;
            try {
                let cleanText = text.trim();
                if (cleanText.startsWith('```json')) cleanText = cleanText.slice(7);
                if (cleanText.startsWith('```')) cleanText = cleanText.slice(3);
                if (cleanText.endsWith('```')) cleanText = cleanText.slice(0, -3);
                parsed = JSON.parse(cleanText.trim()) as T;
            } catch (parseError) {
                this.logger.error('Failed to parse OpenAI response as JSON:', text);
                throw new Error(`Invalid JSON response from OpenAI: ${(parseError as Error).message}`);
            }

            const confidence = typeof (parsed as Record<string, unknown>).confidence === 'number'
                ? (parsed as Record<string, unknown>).confidence as number
                : undefined;

            return { data: parsed, raw: text, confidence };
        } catch (error) {
            if (error instanceof Error && error.message.includes('Invalid JSON')) throw error;
            this.logger.error('OpenAI structured generation error:', error);
            throw new Error(`OpenAI API error: ${(error as Error).message}`);
        }
    }
}
