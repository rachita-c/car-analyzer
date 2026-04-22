"use client";

import { useCallback, useMemo, useRef, useState } from "react";

type Severity = "minor" | "moderate" | "severe";

type DamageItem = {
  location: string;
  type: string;
  severity: Severity;
};

type BreakdownItem = {
  item: string;
  low: number;
  high: number;
};

type AnalysisResult = {
  metadata: {
    make: string;
    model: string;
    year_range: string;
    color: string;
    body_style: string;
  };
  damage: {
    summary: string;
    items: DamageItem[];
    airbag_deployment_visible: boolean;
    drivable_assessment:
      | "likely drivable"
      | "questionable"
      | "likely not drivable"
      | "unknown";
  };
  cost_estimate_usd: {
    low: number;
    high: number;
    breakdown: BreakdownItem[];
  };
  confidence: "low" | "medium" | "high";
  notes: string;
};

type ApiResponse =
  | { result: AnalysisResult; model: string; usage?: unknown }
  | { error: string; raw?: string };

const SAMPLE_URLS = [
  {
    label: "Rear-end collision",
    url: "https://images.unsplash.com/photo-1599256872237-5dcc0fbe9668?w=1200",
  },
  {
    label: "Side swipe / scratches",
    url: "https://images.unsplash.com/photo-1605152276897-4f618f831968?w=1200",
  },
];

function formatCurrency(n: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(n);
}

function severityColor(sev: Severity) {
  switch (sev) {
    case "minor":
      return "bg-emerald-100 text-emerald-800 ring-emerald-200";
    case "moderate":
      return "bg-amber-100 text-amber-800 ring-amber-200";
    case "severe":
      return "bg-rose-100 text-rose-800 ring-rose-200";
  }
}

function confidenceColor(c: "low" | "medium" | "high") {
  switch (c) {
    case "low":
      return "bg-rose-100 text-rose-800 ring-rose-200";
    case "medium":
      return "bg-amber-100 text-amber-800 ring-amber-200";
    case "high":
      return "bg-emerald-100 text-emerald-800 ring-emerald-200";
  }
}

