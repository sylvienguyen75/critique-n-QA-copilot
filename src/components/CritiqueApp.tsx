"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { buildMarkdownReport } from "@/lib/export-report";
import type {
  AnalysisResponse,
  FigmaPreview,
  ImportedScreen,
} from "@/lib/schema";

type Status = {
  liveAnalysis: boolean;
  figmaImport: boolean;
};

const STEPS = [
  "Importer les écrans",
  "Analyser les écrans",
  "Reconstruire les parcours",
  "Générer l'analyse QA",
];

export function CritiqueApp() {
  const [status, setStatus] = useState<Status | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [figmaUrl, setFigmaUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AnalysisResponse | null>(null);
  const [tab, setTab] = useState<"screens" | "flows" | "qa">("screens");
  const [preview, setPreview] = useState<FigmaPreview | null>(null);
  const [selectedFrames, setSelectedFrames] = useState<string[]>([]);
  const [demoPrototype, setDemoPrototype] = useState(false);
  const resultRef = useRef<HTMLDivElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch("/api/status")
      .then((response) => response.json())
      .then(setStatus)
      .catch(() => setStatus({ liveAnalysis: false, figmaImport: false }));
  }, []);

  const previews = useMemo(
    () =>
      files.map((file) => ({
        name: file.name,
        url: URL.createObjectURL(file),
      })),
    [files],
  );

  useEffect(() => {
    return () => {
      for (const preview of previews) URL.revokeObjectURL(preview.url);
    };
  }, [previews]);

  async function run(request: () => Promise<Response>) {
    setBusy(true);
    setError(null);
    try {
      const response = await request();
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload.error || "L'analyse a échoué.");
      }
      setResult(payload as AnalysisResponse);
      setTab("screens");
      if ((payload as AnalysisResponse).source === "sample") {
        setPreview(null);
        setSelectedFrames([]);
        setDemoPrototype(false);
      }
      requestAnimationFrame(() => {
        resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "L'analyse a échoué.");
      requestAnimationFrame(() => {
        resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    } finally {
      setBusy(false);
    }
  }

  function onFiles(list: FileList | null) {
    if (!list) return;
    const next = [...files, ...Array.from(list)].filter((file) =>
      ["image/png", "image/jpeg"].includes(file.type),
    );
    setFiles(next.slice(0, 12));
  }

  const currentStep = result
    ? 4
    : files.length > 0 || preview
      ? 2
      : 1;

  async function loadPreview(body: { figmaUrl?: string; demoPrototype?: boolean }) {
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const response = await fetch("/api/figma/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload.error || "La prévisualisation a échoué.");
      }
      const next = payload as FigmaPreview;
      setPreview(next);
      setSelectedFrames(next.frames.slice(0, 12).map((frame) => frame.id));
      setDemoPrototype(Boolean(body.demoPrototype));
      requestAnimationFrame(() => {
        previewRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    } catch (caught) {
      setPreview(null);
      setError(
        caught instanceof Error ? caught.message : "La prévisualisation a échoué.",
      );
    } finally {
      setBusy(false);
    }
  }

  function toggleFrame(id: string) {
    setSelectedFrames((current) =>
      current.includes(id)
        ? current.filter((frameId) => frameId !== id)
        : current.length >= 12
          ? current
          : [...current, id],
    );
  }

  function downloadReport() {
    if (!result) return;
    const blob = new Blob([buildMarkdownReport(result)], {
      type: "text/markdown;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "critique-qa.md";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-6xl flex-col px-5 py-8 md:px-8">
      <header className="mb-10 flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
        <div className="max-w-2xl">
          <p className="mb-3 text-xs font-semibold tracking-[0.22em] text-accent uppercase">
            Critique de design
          </p>
          <h1 className="font-serif text-4xl leading-tight text-ink md:text-6xl">
            Parcours
          </h1>
          <p className="mt-4 max-w-xl text-base leading-7 text-muted">
            Déposez des captures ou un lien Figma. L&apos;outil lit ce qui est
            visible, distingue les transitions de prototype des inférences, puis
            sépare les constats des hypothèses à vérifier.
          </p>
        </div>
        <div className="rounded-2xl border border-line bg-paper-2 px-4 py-3 text-sm text-muted">
          {status?.liveAnalysis
            ? "Analyse réelle activée"
            : "Mode démo : le parcours d'exemple fonctionne sans clé"}
          <br />
          {status?.figmaImport
            ? "Import Figma disponible"
            : "Import Figma : token serveur requis"}
        </div>
      </header>

      <ol className="mb-8 grid gap-3 md:grid-cols-4">
        {STEPS.map((label, index) => {
          const step = index + 1;
          const done = result ? step < 4 : step < currentStep;
          const active = result ? step === 4 : step === currentStep;
          return (
            <li
              key={label}
              className={`rounded-2xl border px-4 py-3 ${
                active
                  ? "border-accent bg-paper-2"
                  : done
                    ? "border-ok/40 bg-paper-2"
                    : "border-line bg-transparent"
              }`}
            >
              <span className="text-xs font-semibold tracking-widest text-accent uppercase">
                {done ? "Terminé" : `Étape ${step}`}
              </span>
              <p className="mt-1 text-sm font-medium">{label}</p>
            </li>
          );
        })}
      </ol>

      <section className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div className="rounded-[28px] border border-line bg-paper-2 p-5 shadow-[0_20px_60px_rgba(70,48,24,0.06)]">
          <h2 className="font-serif text-2xl">1. Importer</h2>
          <p className="mt-2 text-sm leading-6 text-muted">
            Aucune spec n&apos;est requise. Les écrans suffisent pour démarrer.
          </p>

          <label
            className="mt-5 flex min-h-40 cursor-pointer flex-col items-center justify-center rounded-3xl border border-dashed border-accent/50 bg-paper px-4 py-8 text-center"
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              onFiles(event.dataTransfer.files);
            }}
          >
            <span className="font-medium">Déposer des PNG ou JPG</span>
            <span className="mt-1 text-sm text-muted">
              Jusqu&apos;à 12 captures, 4 Mo chacune
            </span>
            <input
              className="sr-only"
              type="file"
              accept="image/png,image/jpeg"
              multiple
              onChange={(event) => onFiles(event.target.files)}
            />
          </label>

          {previews.length > 0 && (
            <ul className="mt-4 grid grid-cols-3 gap-2">
              {previews.map((preview) => (
                <li key={preview.url} className="overflow-hidden rounded-xl border border-line">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={preview.url} alt={preview.name} className="h-28 w-full object-cover object-top" />
                </li>
              ))}
            </ul>
          )}

          <div className="mt-5 flex flex-wrap gap-2">
            <button
              className="rounded-full bg-accent px-4 py-2 text-sm font-semibold text-accent-ink disabled:opacity-50"
              disabled={busy || files.length === 0}
              onClick={() =>
                run(() => {
                  const form = new FormData();
                  for (const file of files) form.append("screens", file);
                  return fetch("/api/analyze", { method: "POST", body: form });
                })
              }
            >
              Analyser mes écrans
            </button>
            <button
              className="rounded-full border border-ink px-4 py-2 text-sm font-semibold disabled:opacity-50"
              disabled={busy}
              onClick={() =>
                run(() =>
                  fetch("/api/analyze", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ sample: true }),
                  }),
                )
              }
            >
              Essayer le parcours d&apos;exemple
            </button>
            {files.length > 0 && (
              <button
                className="rounded-full px-3 py-2 text-sm text-muted"
                onClick={() => setFiles([])}
              >
                Vider
              </button>
            )}
          </div>

          <div className="mt-8 border-t border-line pt-5">
            <h3 className="text-sm font-semibold">Lien Figma ou prototype</h3>
            <p className="mt-1 text-sm leading-6 text-muted">
              V2. Prévisualisez les frames, choisissez ceux à analyser, puis
              lisez les transitions réellement définies.
            </p>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <input
                className="min-w-0 flex-1 rounded-full border border-line bg-paper px-4 py-2 text-sm"
                placeholder="https://www.figma.com/design/..."
                value={figmaUrl}
                onChange={(event) => setFigmaUrl(event.target.value)}
              />
              <button
                className="rounded-full border border-ink px-4 py-2 text-sm font-semibold disabled:opacity-50"
                disabled={busy || !figmaUrl}
                onClick={() => loadPreview({ figmaUrl })}
              >
                Prévisualiser Figma
              </button>
            </div>
            <button
              className="mt-3 rounded-full border border-ink px-4 py-2 text-sm font-semibold disabled:opacity-50"
              disabled={busy}
              onClick={() => loadPreview({ demoPrototype: true })}
            >
              Essayer le prototype d&apos;exemple
            </button>

            {preview && (
              <div
                ref={previewRef}
                className="mt-4 rounded-3xl border border-line bg-paper p-4"
              >
                <p className="text-sm font-semibold">{preview.fileName}</p>
                <p className="mt-1 text-sm text-muted">
                  {selectedFrames.length} frame(s) sélectionné(s) ·{" "}
                  {preview.transitions.length} transition(s)
                </p>
                <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {preview.frames.map((frame) => {
                    const checked = selectedFrames.includes(frame.id);
                    return (
                      <li key={frame.id}>
                        <label className="block cursor-pointer overflow-hidden rounded-xl border border-line">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={frame.thumbnailDataUrl}
                            alt={frame.name}
                            className="h-28 w-full object-cover object-top"
                          />
                          <span className="flex items-center gap-2 px-2 py-2 text-xs">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleFrame(frame.id)}
                            />
                            <span>
                              {frame.name}
                              <span className="block text-muted">{frame.page}</span>
                            </span>
                          </span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
                <button
                  className="mt-4 rounded-full bg-accent px-4 py-2 text-sm font-semibold text-accent-ink disabled:opacity-50"
                  disabled={busy || selectedFrames.length === 0}
                  onClick={() =>
                    run(() =>
                      fetch("/api/analyze", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify(
                          demoPrototype
                            ? { demoPrototype: true, frameIds: selectedFrames }
                            : { figmaUrl, frameIds: selectedFrames },
                        ),
                      }),
                    )
                  }
                >
                  Analyser les frames choisis
                </button>
              </div>
            )}
          </div>

          {busy && (
            <p className="mt-4 text-sm text-accent">Analyse en cours…</p>
          )}
          {error && (
            <p className="mt-4 text-sm text-warn" role="alert">
              {error}
            </p>
          )}
        </div>

        <div
          ref={resultRef}
          className="rounded-[28px] border border-line bg-paper-2 p-5"
        >
          {preview && !result ? (
            <PreviewSummary preview={preview} selectedCount={selectedFrames.length} />
          ) : !result ? (
            <EmptyResult error={error} />
          ) : (
            <Results
              result={result}
              tab={tab}
              onTab={setTab}
              onExport={downloadReport}
            />
          )}
        </div>
      </section>
    </div>
  );
}

