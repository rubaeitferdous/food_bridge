import type { Evidence } from "@/lib/ai/agent";
import type { CharityMatch } from "@/lib/matching";

const LABELS = ["Charity A", "Charity B", "Charity C"] as const;

export type AnonymizedMatch = {
  label: string;
  evidenceId: string;
  match: CharityMatch;
};

export type AnonymizedMatchBundle = {
  topMatches: AnonymizedMatch[];
  evidence: Evidence[];
  labelMap: Record<string, string>;
};

/**
 * Caps matches to the top 3 and replaces real organization names with opaque
 * labels ("Charity A", "Charity B", "Charity C") before calling an external LLM.
 */
export function anonymizeTopMatches(
  matches: readonly CharityMatch[],
  limit = 3,
): AnonymizedMatchBundle {
  const max = Math.min(Math.max(1, limit), LABELS.length);
  const selected = matches.slice(0, max);

  const topMatches: AnonymizedMatch[] = [];
  const evidence: Evidence[] = [];
  const labelMap: Record<string, string> = {};

  selected.forEach((match, index) => {
    const label = LABELS[index]!;
    const evidenceId = `E${index + 1}`;
    labelMap[label] = match.name;

    topMatches.push({ label, evidenceId, match });
    evidence.push({
      id: evidenceId,
      text: `${label}: verified charity; capacity ${match.capacity}; ${match.distanceKm} km away; ${match.pickupLeadMinutes} min pickup lead.`,
    });
  });

  return { topMatches, evidence, labelMap };
}

/**
 * Restores real organization names from opaque labels on the server
 * after validating the AI output.
 */
export function restoreCharityNames(
  text: string,
  labelMap: Record<string, string>,
): string {
  let result = text;
  for (const [label, realName] of Object.entries(labelMap)) {
    result = result.replaceAll(label, realName);
  }
  return result;
}
