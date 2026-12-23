import type { AnalysisResponse } from "./schema";

export function buildMarkdownReport(result: AnalysisResponse): string {
  const lines = [
    "# Critique QA",
    "",
    result.analysis.summary,
    "",
    `Mode : ${result.mode === "live" ? "analyse réelle" : "démonstration"}`,
    `Source : ${result.source}`,
    "",
    "## Écrans",
    "",
  ];

  for (const screen of result.analysis.screens) {
    lines.push(`### ${screen.name}`);
    lines.push(`- Rôle : ${screen.role}`);
    lines.push(`- État apparent : ${screen.apparentState}`);
    if (screen.interactiveElements.length > 0) {
      lines.push(
        `- Actions : ${screen.interactiveElements.map((element) => element.label).join(", ")}`,
      );
    }
    for (const observation of screen.observations) {
      lines.push(`- ${observation}`);
    }
    lines.push("");
  }

  lines.push("## Parcours", "");
  const screenName = (id: string | null) =>
    result.analysis.screens.find((screen) => screen.id === id)?.name ?? id ?? "destination inconnue";

  for (const flow of result.analysis.flows) {
    lines.push(`### ${flow.name} (confiance ${labelConfidence(flow.confidence)})`);
    lines.push(flow.rationale);
    lines.push(`Étapes : ${flow.steps.map((step) => screenName(step)).join(" → ")}`);
    lines.push("");
  }

  lines.push("## Actions et destinations", "");
  for (const edge of result.analysis.edges) {
    const destination = edge.to ? ` → ${screenName(edge.to)}` : "";
    lines.push(
      `- ${edge.action} [${labelStatus(edge.status)}]${destination} : ${edge.rationale}`,
    );
  }

  lines.push("", "## Constats observables", "");
  for (const finding of result.analysis.findings.filter(
    (item) => item.kind === "observation",
  )) {
    lines.push(`### ${finding.title}`);
    lines.push(finding.detail);
    lines.push(`Pourquoi vérifier : ${finding.whyItMatters}`);
    lines.push("");
  }

  lines.push("## Hypothèses à vérifier", "");
  for (const finding of result.analysis.findings.filter(
    (item) => item.kind === "hypothesis",
  )) {
    lines.push(`### ${finding.title}`);
    lines.push(finding.detail);
    lines.push(`Pourquoi vérifier : ${finding.whyItMatters}`);
    lines.push("");
  }

  lines.push("## Questions avant le développement", "");
  result.analysis.questions.forEach((question, index) => {
    lines.push(`${index + 1}. ${question}`);
  });

  return lines.join("\n");
}

function labelStatus(status: "observed" | "inferred" | "unknown") {
  if (status === "observed") return "observé";
  if (status === "inferred") return "inféré";
  return "destination inconnue";
}

function labelConfidence(confidence: "high" | "medium" | "low") {
  if (confidence === "high") return "élevée";
  if (confidence === "medium") return "moyenne";
  return "faible";
}
