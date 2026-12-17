import type { AppConfig, VirtualModelProfileConfig } from "@ccr/core/contracts/app";
import { fusionModelSelector } from "@ccr/core/mcp/fusion-config";
import { normalizeRouteSelector } from "@ccr/core/routing/model-registry";

export type VirtualModelGroupResolution = {
  model: string;
  fallbackModels: string[];
};

type VirtualModelGroupConfig = Pick<AppConfig, "virtualModelProfiles">;

/**
 * Resolves a Fusion virtual model profile configured as a model group
 * (baseModel.fixedModel + ordered baseModel.fallbackModels).
 *
 * The returned model is the canonical gateway selector for the virtual model;
 * the fallback models are configured provider selectors tried in order after
 * the virtual model fails.
 */
export function resolveVirtualModelGroup(
  config: VirtualModelGroupConfig,
  requestedModel: string | undefined,
  isConfigured: (model: string) => boolean
): VirtualModelGroupResolution | undefined {
  const selector = normalizeRouteSelector(requestedModel);
  if (!selector) {
    return undefined;
  }
  const selectorLower = selector.toLowerCase();

  for (const profile of config.virtualModelProfiles ?? []) {
    if (!profile || profile.enabled === false) {
      continue;
    }
    const matchedAlias = matchingExactAlias(profile, selectorLower);
    if (!matchedAlias) {
      continue;
    }
    const fallbackModels = normalizedFallbackModels(
      profile.baseModel?.fixedModel,
      profile.baseModel?.fallbackModels,
      isConfigured
    );
    if (fallbackModels.length === 0) {
      return undefined;
    }
    return {
      model: fusionModelSelector(matchedAlias),
      fallbackModels
    };
  }

  return undefined;
}

function matchingExactAlias(profile: VirtualModelProfileConfig, selectorLower: string): string | undefined {
  for (const alias of profile.match?.exactAliases ?? []) {
    const normalizedAlias = normalizeRouteSelector(alias);
    if (!normalizedAlias) {
      continue;
    }
    const aliasLower = normalizedAlias.toLowerCase();
    if (aliasLower === selectorLower) {
      return normalizedAlias;
    }
    const fusionAlias = fusionModelSelector(normalizedAlias).toLowerCase();
    if (fusionAlias && fusionAlias === selectorLower) {
      return normalizedAlias;
    }
  }
  return undefined;
}

function normalizedFallbackModels(
  fixedModel: string | undefined,
  fallbackModels: string[] | undefined,
  isConfigured: (model: string) => boolean
): string[] {
  if (!Array.isArray(fallbackModels)) {
    return [];
  }
  const primary = normalizeRouteSelector(fixedModel)?.toLowerCase();
  const seen = new Set<string>();
  const result: string[] = [];
  for (const rawModel of fallbackModels) {
    if (typeof rawModel !== "string") {
      continue;
    }
    const normalized = normalizeRouteSelector(rawModel);
    if (!normalized) {
      continue;
    }
    const key = normalized.toLowerCase();
    if (key === primary || seen.has(key) || !isConfigured(normalized)) {
      continue;
    }
    seen.add(key);
    result.push(normalized);
  }
  return result;
}
