import { analyzeScreens, hasLiveModel } from "@/lib/analyze";
import { demoAnalysis } from "@/lib/demo-analysis";
import {
  demoPrototypeAnalysis,
  loadSampleScreens,
} from "@/lib/demo-prototype";
import { importSelectedFigmaFrames } from "@/lib/figma";
import {
  ALLOWED_MEDIA_TYPES,
  MAX_FILE_BYTES,
  MAX_SCREENS,
  MAX_TOTAL_BYTES,
  sniffMediaType,
} from "@/lib/limits";
import { applyPrototypeEdges, formatPrototypeLinks } from "@/lib/prototype";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import type {
  AnalysisResponse,
  ImportedScreen,
  PrototypeLink,
} from "@/lib/schema";

export const maxDuration = 60;

async function screensFromForm(form: FormData): Promise<ImportedScreen[]> {
  const files = form.getAll("screens").filter((value) => value instanceof File);
  if (files.length === 0) {
    throw new Error("Ajoutez au moins une capture PNG ou JPG.");
  }
  if (files.length > MAX_SCREENS) {
    throw new Error(`Maximum ${MAX_SCREENS} écrans par analyse.`);
  }

  let total = 0;
  const screens: ImportedScreen[] = [];

  for (const [index, file] of files.entries()) {
    if (file.size > MAX_FILE_BYTES) {
      throw new Error(`${file.name} dépasse 4 Mo.`);
    }
    total += file.size;
    if (total > MAX_TOTAL_BYTES) {
      throw new Error("L'ensemble des images dépasse 18 Mo.");
    }
    if (file.type && !ALLOWED_MEDIA_TYPES.has(file.type)) {
      throw new Error("Seuls les fichiers PNG et JPG sont acceptés.");
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const mediaType = sniffMediaType(bytes);
    if (!mediaType) {
      throw new Error(`${file.name} n'est pas une image PNG ou JPG valide.`);
    }

    screens.push({
      id: `img-${index + 1}`,
      name: file.name.replace(/\.[^.]+$/, "") || `Écran ${index + 1}`,
      mediaType,
      dataUrl: `data:${mediaType};base64,${Buffer.from(bytes).toString("base64")}`,
    });
  }

  return screens;
}

export async function POST(request: Request) {
  if (!rateLimit(clientKey(request))) {
    return Response.json(
      { error: "Trop d'analyses en peu de temps. Réessayez dans une minute." },
      { status: 429 },
    );
  }

  try {
    const contentType = request.headers.get("content-type") ?? "";
    let screens: ImportedScreen[] = [];
    let source: AnalysisResponse["source"] = "images";
    let transitions: PrototypeLink[] = [];
    const notes: string[] = [];
    let forceDemo = false;
    let demoPrototype = false;
    let selectedFrameIds: string[] = [];

    if (contentType.includes("application/json")) {
      const body = (await request.json()) as {
        sample?: boolean;
        figmaUrl?: string;
        demoPrototype?: boolean;
        frameIds?: string[];
      };
      selectedFrameIds = body.frameIds ?? [];

      if (body.sample) {
        screens = await loadSampleScreens();
        source = "sample";
        forceDemo = true;
        notes.push(
          "Parcours d'exemple Maison Brume. L'analyse ci-dessous est un jeu de démonstration, pas un appel modèle.",
        );
      } else if (body.demoPrototype) {
        demoPrototype = true;
        forceDemo = true;
        source = "prototype";
        const ids =
          selectedFrameIds.length > 0
            ? selectedFrameIds
            : ["s1", "s2", "s3", "s4", "s5"];
        const demo = demoPrototypeAnalysis(ids);
        screens = await demo.screens;
        transitions = demo.transitions;
        notes.push(
          "Prototype d'exemple. Les transitions définies sont marquées comme observées.",
        );
      } else if (body.figmaUrl) {
        const imported = await importSelectedFigmaFrames(
          body.figmaUrl,
          selectedFrameIds,
        );
        screens = imported.screens;
        transitions = imported.transitions;
        notes.push(...imported.notes);
        source = "figma";
      } else {
        return Response.json({ error: "Requête incomplète." }, { status: 400 });
      }
    } else {
      screens = await screensFromForm(await request.formData());
    }

    const live = hasLiveModel() && !forceDemo;
    let analysis = live
      ? await analyzeScreens(screens, formatPrototypeLinks(transitions))
      : source === "sample"
        ? demoAnalysis
        : demoPrototype
          ? demoPrototypeAnalysis(
              screens.map((screen) => screen.id),
            ).analysis
          : null;

    if (!analysis) {
      return Response.json(
        {
          error:
            "Aucune clé AI_GATEWAY_API_KEY n'est configurée. Utilisez le parcours ou le prototype d'exemple, ou ajoutez la clé côté serveur.",
        },
        { status: 503 },
      );
    }

    if (transitions.length > 0) {
      analysis = applyPrototypeEdges(analysis, transitions);
    }

    const payload: AnalysisResponse = {
      mode: live ? "live" : "demo",
      source,
      screens,
      analysis,
      notes,
      transitions,
    };
    return Response.json(payload);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "L'analyse a échoué.";
    return Response.json({ error: message }, { status: 400 });
  }
}
