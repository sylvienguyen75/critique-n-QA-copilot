import { MAX_SCREENS } from "./limits";
import type {
  FigmaPreview,
  ImportedScreen,
  PreviewFrame,
  PrototypeLink,
} from "./schema";

const FIGMA_HOSTS = new Set(["figma.com", "www.figma.com"]);

type FigmaNode = {
  id: string;
  name: string;
  type: string;
  children?: FigmaNode[];
  transitionNodeID?: string | null;
  interactions?: Array<{
    trigger?: { type?: string };
    actions?: Array<{
      type?: string;
      destinationId?: string | null;
      navigation?: string;
    }>;
  }>;
};

export function parseFigmaUrl(raw: string): {
  fileKey: string;
  nodeId?: string;
  kind: string;
} {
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
  const kind = parts[0] ?? "";
  const fileKey = parts[1];
  if (!fileKey || !["file", "design", "proto", "board"].includes(kind)) {
    throw new Error("Impossible de lire la clé du fichier Figma.");
  }

  const nodeParam = url.searchParams.get("node-id") ?? undefined;
  return {
    fileKey,
    nodeId: nodeParam ? nodeParam.replace("-", ":") : undefined,
    kind,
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

function isScreenNode(node: FigmaNode): boolean {
  return node.type === "FRAME" || node.type === "COMPONENT";
}

function collectPageFrames(
  document: FigmaNode,
): Array<FigmaNode & { page: string }> {
  const frames: Array<FigmaNode & { page: string }> = [];

  for (const page of document.children ?? []) {
    if (page.type !== "CANVAS") continue;
    walkTopLevel(page, page.name, frames);
  }

  return frames;
}

function walkTopLevel(
  node: FigmaNode,
  page: string,
  frames: Array<FigmaNode & { page: string }>,
) {
  for (const child of node.children ?? []) {
    if (child.type === "SECTION") {
      walkTopLevel(child, page, frames);
      continue;
    }
    if (isScreenNode(child)) {
      frames.push({ ...child, page });
    }
  }
}

function indexNodes(node: FigmaNode, map = new Map<string, FigmaNode>()) {
  map.set(node.id, node);
  for (const child of node.children ?? []) {
    indexNodes(child, map);
  }
  return map;
}

function nearestScreenId(
  nodeId: string,
  nodeMap: Map<string, FigmaNode>,
  screenIds: Set<string>,
  parents: Map<string, string>,
): string | null {
  let current: string | undefined = nodeId;
  while (current) {
    if (screenIds.has(current)) return current;
    current = parents.get(current);
  }
  return nodeMap.has(nodeId) ? null : null;
}

function parentMap(node: FigmaNode, parents = new Map<string, string>()) {
  for (const child of node.children ?? []) {
    parents.set(child.id, node.id);
    parentMap(child, parents);
  }
  return parents;
}

function actionLabel(node: FigmaNode, trigger?: string): string {
  if (node.name && node.type !== "FRAME") return node.name;
  if (trigger === "ON_CLICK") return `Clic sur ${node.name}`;
  return trigger ?? "Interaction";
}

export function collectPrototypeLinks(
  document: FigmaNode,
  selectedIds: string[],
): PrototypeLink[] {
  const nodeMap = indexNodes(document);
  const parents = parentMap(document);
  const selected = new Set(selectedIds);
  const links: PrototypeLink[] = [];

  const visit = (node: FigmaNode) => {
    const fromId = nearestScreenId(node.id, nodeMap, selected, parents);
    if (fromId) {
      const fromName = nodeMap.get(fromId)?.name ?? fromId;

      if (node.transitionNodeID) {
        const toId = nearestScreenId(
          node.transitionNodeID,
          nodeMap,
          selected,
          parents,
        );
        links.push({
          fromId,
          toId,
          fromName,
          toName: toId ? (nodeMap.get(toId)?.name ?? toId) : null,
          action: actionLabel(node),
          trigger: "NAVIGATE",
        });
      }

      for (const interaction of node.interactions ?? []) {
        for (const action of interaction.actions ?? []) {
          const destination = action.destinationId ?? null;
          const toId = destination
            ? nearestScreenId(destination, nodeMap, selected, parents)
            : null;
          links.push({
            fromId,
            toId,
            fromName,
            toName: toId ? (nodeMap.get(toId)?.name ?? toId) : null,
            action: actionLabel(node, interaction.trigger?.type),
            trigger: interaction.trigger?.type ?? action.navigation ?? "interaction",
          });
        }
      }
    }

    for (const child of node.children ?? []) {
      visit(child);
    }
  };

  visit(document);

  const unique = new Map<string, PrototypeLink>();
  for (const link of links) {
    unique.set(`${link.fromId}|${link.toId}|${link.action}|${link.trigger}`, link);
  }
  return [...unique.values()];
}

async function downloadImage(url: string): Promise<string | null> {
  if (!url.startsWith("https://")) return null;
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) return null;
  const buffer = Buffer.from(await response.arrayBuffer());
  return `data:image/png;base64,${buffer.toString("base64")}`;
}

async function exportFrames(
  fileKey: string,
  token: string,
  frameIds: string[],
): Promise<Record<string, string>> {
  if (frameIds.length === 0) return {};
  const images = await figmaGet<{ images: Record<string, string | null> }>(
    `/v1/images/${fileKey}?ids=${encodeURIComponent(frameIds.join(","))}&format=png&scale=1`,
    token,
  );

  const downloaded: Record<string, string> = {};
  for (const id of frameIds) {
    const imageUrl = images.images[id];
    if (!imageUrl) continue;
    const dataUrl = await downloadImage(imageUrl);
    if (dataUrl) downloaded[id] = dataUrl;
  }
  return downloaded;
}

function requireToken(): string {
  const token = process.env.FIGMA_ACCESS_TOKEN;
  if (!token) {
    throw new Error(
      "FIGMA_ACCESS_TOKEN n'est pas configuré. Utilisez le prototype d'exemple, ou ajoutez le token côté serveur.",
    );
  }
  return token;
}

export async function previewFigmaFile(rawUrl: string): Promise<FigmaPreview> {
  const { fileKey, nodeId, kind } = parseFigmaUrl(rawUrl);
  const token = requireToken();
  const file = await figmaGet<{ name: string; document: FigmaNode }>(
    `/v1/files/${fileKey}`,
    token,
  );

  let frames = collectPageFrames(file.document);
  if (nodeId) {
    const focused = frames.filter((frame) => frame.id === nodeId);
    if (focused.length > 0) frames = focused;
  }
  frames = frames.slice(0, 24);

  if (frames.length === 0) {
    throw new Error("Aucun frame de premier niveau n'a été trouvé dans ce fichier.");
  }

  const thumbnails = await exportFrames(
    fileKey,
    token,
    frames.map((frame) => frame.id),
  );

  const previewFrames: PreviewFrame[] = frames
    .filter((frame) => thumbnails[frame.id])
    .map((frame) => ({
      id: frame.id,
      name: frame.name,
      page: frame.page,
      thumbnailDataUrl: thumbnails[frame.id],
    }));

  if (previewFrames.length === 0) {
    throw new Error("Figma n'a pas pu exporter les frames en images.");
  }

  const transitions = collectPrototypeLinks(
    file.document,
    previewFrames.map((frame) => frame.id),
  );

  const notes = [
    `Fichier Figma « ${file.name} » : ${previewFrames.length} frame(s) trouvé(s).`,
    kind === "proto"
      ? "Lien prototype détecté. Les transitions définies seront traitées comme observées."
      : "Les interactions de prototype seront lues si le fichier les expose.",
  ];
  if (transitions.length > 0) {
    notes.push(`${transitions.length} transition(s) de prototype lue(s).`);
  } else {
    notes.push(
      "Aucune interaction de prototype n'a été trouvée. Les parcours seront inférés à partir des écrans.",
    );
  }

  return {
    mode: "live",
    fileName: file.name,
    frames: previewFrames,
    transitions,
    notes,
  };
}

export async function importSelectedFigmaFrames(
  rawUrl: string,
  frameIds: string[],
): Promise<{
  screens: ImportedScreen[];
  transitions: PrototypeLink[];
  notes: string[];
}> {
  const preview = await previewFigmaFile(rawUrl);
  const selected = preview.frames.filter((frame) => frameIds.includes(frame.id));
  if (selected.length === 0) {
    throw new Error("Sélectionnez au moins un frame Figma.");
  }
  if (selected.length > MAX_SCREENS) {
    throw new Error(`Maximum ${MAX_SCREENS} frames par analyse.`);
  }

  const selectedIds = selected.map((frame) => frame.id);
  const { fileKey } = parseFigmaUrl(rawUrl);
  const token = requireToken();
  const file = await figmaGet<{ document: FigmaNode }>(
    `/v1/files/${fileKey}`,
    token,
  );

  return {
    screens: selected.map((frame) => ({
      id: frame.id,
      name: frame.name,
      mediaType: "image/png" as const,
      dataUrl: frame.thumbnailDataUrl,
    })),
    transitions: collectPrototypeLinks(file.document, selectedIds),
    notes: [
      ...preview.notes,
      `${selected.length} frame(s) retenu(s) pour l'analyse.`,
    ],
  };
}
