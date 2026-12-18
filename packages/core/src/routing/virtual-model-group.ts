import type { AppConfig, VirtualModelProfileConfig } from "@ccr/core/contracts/app";
import { fusionModelSelector } from "@ccr/core/mcp/fusion-config";
import { normalizeRouteSelector } from "@ccr/core/routing/model-registry";

export type VirtualModelGroupResolution = {
  /** Canonical gateway selector for the virtual model alias. */
  model: string;
  /** Configured base model behind the alias, when the profile is a pure model group. */
  baseModel?: string;
  fallbackModels: string[];
  /**
   * True when the profile only groups models: no virtual tools, instructions,
   * tool choice, or Fusion feature metadata. Such profiles can be served by the
   * base model directly instead of the core virtual-model runtime.
   */
  pureModelGroup: boolean;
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
    const baseModel = normalizeRouteSelector(profile.baseModel?.fixedModel);
    const baseModelConfigured = Boolean(baseModel && isConfigured(baseModel));
    const pureModelGroup = isPureModelGroupProfile(profile);
    if (fallbackModels.length === 0 && !(pureModelGroup && baseModelConfigured)) {
      return undefined;
    }
    return {
      model: fusionModelSelector(matchedAlias),
      ...(baseModelConfigured ? { baseModel } : {}),
      fallbackModels,
      pureModelGroup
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

/**
 * A profile is a pure model group when nothing but its base model and fallback
 * chain shapes the request. Tool loops, instructions, tool choice, and Fusion
 * feature metadata all require the core virtual-model runtime.
 */
function isPureModelGroupProfile(profile: VirtualModelProfileConfig): boolean {
  if ((profile.tools?.length ?? 0) > 0) {
    return false;
  }
  if (profile.toolChoice !== undefined) {
    return false;
  }
  const instructions = profile.instructions;
  if (instructions && (instructions.append || instructions.prepend || instructions.replace)) {
    return false;
  }
  if (profile.metadata && Object.keys(profile.metadata).length > 0) {
    return false;
  }
  if (profile.baseModel?.mode && profile.baseModel.mode !== "fixed") {
    return false;
  }
  return true;
}

/**
 * True when `candidateModel` is the base model or one of the fallback models of
 * the virtual model group addressed by `requestedModel`.
 */
export function isVirtualModelGroupMember(
  config: VirtualModelGroupConfig,
  requestedModel: string | undefined,
  candidateModel: string | undefined
): boolean {
  const selector = normalizeRouteSelector(requestedModel)?.toLowerCase();
  const candidate = normalizeRouteSelector(candidateModel)?.toLowerCase();
  if (!selector || !candidate) {
    return false;
  }
  for (const profile of config.virtualModelProfiles ?? []) {
    if (!profile || profile.enabled === false) {
      continue;
    }
    if (!matchingExactAlias(profile, selector)) {
      continue;
    }
    const members = [
      profile.baseModel?.fixedModel,
      ...(profile.baseModel?.fallbackModels ?? [])
    ];
    if (members.some((model) => normalizeRouteSelector(model)?.toLowerCase() === candidate)) {
      return true;
    }
  }
  return false;
}