function PreviewSummary({
  preview,
  selectedCount,
}: {
  preview: FigmaPreview;
  selectedCount: number;
}) {
  return (
    <div className="flex h-full min-h-80 flex-col justify-center">
      <p className="text-xs font-semibold tracking-[0.2em] text-accent uppercase">
        Frames prêts
      </p>
      <h2 className="mt-3 font-serif text-3xl">{preview.fileName}</h2>
      <p className="mt-4 text-sm leading-6 text-muted">
        {selectedCount} frame(s) sélectionné(s), {preview.transitions.length}{" "}
        transition(s) de prototype. Choisissez les écrans à gauche, puis lancez
        l&apos;analyse.
      </p>
    </div>
  );
}

function EmptyResult({ error }: { error: string | null }) {
  return (
    <div className="flex h-full min-h-80 flex-col justify-center">
      <p className="text-xs font-semibold tracking-[0.2em] text-accent uppercase">
        {error ? "Analyse interrompue" : "En attendant les écrans"}
      </p>
      {error && (
        <p className="mt-3 text-sm leading-6 text-warn" role="alert">
          {error}
        </p>
      )}
      <h2 className="mt-3 font-serif text-3xl">Ce que l&apos;outil peut vraiment voir</h2>
      <ul className="mt-5 space-y-3 text-sm leading-6 text-muted">
        <li>Des captures qui semblent appartenir au même parcours.</li>
        <li>Des champs obligatoires apparents, des actions sans cible visible.</li>
        <li>Des variations d&apos;état et des incohérences d&apos;interface.</li>
      </ul>
      <p className="mt-5 text-sm leading-6 text-muted">
        Un état vide, une erreur serveur ou une session expirée restent des
        hypothèses. L&apos;outil les propose, et explique pourquoi les vérifier.
      </p>
    </div>
  );
}

