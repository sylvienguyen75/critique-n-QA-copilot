import { generateText, Output } from "ai";
import { analysisSchema, type Analysis, type ImportedScreen } from "./schema";

const SYSTEM_PROMPT = `Tu es un designer senior et un QA lead. Tu analyses uniquement des captures d'interface.

Règles:
- Distingue toujours ce qui est OBSERVABLE de ce qui est une HYPOTHÈSE.
- N'affirme jamais qu'un état manque simplement parce qu'il n'apparaît pas. Formule-le comme une hypothèse à vérifier, avec la raison.
- Les constats observables: étapes d'un même parcours, champs obligatoires apparents, actions sans écran cible parmi les imports, variations d'état, éléments récurrents, incohérences visuelles.
- Les hypothèses typiques: état vide, erreur de validation, erreur serveur, annulation, retour arrière, interruption, expiration de session, permissions, confirmation, récupération après échec.
- Les identifiants d'écran doivent reprendre exactement ceux fournis.
- Réponds en français.
- Sois concret, utile avant le développement.`;

export function hasLiveModel(): boolean {
  return Boolean(process.env.AI_GATEWAY_API_KEY || process.env.VERCEL_OIDC_TOKEN);
}

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(",")[1];
  if (!base64) {
    throw new Error("Image invalide.");
  }
  return Uint8Array.from(Buffer.from(base64, "base64"));
}

export async function analyzeScreens(
  screens: ImportedScreen[],
  definedTransitions: string[] = [],
): Promise<Analysis> {
  const inventory = screens
    .map((screen, index) => `${index + 1}. id=${screen.id} nom=${screen.name}`)
    .join("\n");

  const transitionNote =
    definedTransitions.length > 0
      ? `Transitions déjà définies dans le prototype. Marque-les comme observées, ne les réinvente pas:\n${definedTransitions.join("\n")}`
      : "Aucune transition de prototype n'a été fournie. Les liens entre écrans restent des inférences.";

  const { output } = await generateText({
    model: process.env.AI_MODEL || "google/gemini-3.8-flash",
    output: Output.object({
      name: "DesignCritique",
      description: "Analyse QA d'un parcours à partir de captures d'écran",
      schema: analysisSchema,
    }),
    messages: [
      {
        role: "user",
        content: [
          {
            type: "text",
            text: `${SYSTEM_PROMPT}

Écrans fournis, dans l'ordre d'import:
${inventory}

${transitionNote}

Pour chaque image, identifie le rôle de l'écran, les éléments interactifs, les actions visibles, l'état apparent, puis reconstruis les parcours probables et l'analyse QA.`,
          },
          ...screens.map((screen) => ({
            type: "file" as const,
            mediaType: screen.mediaType,
            data: dataUrlToBytes(screen.dataUrl),
          })),
        ],
      },
    ],
  });

  if (!output) {
    throw new Error("Le modèle n'a pas renvoyé d'analyse structurée.");
  }

  return output;
}
