export function formatAiProviderLabel(provider: string): string {
  switch (provider.toLowerCase()) {
    case "openai":
      return "OpenAI";
    case "openrouter":
      return "OpenRouter";
    case "anthropic":
      return "Anthropic Claude";
    case "bedrock":
      return "AWS Bedrock";
    default:
      return provider;
  }
}