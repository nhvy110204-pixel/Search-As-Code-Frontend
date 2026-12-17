export const PROVIDER_LABELS: Record<string, string> = {
  openai: 'OpenAI',
  openai_compat: 'OpenAI tương thích',
  anthropic: 'Anthropic',
  google: 'Google Gemini',
  deepseek: 'DeepSeek',
  nvidia: 'NVIDIA NIM',
}

export function providerLabel(provider: string): string {
  return PROVIDER_LABELS[provider] || provider
}
