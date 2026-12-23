import { MAX_SCREENS } from "./limits";
import type { ImportedScreen } from "./schema";

const FIGMA_HOSTS = new Set(["figma.com", "www.figma.com"]);

type FigmaNode = {
  id: string;
  name: string;
  type: string;
  children?: FigmaNode[];
  interactions?: Array<{
    trigger?: { type?: string };
    actions?: Array<{
      type?: string;
      destinationId?: string | null;
      navigation?: string;
    }>;
  }>;
};

export function parseFigmaUrl(raw: string): { fileKey: string; nodeId?: string } {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("Le lien Figma n'est pas une URL valide.");
  }

  if (!FIGMA_HOSTS.has(url.hostname)) {
    throw new Error("Seuls les liens figma.com sont acceptés.");
  }

  const parts = url.pathname.split("/").filter(Boolean);
  const kind = parts[0];
  const fileKey = parts[1];
  if (!fileKey || !["file", "design", "proto", "board"].includes(kind ?? "")) {
    throw new Error("Impossible de lire la clé du fichier Figma.");
  }

  const nodeParam = url.searchParams.get("node-id") ?? undefined;
  return {
    fileKey,
    nodeId: nodeParam ? nodeParam.replace("-", ":") : undefined,
  };
}

async function figmaGet<T>(path: string, token: string): Promise<T> {
  const response = await fetch(`https://api.figma.com${path}`, {
    headers: { "X-Figma-Token": token },
    cache: "no-store",
  });

  if (response.status === 403 || response.status === 404) {
    throw new Error(
      "Figma refuse l'accès. Vérifiez le token, les droits du fichier et le type de fichier.",
    );
  }
  if (!response.ok) {
    throw new Error(`L'API Figma a répondu ${response.status}.`);
  }
  return (await response.json()) as T;
}

function collectFrames(node: FigmaNode, frames: FigmaNode[] = []): FigmaNode[] {
  if (node.type === "FRAME" || node.type === "COMPONENT") {
    frames.push(node);
    return frames;
  }
  for (const child of node.children ?? []) {
    collectFrames(child, frames);
  }
  return frames;
}

function collectTransitions(node: FigmaNode, lines: string[] = []): string[] {
  for (const interaction of node.interactions ?? []) {
    for (const action of interaction.actions ?? []) {
      if (action.destinationId) {
        lines.push(
          `${node.name} (${node.id}) → ${action.destinationId} via ${interaction.trigger?.type ?? "interaction"}`,
        );
      }
    }
  }
  for (const child of node.children ?? []) {
    collectTransitions(child, lines);
  }
  return lines;
}

export async function importFigmaFile(rawUrl: string): Promise<{
  screens: ImportedScreen[];
  definedTransitions: string[];
  notes: string[];
}> {
  const { fileKey, nodeId } = parseFigmaUrl(rawUrl);
  const token = process.env.FIGMA_ACCESS_TOKEN;
  if (!token) {
    throw new Error(
      "FIGMA_ACCESS_TOKEN n'est pas configuré. L'import d'images reste disponible.",
    );
  }
  const file = await figmaGet<{ name: string; document: FigmaNode }>(
    `/v1/files/${fileKey}?depth=4`,
    token,
  );

  const frames = collectFrames(file.document).slice(0, MAX_SCREENS);
  if (frames.length === 0) {
    throw new Error("Aucun frame exportable n'a été trouvé dans ce fichier.");
  }

  const ids = (nodeId ? frames.filter((frame) => frame.id === nodeId) : frames)
    .map((frame) => frame.id)
    .slice(0, MAX_SCREENS);

  const exportIds = ids.length > 0 ? ids : frames.map((frame) => frame.id);
  const images = await figmaGet<{ images: Record<string, string | null> }>(
    `/v1/images/${fileKey}?ids=${encodeURIComponent(exportIds.join(","))}&format=png&scale=1`,
    token,
  );

  const screens: ImportedScreen[] = [];
  for (const frame of frames) {
    const imageUrl = images.images[frame.id];
    if (!imageUrl) continue;
    if (!imageUrl.startsWith("https://")) continue;
    const imageResponse = await fetch(imageUrl, { cache: "no-store" });
    if (!imageResponse.ok) continue;
    const buffer = Buffer.from(await imageResponse.arrayBuffer());
    screens.push({
      id: frame.id,
      name: frame.name,
      mediaType: "image/png",
      dataUrl: `data:image/png;base64,${buffer.toString("base64")}`,
    });
  }

  if (screens.length === 0) {
    throw new Error("Figma n'a pas pu exporter les frames en images.");
  }

  const definedTransitions = collectTransitions(file.document);
  const notes = [
    `Fichier Figma « ${file.name} » : ${screens.length} frame(s) importée(s).`,
  ];
  if (definedTransitions.length > 0) {
    notes.push(
      `${definedTransitions.length} transition(s) de prototype lue(s) dans le fichier.`,
    );
  } else {
    notes.push(
      "Aucune interaction de prototype n'a été trouvée. Les parcours seront inférés à partir des écrans.",
    );
  }

  return { screens, definedTransitions, notes };
}
