"use client";

import { useState, useCallback, useRef } from "react";

const MAX_IMAGES = 5;

interface Prediction {
  class: string;
  confidence: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

interface AnalysisResult {
  imageId: string;
  predictions: Prediction[];
  imageWidth: number;
  imageHeight: number;
}

interface UploadedImage {
  id: string;
  file: File;
  preview: string;
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function getImageDimensions(
  src: string
): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.src = src;
  });
}

const CLASS_COLORS: Record<string, string> = {
  dent: "#f59e0b",
  scratch: "#ef4444",
  crack: "#8b5cf6",
  "broken light": "#3b82f6",
  "flat tire": "#ec4899",
  "broken glass": "#06b6d4",
  damage: "#f97316",
};

function getClassColor(cls: string): string {
  const key = cls.toLowerCase();
  for (const [k, v] of Object.entries(CLASS_COLORS)) {
    if (key.includes(k)) return v;
  }
  return "#f59e0b";
}

export default function Home() {
  const [images, setImages] = useState<UploadedImage[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: 0 });
  const [results, setResults] = useState<AnalysisResult[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const addImages = useCallback(
    (files: FileList | File[]) => {
      const incoming = Array.from(files).filter((f) =>
        f.type.startsWith("image/")
      );
      const slots = MAX_IMAGES - images.length;
      const toAdd = incoming.slice(0, slots);

      const newImages: UploadedImage[] = toAdd.map((file) => ({
        id: crypto.randomUUID(),
        file,
        preview: URL.createObjectURL(file),
      }));

      setImages((prev) => [...prev, ...newImages]);
      setResults([]);
      setError(null);
    },
    [images.length]
  );

  const removeImage = useCallback(
    (id: string) => {
      setImages((prev) => {
        const img = prev.find((i) => i.id === id);
        if (img) URL.revokeObjectURL(img.preview);
        return prev.filter((i) => i.id !== id);
      });
      setResults((prev) => prev.filter((r) => r.imageId !== id));
      if (selectedImage === id) setSelectedImage(null);
    },
    [selectedImage]
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragging(false);
      if (e.dataTransfer.files.length > 0) {
        addImages(e.dataTransfer.files);
      }
    },
    [addImages]
  );

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const handleFileSelect = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      if (e.target.files) {
        addImages(e.target.files);
        e.target.value = "";
      }
    },
    [addImages]
  );

  const handleAnalyze = useCallback(async () => {
    setIsAnalyzing(true);
    setResults([]);
    setError(null);
    setProgress({ current: 0, total: images.length });

    const allResults: AnalysisResult[] = [];

    for (let i = 0; i < images.length; i++) {
      setProgress({ current: i + 1, total: images.length });
      const img = images[i];

      try {
        const base64 = await fileToBase64(img.file);
        const dims = await getImageDimensions(img.preview);

        const res = await fetch("/api/analyze", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ image: base64 }),
        });

        if (!res.ok) {
          const data = await res.json();
          throw new Error(data.error || `HTTP ${res.status}`);
        }

        const data = await res.json();

        allResults.push({
          imageId: img.id,
          predictions: data.predictions || [],
          imageWidth: dims.width,
          imageHeight: dims.height,
        });
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : "Unknown error";
        setError(`Failed on image ${i + 1}: ${message}`);
        setIsAnalyzing(false);
        return;
      }
    }

    setResults(allResults);
    setIsAnalyzing(false);
    if (allResults.length > 0) {
      setSelectedImage(allResults[0].imageId);
    }
  }, [images]);

  const spotsLeft = MAX_IMAGES - images.length;
  const hasResults = results.length > 0;
  const selectedResult = results.find((r) => r.imageId === selectedImage);
  const selectedImg = images.find((i) => i.id === selectedImage);

  const totalDamage = results.reduce(
    (sum, r) => sum + r.predictions.length,
    0
  );

  const allClasses = hasResults
    ? Array.from(new Set(results.flatMap((r) => r.predictions.map((p) => p.class))))
    : [];

  return (
    <div className="min-h-screen flex flex-col">
      {/* Header */}
      <header className="border-b border-[var(--border)] bg-[var(--card)]">
        <div className="mx-auto max-w-5xl px-6 py-5 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--primary)] text-white">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
            </svg>
          </div>
          <div>
            <h1 className="text-lg font-semibold tracking-tight">Damage Inspector</h1>
            <p className="text-sm text-[var(--muted)]">AI-powered vehicle damage analysis</p>
          </div>
        </div>
      </header>

      {/* Main */}
      <main className="flex-1 mx-auto w-full max-w-5xl px-6 py-10">
        {/* Upload zone */}
        <div
          onClick={() => spotsLeft > 0 && !isAnalyzing && fileInputRef.current?.click()}
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          className={`
            relative rounded-2xl border-2 border-dashed p-10 text-center transition-all duration-300 ease-out
            ${spotsLeft === 0 || isAnalyzing
              ? "border-[var(--border)] opacity-60 cursor-not-allowed"
              : isDragging
                ? "border-[var(--primary)] bg-[var(--primary-light)] scale-[1.01]"
                : "border-[var(--border)] hover:border-[var(--primary)] hover:bg-[var(--primary-light)]/30 cursor-pointer"
            }
          `}
        >
          <input ref={fileInputRef} type="file" accept="image/*" multiple onChange={handleFileSelect} className="hidden" />
          <div className="flex flex-col items-center gap-4">
            <div className={`flex h-14 w-14 items-center justify-center rounded-2xl transition-colors duration-300 ${isDragging ? "bg-[var(--primary)] text-white" : "bg-[var(--primary-light)] text-[var(--primary)]"}`}>
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="17 8 12 3 7 8" />
                <line x1="12" y1="3" x2="12" y2="15" />
              </svg>
            </div>
            <div>
              <p className="text-base font-medium">
                {spotsLeft === 0 ? "Maximum images reached" : isDragging ? "Drop your images here" : "Drag & drop vehicle images here"}
              </p>
              <p className="mt-1 text-sm text-[var(--muted)]">
                {spotsLeft > 0 ? `or click to browse \u00B7 ${spotsLeft} spot${spotsLeft !== 1 ? "s" : ""} remaining` : "Remove an image to upload more"}
              </p>
            </div>
            <p className="text-xs text-[var(--muted)]">PNG, JPG, or WebP up to 10MB each</p>
          </div>
        </div>

        {/* Image grid */}
        {images.length > 0 && (
          <div className="mt-8">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-[var(--muted)]">Uploaded Images</h2>
              <span className="text-sm text-[var(--muted)]">{images.length}/{MAX_IMAGES}</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-4">
              {images.map((img, i) => {
                const imgResult = results.find((r) => r.imageId === img.id);
                const dmgCount = imgResult?.predictions.length ?? 0;
                const isSelected = selectedImage === img.id;

                return (
                  <div
                    key={img.id}
                    onClick={() => hasResults && setSelectedImage(img.id)}
                    className={`animate-scale-in group relative aspect-square rounded-xl overflow-hidden border-2 bg-[var(--card)] transition-all duration-200
                      ${isSelected ? "border-[var(--primary)] ring-2 ring-[var(--primary)]/30" : "border-[var(--border)]"}
                      ${hasResults ? "cursor-pointer" : ""}
                    `}
                    style={{ animationDelay: `${i * 60}ms` }}
                  >
                    <img src={img.preview} alt={`Vehicle image ${i + 1}`} className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105" />

                    {/* Hover overlay */}
                    {!isAnalyzing && (
                      <div className="absolute inset-0 bg-black/0 group-hover:bg-black/40 transition-all duration-300 flex items-center justify-center">
                        <button
                          onClick={(e) => { e.stopPropagation(); removeImage(img.id); }}
                          className="opacity-0 group-hover:opacity-100 transition-all duration-200 translate-y-1 group-hover:translate-y-0 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-red-600 hover:bg-red-600 hover:text-white shadow-lg"
                          aria-label="Remove image"
                        >
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
                          </svg>
                        </button>
                      </div>
                    )}

                    {/* Scanning overlay */}
                    {isAnalyzing && progress.current === i + 1 && (
                      <div className="absolute inset-0 bg-[var(--primary)]/10 flex items-center justify-center">
                        <div className="absolute inset-0 animate-shimmer bg-gradient-to-r from-transparent via-white/20 to-transparent bg-[length:200%_100%]" />
                        <div className="relative flex h-10 w-10 items-center justify-center rounded-full bg-white/90 shadow-lg">
                          <svg className="animate-spin h-5 w-5 text-[var(--primary)]" viewBox="0 0 24 24" fill="none">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                          </svg>
                        </div>
                      </div>
                    )}

                    {/* Number badge */}
                    <span className="absolute top-2 left-2 flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-[11px] font-medium text-white">{i + 1}</span>

                    {/* Damage count badge */}
                    {imgResult && (
                      <span className={`absolute top-2 right-2 flex h-6 min-w-6 px-1.5 items-center justify-center rounded-full text-[11px] font-bold text-white animate-scale-in ${dmgCount > 0 ? "bg-red-500" : "bg-green-500"}`}>
                        {dmgCount > 0 ? dmgCount : "✓"}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Error */}
        {error && (
          <div className="animate-fade-in mt-6 rounded-xl border border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950/30 p-4 flex items-start gap-3">
            <svg className="mt-0.5 shrink-0 text-red-500" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10" /><line x1="15" y1="9" x2="9" y2="15" /><line x1="9" y1="9" x2="15" y2="15" />
            </svg>
            <div>
              <p className="text-sm font-medium text-red-800 dark:text-red-300">{error}</p>
              <p className="text-xs text-red-600 dark:text-red-400 mt-1">Check that your ROBOFLOW_API_KEY is set in .env.local</p>
            </div>
          </div>
        )}

        {/* Action bar */}
        {images.length > 0 && !hasResults && (
          <div className="animate-fade-in mt-8 flex flex-col sm:flex-row items-center gap-4 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-6">
            <div className="flex-1 text-center sm:text-left">
              {isAnalyzing ? (
                <>
                  <p className="text-sm font-medium">Analyzing image {progress.current} of {progress.total}...</p>
                  <div className="mt-2 h-1.5 w-full max-w-xs rounded-full bg-[var(--border)] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[var(--primary)] transition-all duration-500 ease-out"
                      style={{ width: `${(progress.current / progress.total) * 100}%` }}
                    />
                  </div>
                </>
              ) : (
                <>
                  <p className="text-sm font-medium">{images.length} image{images.length !== 1 ? "s" : ""} ready for analysis</p>
                  <p className="text-xs text-[var(--muted)] mt-0.5">Our AI will detect dents, scratches, cracks, and other damage</p>
                </>
              )}
            </div>
            <button
              onClick={handleAnalyze}
              disabled={isAnalyzing}
              className={`relative flex items-center justify-center gap-2.5 rounded-xl px-7 py-3 text-sm font-semibold text-white transition-all duration-300 ease-out min-w-[200px]
                ${isAnalyzing ? "bg-[var(--primary)]/80 cursor-wait" : "bg-[var(--primary)] hover:bg-[var(--primary-hover)] hover:shadow-lg hover:shadow-blue-500/25 active:scale-[0.97]"}`}
            >
              {isAnalyzing ? (
                <>
                  <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                  Analyzing...
                </>
              ) : (
                <>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
                  </svg>
                  Run Damage Check
                </>
              )}
            </button>
          </div>
        )}

        {/* Results */}
        {hasResults && (
          <div className="animate-fade-in mt-8 space-y-6">
            {/* Summary bar */}
            <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5">
              <div className="flex-1 min-w-[200px]">
                <h2 className="text-sm font-semibold uppercase tracking-wider text-[var(--muted)]">Analysis Complete</h2>
                <p className="mt-1 text-2xl font-bold">
                  {totalDamage} damage area{totalDamage !== 1 ? "s" : ""} detected
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {allClasses.map((cls) => (
                  <span key={cls} className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-white" style={{ backgroundColor: getClassColor(cls) }}>
                    <span className="h-1.5 w-1.5 rounded-full bg-white/60" />
                    {cls}
                  </span>
                ))}
              </div>
              <button
                onClick={() => { setResults([]); setSelectedImage(null); }}
                className="rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-medium transition-colors hover:bg-[var(--primary-light)] hover:border-[var(--primary)]"
              >
                New Analysis
              </button>
            </div>

            {/* Detail view */}
            {selectedResult && selectedImg && (
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] overflow-hidden">
                {/* Image with bounding boxes */}
                <div className="relative bg-black/5 dark:bg-white/5">
                  <div className="relative mx-auto" style={{ maxWidth: 800 }}>
                    <img
                      src={selectedImg.preview}
                      alt="Selected vehicle"
                      className="w-full h-auto block"
                    />
                    {/* Bounding box overlay */}
                    <svg
                      className="absolute inset-0 w-full h-full"
                      viewBox={`0 0 ${selectedResult.imageWidth} ${selectedResult.imageHeight}`}
                      preserveAspectRatio="none"
                    >
                      {selectedResult.predictions.map((pred, i) => {
                        const color = getClassColor(pred.class);
                        const x = pred.x - pred.width / 2;
                        const y = pred.y - pred.height / 2;
                        return (
                          <g key={i}>
                            <rect
                              x={x} y={y}
                              width={pred.width} height={pred.height}
                              fill={color}
                              fillOpacity={0.15}
                              stroke={color}
                              strokeWidth={Math.max(2, selectedResult.imageWidth * 0.003)}
                              rx={4}
                            />
                            <rect
                              x={x} y={y - selectedResult.imageHeight * 0.035}
                              width={Math.max(pred.width * 0.7, selectedResult.imageWidth * 0.15)}
                              height={selectedResult.imageHeight * 0.035}
                              fill={color}
                              rx={2}
                            />
                            <text
                              x={x + 6}
                              y={y - selectedResult.imageHeight * 0.01}
                              fill="white"
                              fontSize={selectedResult.imageHeight * 0.022}
                              fontWeight="600"
                              fontFamily="system-ui, sans-serif"
                            >
                              {pred.class} {Math.round(pred.confidence * 100)}%
                            </text>
                          </g>
                        );
                      })}
                    </svg>
                  </div>
                </div>

                {/* Predictions list */}
                {selectedResult.predictions.length > 0 ? (
                  <div className="p-5 border-t border-[var(--border)]">
                    <h3 className="text-sm font-semibold text-[var(--muted)] mb-3">
                      Detected Damage — Image {images.findIndex((i) => i.id === selectedImage) + 1}
                    </h3>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {selectedResult.predictions.map((pred, i) => (
                        <div key={i} className="flex items-center gap-3 rounded-lg border border-[var(--border)] p-3">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white text-xs font-bold" style={{ backgroundColor: getClassColor(pred.class) }}>
                            {i + 1}
                          </span>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-semibold capitalize">{pred.class}</p>
                            <p className="text-xs text-[var(--muted)]">Confidence: {Math.round(pred.confidence * 100)}%</p>
                          </div>
                          <div className="h-2 w-16 rounded-full bg-[var(--border)] overflow-hidden">
                            <div className="h-full rounded-full transition-all duration-700" style={{ width: `${pred.confidence * 100}%`, backgroundColor: getClassColor(pred.class) }} />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="p-8 text-center border-t border-[var(--border)]">
                    <div className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-green-100 dark:bg-green-900/30 text-green-600 mb-3">
                      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                    </div>
                    <p className="text-sm font-medium">No damage detected</p>
                    <p className="text-xs text-[var(--muted)] mt-1">This image appears to be damage-free</p>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Empty state */}
        {images.length === 0 && (
          <div className="animate-fade-in mt-12 text-center">
            <p className="text-sm text-[var(--muted)]">Upload photos of the vehicle from multiple angles for the best results</p>
            <div className="mt-4 flex justify-center gap-6 text-xs text-[var(--muted)]">
              {["Front view", "Side views", "Close-ups", "Rear view"].map((label) => (
                <span key={label} className="flex items-center gap-1.5">
                  <span className="inline-block h-1.5 w-1.5 rounded-full bg-[var(--primary)]" />
                  {label}
                </span>
              ))}
            </div>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-[var(--border)] py-6">
        <p className="text-center text-xs text-[var(--muted)]">Damage Inspector &middot; AI-powered vehicle damage analysis</p>
      </footer>
    </div>
  );
}
