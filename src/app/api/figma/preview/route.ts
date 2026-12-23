import { previewDemoPrototype } from "@/lib/demo-prototype";
import { previewFigmaFile } from "@/lib/figma";
import { clientKey, rateLimit } from "@/lib/rate-limit";

export const maxDuration = 60;

export async function POST(request: Request) {
  if (!rateLimit(`preview:${clientKey(request)}`, 10)) {
    return Response.json(
      { error: "Trop de prévisualisations. Réessayez dans une minute." },
      { status: 429 },
    );
  }

  try {
    const body = (await request.json()) as {
      figmaUrl?: string;
      demoPrototype?: boolean;
    };

    if (body.demoPrototype) {
      return Response.json(await previewDemoPrototype());
    }
    if (!body.figmaUrl) {
      return Response.json({ error: "Ajoutez un lien Figma." }, { status: 400 });
    }

    return Response.json(await previewFigmaFile(body.figmaUrl));
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "La prévisualisation a échoué.";
    return Response.json({ error: message }, { status: 400 });
  }
}
