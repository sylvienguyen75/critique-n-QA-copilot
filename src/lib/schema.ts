import { z } from "zod";

export const interactiveKindSchema = z.enum([
  "button",
  "link",
  "field",
  "toggle",
  "tab",
  "other",
]);

export const analysisSchema = z.object({
  summary: z.string(),
  screens: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      role: z.string(),
      apparentState: z.string(),
      interactiveElements: z.array(
        z.object({
          label: z.string(),
          kind: interactiveKindSchema,
          required: z.boolean().optional(),
        }),
      ),
      observations: z.array(z.string()),
    }),
  ),
  flows: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      steps: z.array(z.string()),
      confidence: z.enum(["high", "medium", "low"]),
      rationale: z.string(),
    }),
  ),
  edges: z.array(
    z.object({
      from: z.string(),
      to: z.string().nullable(),
      action: z.string(),
      status: z.enum(["observed", "inferred", "unknown"]),
      rationale: z.string(),
    }),
  ),
  findings: z.array(
    z.object({
      id: z.string(),
      kind: z.enum(["observation", "hypothesis"]),
      category: z.enum([
        "missing-screen",
        "missing-state",
        "alternate-path",
        "ambiguity",
        "inconsistency",
        "question",
      ]),
      title: z.string(),
      detail: z.string(),
      whyItMatters: z.string(),
      relatedScreens: z.array(z.string()),
    }),
  ),
  questions: z.array(z.string()),
});

export type Analysis = z.infer<typeof analysisSchema>;

export type ImportedScreen = {
  id: string;
  name: string;
  mediaType: "image/png" | "image/jpeg";
  dataUrl: string;
};

export type PrototypeLink = {
  fromId: string;
  toId: string | null;
  fromName: string;
  toName: string | null;
  action: string;
  trigger: string;
};

export type PreviewFrame = {
  id: string;
  name: string;
  page: string;
  thumbnailDataUrl: string;
};

export type FigmaPreview = {
  mode: "live" | "demo";
  fileName: string;
  frames: PreviewFrame[];
  transitions: PrototypeLink[];
  notes: string[];
};

export type AnalysisResponse = {
  mode: "live" | "demo";
  source: "images" | "figma" | "sample" | "prototype";
  screens: ImportedScreen[];
  analysis: Analysis;
  notes: string[];
  transitions?: PrototypeLink[];
};
