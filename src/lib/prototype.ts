import type { Analysis, PrototypeLink } from "./schema";

export function applyPrototypeEdges(
  analysis: Analysis,
  links: PrototypeLink[],
): Analysis {
  if (links.length === 0) return analysis;

  const edges = analysis.edges.map((edge) => ({ ...edge }));

  for (const link of links) {
    const existing = edges.find(
      (edge) =>
        edge.from === link.fromId &&
        edge.action.toLowerCase() === link.action.toLowerCase(),
    );

    const rationale = link.toId
      ? `Transition définie dans le prototype (${link.trigger}) : ${link.fromName} → ${link.toName}.`
      : `Le prototype déclenche « ${link.action} » depuis ${link.fromName}, sans destination parmi les frames retenues.`;

    if (existing) {
      existing.to = link.toId;
      existing.status = link.toId ? "observed" : "unknown";
      existing.rationale = rationale;
      existing.action = link.action;
    } else {
      edges.push({
        from: link.fromId,
        to: link.toId,
        action: link.action,
        status: link.toId ? "observed" : "unknown",
        rationale,
      });
    }
  }

  const missing = links.filter((link) => !link.toId);
  const findings = [...analysis.findings];
  for (const link of missing) {
    const already = findings.some(
      (finding) =>
        finding.kind === "observation" &&
        finding.detail.toLowerCase().includes(link.action.toLowerCase()),
    );
    if (already) continue;
    findings.push({
      id: `proto-${link.fromId}-${link.action}`,
      kind: "observation",
      category: "ambiguity",
      title: `Action sans destination retenue : ${link.action}`,
      detail: `Le prototype déclenche « ${link.action} » depuis ${link.fromName}, mais la frame cible n'est pas dans la sélection.`,
      whyItMatters:
        "Sans cette destination, le parcours analysé est incomplet. Il faut soit réintégrer la frame, soit confirmer que l'action sort du périmètre.",
      relatedScreens: [link.fromId],
    });
  }

  return { ...analysis, edges, findings };
}

export function formatPrototypeLinks(links: PrototypeLink[]): string[] {
  return links.map((link) =>
    link.toId
      ? `${link.fromName} (${link.fromId}) → ${link.toName} (${link.toId}) via ${link.trigger} / ${link.action}`
      : `${link.fromName} (${link.fromId}) → destination hors sélection via ${link.trigger} / ${link.action}`,
  );
}