function Results({
  result,
  tab,
  onTab,
  onExport,
}: {
  result: AnalysisResponse;
  tab: "screens" | "flows" | "qa";
  onTab: (tab: "screens" | "flows" | "qa") => void;
  onExport: () => void;
}) {
  const screensById = Object.fromEntries(
    result.screens.map((screen) => [screen.id, screen]),
  );

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold tracking-[0.2em] text-accent uppercase">
            {result.mode === "live" ? "Analyse réelle" : "Analyse de démonstration"}
          </p>
          <h2 className="mt-1 font-serif text-2xl">Résultat</h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
        <button
          className="rounded-full border border-ink px-3 py-1 text-sm font-semibold"
          onClick={onExport}
        >
          Exporter le rapport
        </button>
        <div className="flex rounded-full border border-line p-1 text-sm" role="tablist">
          {(
            [
              ["screens", "Écrans"],
              ["flows", "Parcours"],
              ["qa", "QA"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              role="tab"
              aria-selected={tab === id}
              className={`rounded-full px-3 py-1 ${
                tab === id ? "bg-ink text-paper-2" : "text-muted"
              }`}
              onClick={() => onTab(id)}
            >
              {label}
            </button>
          ))}
        </div>
        </div>
      </div>

      <p className="mt-4 text-sm leading-6 text-muted">{result.analysis.summary}</p>
      {result.notes.map((note) => (
        <p key={note} className="mt-2 text-sm text-muted">
          {note}
        </p>
      ))}

      {tab === "screens" && (
        <div className="mt-5 space-y-4">
          {result.analysis.screens.map((screen) => (
            <ScreenCard
              key={screen.id}
              screen={screen}
              image={screensById[screen.id]}
            />
          ))}
        </div>
      )}

      {tab === "flows" && <FlowPanel result={result} />}
      {tab === "qa" && <QaPanel result={result} />}
    </div>
  );
}