export default function Home() {
  const [mode, setMode] = useState<"upload" | "url">("upload");
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [imageUrl, setImageUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rawOnError, setRawOnError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const canSubmit = useMemo(() => {
    if (loading) return false;
    if (mode === "upload") return !!file;
    return imageUrl.trim().length > 0;
  }, [mode, file, imageUrl, loading]);

  const handleFileChange = (f: File | null) => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(f);
    setPreviewUrl(f ? URL.createObjectURL(f) : null);
    setResult(null);
    setError(null);
    setRawOnError(null);
  };

  const handleDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();
      const f = e.dataTransfer.files?.[0];
      if (f && f.type.startsWith("image/")) {
        setMode("upload");
        handleFileChange(f);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [previewUrl],
  );

  const fileToBase64 = (f: File) =>
    new Promise<{ data: string; mediaType: string }>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = reader.result as string;
        // dataUrl: "data:image/jpeg;base64,..."
        const match = /^data:([^;]+);base64,(.*)$/.exec(dataUrl);
        if (!match) return reject(new Error("Could not read file"));
        resolve({ mediaType: match[1], data: match[2] });
      };
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(f);
    });

  const submit = async () => {
    setLoading(true);
    setError(null);
    setRawOnError(null);
    setResult(null);

    try {
      let body: Record<string, string>;
      if (mode === "upload" && file) {
        const { data, mediaType } = await fileToBase64(file);
        body = { imageBase64: data, imageMediaType: mediaType };
      } else if (mode === "url" && imageUrl) {
        body = { imageUrl: imageUrl.trim() };
      } else {
        throw new Error("Nothing to analyze");
      }

      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = (await res.json()) as ApiResponse;

      if (!res.ok || "error" in json) {
        const errMsg = "error" in json ? json.error : `Server ${res.status}`;
        setError(errMsg);
        if ("raw" in json && json.raw) setRawOnError(json.raw);
        return;
      }

      setResult(json.result);
      // If the user submitted a URL, show the preview too.
      if (mode === "url") setPreviewUrl(imageUrl.trim());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  const reset = () => {
    if (previewUrl && file) URL.revokeObjectURL(previewUrl);
    setFile(null);
    setPreviewUrl(null);
    setImageUrl("");
    setResult(null);
    setError(null);
    setRawOnError(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      {/* Header */}
      <header className="mb-8 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-600 text-white">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              className="h-6 w-6"
            >
              <path d="M5 17a2 2 0 104 0 2 2 0 00-4 0zM15 17a2 2 0 104 0 2 2 0 00-4 0z" />
              <path d="M3 17V8l2-4h14l2 4v9h-2M7 17h10" />
            </svg>
          </div>
          <div>
            <h1 className="text-xl font-semibold text-brand-900">ClaimSight</h1>
            <p className="text-xs text-slate-500">
              AI-powered first-notice-of-loss triage
            </p>
          </div>
        </div>
        <span className="rounded-full bg-brand-50 px-3 py-1 text-xs font-medium text-brand-700 ring-1 ring-brand-100">
          Prototype
        </span>
      </header>

      {/* Input card */}
      <section className="rounded-xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
        <div className="mb-4 flex gap-1 rounded-lg bg-slate-100 p-1 text-sm font-medium">
          <button
            onClick={() => setMode("upload")}
            className={`flex-1 rounded-md px-3 py-1.5 transition ${
              mode === "upload"
                ? "bg-white text-brand-700 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Upload photo
          </button>
          <button
            onClick={() => setMode("url")}
            className={`flex-1 rounded-md px-3 py-1.5 transition ${
              mode === "url"
                ? "bg-white text-brand-700 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Paste image URL
          </button>
        </div>

        {mode === "upload" ? (
          <div
            onDrop={handleDrop}
            onDragOver={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onClick={() => fileInputRef.current?.click()}
            className="flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-slate-300 bg-slate-50 px-6 py-10 text-center transition hover:border-brand-500 hover:bg-brand-50"
          >
            <svg
              className="h-10 w-10 text-slate-400"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              strokeWidth="1.5"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5"
              />
            </svg>
            <p className="mt-2 text-sm text-slate-700">
              <span className="font-semibold text-brand-600">Click to upload</span>{" "}
              or drag and drop
            </p>
            <p className="text-xs text-slate-500">
              JPG, PNG, WebP up to ~10 MB
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
            />
            {file && (
              <p className="mt-3 text-sm text-slate-600">
                Selected:{" "}
                <span className="font-medium text-slate-900">{file.name}</span>
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <input
              type="url"
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              placeholder="https://example.com/damaged-car.jpg"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
            />
            <div className="flex flex-wrap gap-2">
              <span className="text-xs text-slate-500">Try:</span>
              {SAMPLE_URLS.map((s) => (
                <button
                  key={s.url}
                  onClick={() => setImageUrl(s.url)}
                  className="rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-700 ring-1 ring-slate-200 hover:bg-slate-200"
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="mt-5 flex items-center gap-3">
          <button
            onClick={submit}
            disabled={!canSubmit}
            className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            {loading ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                Analyzing...
              </>
            ) : (
              <>
                <svg
                  className="h-4 w-4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  viewBox="0 0 24 24"
                >
                  <path d="M13 2L4.5 14h7L10 22l8.5-12h-7L13 2z" />
                </svg>
                Analyze damage
              </>
            )}
          </button>
          {(result || file || imageUrl) && !loading && (
            <button
              onClick={reset}
              className="text-sm text-slate-500 underline-offset-2 hover:text-slate-700 hover:underline"
            >
              Reset
            </button>
          )}
        </div>
      </section>

      {/* Error */}
      {error && (
        <div className="mt-6 rounded-lg bg-rose-50 p-4 text-sm text-rose-800 ring-1 ring-rose-200">
          <p className="font-semibold">Something went wrong</p>
          <p>{error}</p>
          {rawOnError && (
            <details className="mt-2">
              <summary className="cursor-pointer">Model raw output</summary>
              <pre className="mt-2 max-h-48 overflow-auto rounded bg-white p-2 text-xs text-slate-800">
                {rawOnError}
              </pre>
            </details>
          )}
        </div>
      )}

      {/* Results */}
      {result && (
        <section className="mt-8 grid gap-6 lg:grid-cols-5">
          {/* Image preview */}
          <div className="lg:col-span-2">
            <div className="overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-slate-200">
              {previewUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={previewUrl}
                  alt="Submitted vehicle"
                  className="h-full w-full object-cover"
                />
              )}
            </div>
          </div>

          {/* Result cards */}
          <div className="space-y-5 lg:col-span-3">
            {/* Vehicle metadata */}
            <div className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
              <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-brand-700">
                <span className="h-2 w-2 rounded-full bg-brand-500" />
                Vehicle
              </h2>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-3">
                <div>
                  <dt className="text-slate-500">Make</dt>
                  <dd className="font-medium text-slate-900">
                    {result.metadata.make || "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Model</dt>
                  <dd className="font-medium text-slate-900">
                    {result.metadata.model || "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Year</dt>
                  <dd className="font-medium text-slate-900">
                    {result.metadata.year_range || "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Color</dt>
                  <dd className="font-medium text-slate-900">
                    {result.metadata.color || "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Body style</dt>
                  <dd className="font-medium text-slate-900">
                    {result.metadata.body_style || "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Confidence</dt>
                  <dd>
                    <span
                      className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ring-1 ${confidenceColor(
                        result.confidence,
                      )}`}
                    >
                      {result.confidence}
                    </span>
                  </dd>
                </div>
              </dl>
            </div>

            {/* Damage */}
            <div className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
              <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-brand-700">
                <span className="h-2 w-2 rounded-full bg-brand-500" />
                Damage assessment
              </h2>
              <p className="mb-4 text-slate-800">{result.damage.summary}</p>
              <ul className="space-y-2">
                {result.damage.items.map((item, i) => (
                  <li
                    key={i}
                    className="flex items-start justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                  >
                    <div>
                      <p className="font-medium text-slate-900">
                        {item.location}
                      </p>
                      <p className="text-slate-600">{item.type}</p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ${severityColor(
                        item.severity,
                      )}`}
                    >
                      {item.severity}
                    </span>
                  </li>
                ))}
              </ul>
              <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-md bg-slate-50 px-3 py-2 ring-1 ring-slate-200">
                  <p className="text-slate-500">Airbag deployment visible</p>
                  <p className="font-medium text-slate-900">
                    {result.damage.airbag_deployment_visible ? "Yes" : "No"}
                  </p>
                </div>
                <div className="rounded-md bg-slate-50 px-3 py-2 ring-1 ring-slate-200">
                  <p className="text-slate-500">Drivable assessment</p>
                  <p className="font-medium capitalize text-slate-900">
                    {result.damage.drivable_assessment}
                  </p>
                </div>
              </div>
            </div>

            {/* Cost */}
            <div className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
              <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-brand-700">
                <span className="h-2 w-2 rounded-full bg-brand-500" />
                Estimated repair cost
              </h2>
              <div className="mb-4 flex items-baseline gap-3">
                <p className="text-3xl font-semibold text-brand-900">
                  {formatCurrency(result.cost_estimate_usd.low)}
                </p>
                <span className="text-slate-400">–</span>
                <p className="text-3xl font-semibold text-brand-900">
                  {formatCurrency(result.cost_estimate_usd.high)}
                </p>
              </div>
              {result.cost_estimate_usd.breakdown.length > 0 && (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs uppercase tracking-wide text-slate-500">
                      <th className="pb-2 font-medium">Line item</th>
                      <th className="pb-2 text-right font-medium">Low</th>
                      <th className="pb-2 text-right font-medium">High</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {result.cost_estimate_usd.breakdown.map((b, i) => (
                      <tr key={i}>
                        <td className="py-1.5 text-slate-800">{b.item}</td>
                        <td className="py-1.5 text-right tabular-nums text-slate-700">
                          {formatCurrency(b.low)}
                        </td>
                        <td className="py-1.5 text-right tabular-nums text-slate-700">
                          {formatCurrency(b.high)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              <p className="mt-4 text-xs text-slate-500">
                Estimate based on typical US body-shop labor and parts pricing.
                Final quote requires in-person inspection.
              </p>
            </div>

            {/* Notes */}
            {result.notes && (
              <div className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900 ring-1 ring-amber-200">
                <p className="font-semibold">Adjuster notes</p>
                <p>{result.notes}</p>
              </div>
            )}
          </div>
        </section>
      )}

      <footer className="mt-16 border-t border-slate-200 pt-6 text-center text-xs text-slate-500">
        ClaimSight prototype — built for demonstration purposes. Not a binding
        repair estimate.
      </footer>
    </main>
  );
}
