/** Thrown when a real provider is selected but its API key / config is missing. */
export class ProviderNotConfiguredError extends Error {
  constructor(provider: string, envVar: string) {
    super(`${provider} is not configured: set ${envVar}`);
    this.name = 'ProviderNotConfiguredError';
  }
}

/** Thrown by stubs that are waiting for credentials / an implementation. */
export class ProviderNotImplementedError extends Error {
  constructor(provider: string, method: string) {
    super(`${provider}.${method} is not implemented yet`);
    this.name = 'ProviderNotImplementedError';
  }
}
