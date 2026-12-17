import type { loadCredentials } from './support.js';

export type Credentials = Awaited<ReturnType<typeof loadCredentials>>;

export interface Usage {
  prompt: number;
  completion: number;
}

export interface StageContext {
  readonly credentials: Credentials;
  readonly think: boolean;
}

export function addUsage(target: Usage, delta: Usage): void {
  target.prompt += delta.prompt;
  target.completion += delta.completion;
}

export function emptyUsage(): Usage {
  return { prompt: 0, completion: 0 };
}

export function tokensOf(usage: Usage): number {
  return usage.prompt + usage.completion;
}
