type GenerateTextResult = {
    text: string;
};
type GenerateTextFn = (input: {
    model: unknown;
    prompt: string;
    maxTokens?: number;
    temperature?: number;
}) => Promise<GenerateTextResult>;
type OpenRouterFactory = (options: {
    apiKey: string;
    headers?: Record<string, string>;
}) => (modelId: string) => unknown;
type ChatGptOauthFactory = (options?: {
    autoRefresh?: boolean;
    credentials?: {
        accessToken: string;
        accountId: string;
        refreshToken?: string;
    };
}) => (modelId: string) => unknown;
type OpenAIFactory = (options: {
    apiKey: string;
}) => (modelId: string) => unknown;
export type AiProviderKind = 'openrouter' | 'chatgpt-oauth' | 'chatgpt-api-key';
export type AiGenerateInput = {
    provider: AiProviderKind;
    model: string;
    prompt: string;
    maxTokens?: number;
    temperature?: number;
};
export type AiGenerateResult = {
    provider: AiProviderKind;
    model: string;
    text: string;
};
export type ProviderHealth = {
    provider: AiProviderKind;
    available: boolean;
    reason?: string;
};
type RuntimeDependencies = {
    generateText: GenerateTextFn;
    createOpenRouter?: OpenRouterFactory;
    createChatGPTOAuth?: ChatGptOauthFactory;
    createOpenAI?: OpenAIFactory;
};
export declare class AiProviderAdapter {
    private readonly depsLoader;
    private readonly getEnv;
    constructor(depsLoader?: () => Promise<RuntimeDependencies>, getEnv?: () => Record<string, string | undefined>);
    generate(input: AiGenerateInput): Promise<AiGenerateResult>;
    health(): Promise<ProviderHealth[]>;
}
export {};
//# sourceMappingURL=providers.d.ts.map