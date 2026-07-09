import { CreativeConsistencyGateSchema, type ImagePromptSpec } from "@rdgcs/core";
import type { ProjectDto, PromptArtifactDto } from "./repositories";

export type CreativeConsistencyGateResult = {
  passed: boolean;
  enabled: boolean;
  score: number;
  minScore: number;
  coreTheme: string;
  missingConcepts: Array<{
    label: string;
    anyOf: string[];
  }>;
  matchedConcepts: Array<{
    label: string;
    matched: string[];
  }>;
  forbiddenMatches: string[];
  reviewRequired: boolean;
  reason: string;
};

export class CreativeConsistencyGateError extends Error {
  statusCode = 409;
  code = "creative_consistency_gate_failed";
  details: CreativeConsistencyGateResult;

  constructor(readonly result: CreativeConsistencyGateResult) {
    super("Creative consistency gate failed. Review the prompt before generating.");
    this.details = result;
  }
}

export function assertCreativeConsistencyForImageGeneration(input: {
  project: ProjectDto;
  promptArtifact: PromptArtifactDto;
  prompt: ImagePromptSpec;
}) {
  const result = evaluateCreativeConsistency(input);
  if (!result.passed) throw new CreativeConsistencyGateError(result);
  return result;
}

export function evaluateCreativeConsistency(input: {
  project: ProjectDto;
  promptArtifact: PromptArtifactDto;
  prompt: ImagePromptSpec;
}): CreativeConsistencyGateResult {
  const parsed = CreativeConsistencyGateSchema.safeParse(input.project.metadata.creativeConsistencyGate);
  if (!parsed.success || !parsed.data.enabled) {
    return {
      passed: true,
      enabled: false,
      score: 1,
      minScore: 0,
      coreTheme: "",
      missingConcepts: [],
      matchedConcepts: [],
      forbiddenMatches: [],
      reviewRequired: false,
      reason: "Creative consistency gate is not configured."
    };
  }

  const gate = parsed.data;
  const positiveText = normalizeText(
    [
      input.project.title,
      input.promptArtifact.title ?? "",
      input.prompt.positive_prompt,
      JSON.stringify(input.prompt.parameters ?? {})
    ].join("\n")
  );
  const forbiddenMatches = gate.forbiddenPositiveTerms.filter((term) => positiveText.includes(normalizeText(term)));
  const matchedConcepts: CreativeConsistencyGateResult["matchedConcepts"] = [];
  const missingConcepts: CreativeConsistencyGateResult["missingConcepts"] = [];
  let totalWeight = 0;
  let matchedWeight = 0;

  for (const concept of gate.requiredConcepts) {
    totalWeight += concept.weight;
    const matched = concept.anyOf.filter((term) => positiveText.includes(normalizeText(term)));
    if (matched.length > 0) {
      matchedWeight += concept.weight;
      matchedConcepts.push({ label: concept.label, matched });
    } else {
      missingConcepts.push({ label: concept.label, anyOf: concept.anyOf });
    }
  }

  const score = totalWeight > 0 ? matchedWeight / totalWeight : 1;
  const passed = score >= gate.minScore && forbiddenMatches.length === 0;
  const reason = passed
    ? "Prompt matches the configured creative brief."
    : buildFailureReason({ score, minScore: gate.minScore, missingConcepts, forbiddenMatches });

  return {
    passed,
    enabled: true,
    score,
    minScore: gate.minScore,
    coreTheme: gate.coreTheme,
    missingConcepts,
    matchedConcepts,
    forbiddenMatches,
    reviewRequired: !passed,
    reason
  };
}

function buildFailureReason(input: {
  score: number;
  minScore: number;
  missingConcepts: CreativeConsistencyGateResult["missingConcepts"];
  forbiddenMatches: string[];
}) {
  const parts = [
    `score ${input.score.toFixed(2)} is below required ${input.minScore.toFixed(2)}`,
    input.missingConcepts.length
      ? `missing: ${input.missingConcepts.map((item) => item.label).join(", ")}`
      : "",
    input.forbiddenMatches.length ? `forbidden drift terms: ${input.forbiddenMatches.join(", ")}` : ""
  ].filter(Boolean);
  return parts.join("; ");
}

function normalizeText(value: string) {
  return value.toLocaleLowerCase().replace(/\s+/g, "");
}