function ScreenCard({
  screen,
  image,
}: {
  screen: AnalysisResponse["analysis"]["screens"][number];
  image?: ImportedScreen;
}) {
  return (
    <article className="grid gap-4 rounded-3xl border border-line bg-paper p-4 md:grid-cols-[120px_1fr]">
      {image && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={image.dataUrl}
          alt={screen.name}
          className="h-40 w-full rounded-2xl object-cover object-top md:h-full"
        />
      )}
      <div>
        <h3 className="font-serif text-xl">{screen.name}</h3>
        <p className="mt-1 text-sm text-muted">{screen.role}</p>
        <p className="mt-2 text-sm">
          <span className="font-semibold">État apparent. </span>
          {screen.apparentState}
        </p>
        <ul className="mt-3 flex flex-wrap gap-2">
          {screen.interactiveElements.map((element) => (
            <li
              key={`${screen.id}-${element.label}`}
              className="rounded-full border border-line px-2 py-1 text-xs"
            >
              {element.label}
              {element.required ? " · requis" : ""}
            </li>
          ))}
        </ul>
        <ul className="mt-3 space-y-1 text-sm text-muted">
          {screen.observations.map((observation) => (
            <li key={observation}>{observation}</li>
          ))}
        </ul>
      </div>
    </article>
  );
}

function FlowPanel({ result }: { result: AnalysisResponse }) {
  return (
    <div className="mt-5 space-y-5">
      {result.analysis.flows.map((flow) => (
        <section key={flow.id} className="rounded-3xl border border-line bg-paper p-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="font-serif text-xl">{flow.name}</h3>
            <span className="text-xs tracking-widest text-muted uppercase">
              confiance {labelConfidence(flow.confidence)}
            </span>
          </div>
          <p className="mt-2 text-sm leading-6 text-muted">{flow.rationale}</p>
          <ol className="mt-4 flex flex-wrap gap-2">
            {flow.steps.map((step, index) => (
              <li key={`${flow.id}-${step}`} className="rounded-full bg-paper-2 px-3 py-1 text-sm">
                {index + 1}. {result.analysis.screens.find((screen) => screen.id === step)?.name ?? step}
              </li>
            ))}
          </ol>
        </section>
      ))}

      <section>
        <h3 className="font-serif text-xl">Actions et destinations</h3>
        <ul className="mt-3 space-y-3">
          {result.analysis.edges.map((edge) => (
            <li key={`${edge.from}-${edge.action}-${edge.to ?? "none"}`} className="rounded-2xl border border-line p-3">
              <p className="text-sm font-semibold">
                {edge.action}
                <span className="ml-2 font-normal text-muted">
                  {labelStatus(edge.status)}
                </span>
              </p>
              <p className="mt-1 text-sm text-muted">{edge.rationale}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function QaPanel({ result }: { result: AnalysisResponse }) {
  const observations = result.analysis.findings.filter(
    (finding) => finding.kind === "observation",
  );
  const hypotheses = result.analysis.findings.filter(
    (finding) => finding.kind === "hypothesis",
  );

  return (
    <div className="mt-5 space-y-6">
      <FindingGroup title="Constats observables" tone="ok" findings={observations} />
      <FindingGroup title="Hypothèses à vérifier" tone="hyp" findings={hypotheses} />
      <section>
        <h3 className="font-serif text-xl">Questions avant le développement</h3>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-6">
          {result.analysis.questions.map((question) => (
            <li key={question}>{question}</li>
          ))}
        </ol>
      </section>
    </div>
  );
}

function FindingGroup({
  title,
  tone,
  findings,
}: {
  title: string;
  tone: "ok" | "hyp";
  findings: AnalysisResponse["analysis"]["findings"];
}) {
  return (
    <section>
      <h3 className={`font-serif text-xl ${tone === "ok" ? "text-ok" : "text-hyp"}`}>
        {title}
      </h3>
      <ul className="mt-3 space-y-3">
        {findings.map((finding) => (
          <li key={finding.id} className="rounded-2xl border border-line bg-paper p-4">
            <p className="font-semibold">{finding.title}</p>
            <p className="mt-2 text-sm leading-6 text-muted">{finding.detail}</p>
            <p className="mt-2 text-sm leading-6">
              <span className="font-semibold">Pourquoi vérifier. </span>
              {finding.whyItMatters}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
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
