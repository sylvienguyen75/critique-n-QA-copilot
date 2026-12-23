import { readFile } from "node:fs/promises";
import path from "node:path";
import { SAMPLE_FILES, demoAnalysis } from "./demo-analysis";
import type {
  Analysis,
  FigmaPreview,
  ImportedScreen,
  PrototypeLink,
} from "./schema";

export const DEMO_PROTOTYPE_LINKS: PrototypeLink[] = [
  {
    fromId: "s1",
    toId: "s2",
    fromName: "Accueil",
    toName: "Carte",
    action: "Voir la carte",
    trigger: "ON_CLICK",
  },
  {
    fromId: "s2",
    toId: "s3",
    fromName: "Carte",
    toName: "Panier",
    action: "Voir le panier · 2",
    trigger: "ON_CLICK",
  },
  {
    fromId: "s3",
    toId: "s4",
    fromName: "Panier",
    toName: "Paiement",
    action: "Passer au paiement",
    trigger: "ON_CLICK",
  },
  {
    fromId: "s3",
    toId: "s2",
    fromName: "Panier",
    toName: "Carte",
    action: "Continuer mes achats",
    trigger: "ON_CLICK",
  },
  {
    fromId: "s4",
    toId: "s5",
    fromName: "Paiement",
    toName: "Paiement en cours",
    action: "Payer 8,20 €",
    trigger: "ON_CLICK",
  },
  {
    fromId: "s1",
    toId: null,
    fromName: "Accueil",
    toName: null,
    action: "Reprendre une commande",
    trigger: "ON_CLICK",
  },
];

export async function loadSampleScreens(): Promise<ImportedScreen[]> {
  const screens: ImportedScreen[] = [];
  for (const sample of SAMPLE_FILES) {
    const filePath = path.join(process.cwd(), "public", "samples", sample.file);
    const bytes = await readFile(filePath);
    screens.push({
      id: sample.id,
      name: sample.name,
      mediaType: "image/png",
      dataUrl: `data:image/png;base64,${bytes.toString("base64")}`,
    });
  }
  return screens;
}

export async function previewDemoPrototype(): Promise<FigmaPreview> {
  const screens = await loadSampleScreens();
  return {
    mode: "demo",
    fileName: "Maison Brume — prototype d'exemple",
    frames: screens.map((screen) => ({
      id: screen.id,
      name: screen.name,
      page: "Commande",
      thumbnailDataUrl: screen.dataUrl,
    })),
    transitions: DEMO_PROTOTYPE_LINKS,
    notes: [
      "Prototype d'exemple, sans token Figma.",
      "Les transitions définies apparaîtront comme observées. « Reprendre une commande » reste sans destination.",
    ],
  };
}

export function demoPrototypeAnalysis(frameIds: string[]): {
  screens: Promise<ImportedScreen[]>;
  analysis: Analysis;
  transitions: PrototypeLink[];
} {
  const transitions = DEMO_PROTOTYPE_LINKS.filter((link) =>
    frameIds.includes(link.fromId),
  ).map((link) => ({
    ...link,
    toId: link.toId && frameIds.includes(link.toId) ? link.toId : null,
    toName: link.toId && frameIds.includes(link.toId) ? link.toName : null,
  }));

  const selected = new Set(frameIds);
  const filtered: Analysis = {
    ...demoAnalysis,
    screens: demoAnalysis.screens.filter((screen) => selected.has(screen.id)),
    flows: demoAnalysis.flows.map((flow) => {
      const steps = flow.steps.filter((step) => selected.has(step));
      const names = steps
        .map((id) => demoAnalysis.screens.find((screen) => screen.id === id)?.name)
        .filter(Boolean);
      return {
        ...flow,
        steps,
        rationale: `Frames retenus : ${names.join(" → ")}. Les transitions de prototype priment sur les inférences.`,
      };
    }),
    edges: demoAnalysis.edges.filter((edge) => selected.has(edge.from)),
    findings: demoAnalysis.findings.filter((finding) =>
      finding.relatedScreens.every((id) => selected.has(id)),
    ),
    questions: demoAnalysis.questions.filter((question) =>
      questionMentionsOnlySelected(question, selected),
    ),
    summary: summarizeSelection(frameIds),
  };

  return {
    screens: loadSampleScreens().then((screens) =>
      screens.filter((screen) => selected.has(screen.id)),
    ),
    analysis: filtered,
    transitions,
  };
}

function summarizeSelection(frameIds: string[]): string {
  const names = frameIds
    .map((id) => demoAnalysis.screens.find((screen) => screen.id === id)?.name)
    .filter(Boolean);
  return `Les ${names.length} frame(s) retenus décrivent une partie du parcours Maison Brume : ${names.join(", ")}. Les transitions de prototype sont marquées comme observées. Les destinations absentes de la sélection restent inconnues.`;
}

function questionMentionsOnlySelected(
  question: string,
  selected: Set<string>,
): boolean {
  const mentions: Array<[string, string]> = [
    ["s2", "carte"],
    ["s3", "panier"],
    ["s4", "carte refusée"],
    ["s5", "banque"],
  ];
  return mentions.every(
    ([id, needle]) => selected.has(id) || !question.toLowerCase().includes(needle),
  );
}
