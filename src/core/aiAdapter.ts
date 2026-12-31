import type { OpenPathSnapshot } from './schema';

/**
 * Optional future adapter interface.
 *
 * OpenPath v0.1 ships with NO AI API client, NO network code, and NO server dependency.
 * All parsing, privacy filtering, task graphing, validation, and localization work offline.
 */
export interface OptionalExplanationAdapter {
  readonly id: string;
  readonly requiresNetwork: boolean;
  readonly enabled: false;
  explainSnapshot?(snapshot: OpenPathSnapshot): Promise<readonly string[]>;
}

export const OFFLINE_NOOP_ADAPTER: OptionalExplanationAdapter = {
  id: 'offline-deterministic',
  requiresNetwork: false,
  enabled: false,
};
