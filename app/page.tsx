"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import NameplateViewer from "@/components/NameplateViewer";
import ParsedFields from "@/components/ParsedFields";
import ProductPanel from "@/components/ProductPanel";
import SampleGrid from "@/components/SampleGrid";
import ServiceRequestForm from "@/components/ServiceRequestForm";
import UploadPanel from "@/components/UploadPanel";
import {
  IconAlert,
  IconMoon,
  IconRefresh,
  IconScan,
  IconSpinner,
  IconSun,
} from "@/components/icons";
import {
  api,
  ApiError,
  type OcrResult,
  type ProductLookup,
  type Sample,
  type ServiceRequest,
} from "@/lib/api";
import { formatMs } from "@/lib/format";

/** 어떤 이미지를 분석했는지 — "다시 분석"에 필요하다 */
type Source =
  | { kind: "sample"; sample: Sample }
  | { kind: "upload"; file: File };

const STEPS = ["이미지 로드", "OCR 분석", "필드 구조화", "제품 조회"] as const;

export default function Page() {
  const [dark, setDark] = useState(false);

  const [samples, setSamples] = useState<Sample[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [source, setSource] = useState<Source | null>(null);
  const [ocrBusy, setOcrBusy] = useState(false);
  const [ocrError, setOcrError] = useState<string | null>(null);
  const [ocr, setOcr] = useState<OcrResult | null>(null);
  const [preprocessed, setPreprocessed] = useState(false);

  const [serial, setSerial] = useState("");
  const [lookup, setLookup] = useState<ProductLookup | null>(null);
  const [lookupBusy, setLookupBusy] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);

  const [receipt, setReceipt] = useState<ServiceRequest | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const resultRef = useRef<HTMLDivElement>(null);

  /* ---------------- 초기화 ---------------- */
  useEffect(() => {
    setDark(document.documentElement.getAttribute("data-theme") === "dark");

    api
      .samples()
      .then(setSamples)
      .catch((err) =>
        setLoadError(
          err instanceof ApiError
            ? err.message
            : "샘플 목록을 불러오지 못했습니다.",
        ),
      );
  }, []);

  function toggleTheme() {
    const next = !dark;
    setDark(next);
    document.documentElement.setAttribute("data-theme", next ? "dark" : "light");
    localStorage.setItem("ocr.theme", next ? "dark" : "light");
  }

  /* ---------------- 제품 조회 ---------------- */
  const runLookup = useCallback(async (value: string) => {
    const query = value.trim();
    if (query.length < 3) return;

    setLookupBusy(true);
    setLookupError(null);
    setReceipt(null);
    setSubmitError(null);
    try {
      setLookup(await api.productBySerial(query));
    } catch (err) {
      setLookup(null);
      setLookupError(
        err instanceof ApiError ? err.message : "제품 조회에 실패했습니다.",
      );
    } finally {
      setLookupBusy(false);
    }
  }, []);

  /* ---------------- OCR 실행 ---------------- */
  const analyze = useCallback(
    async (next: Source, preprocess: boolean) => {
      setSource(next);
      setOcrBusy(true);
      setOcrError(null);
      setOcr(null);
      setLookup(null);
      setLookupError(null);
      setReceipt(null);
      setSubmitError(null);
      setPreprocessed(preprocess);

      try {
        const result =
          next.kind === "sample"
            ? await api.ocrSample(next.sample.id, preprocess)
            : await api.ocrUpload(next.file, preprocess);

        setOcr(result);
        const detected = result.parsed.serialNumber.value ?? "";
        setSerial(detected);

        // 시리얼을 읽었으면 곧바로 제품 DB 를 조회한다 (업무 자동화의 핵심 연결부).
        if (detected) await runLookup(detected);
      } catch (err) {
        setOcrError(
          err instanceof ApiError ? err.message : "OCR 처리에 실패했습니다.",
        );
      } finally {
        setOcrBusy(false);
      }
    },
    [runLookup],
  );

  // 결과가 생기면 해당 영역으로 이동시킨다.
  useEffect(() => {
    if (ocr) resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [ocr]);

  /* ---------------- A/S 접수 ---------------- */
  async function submitRequest(issue: string) {
    if (!lookup?.product) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      setReceipt(
        await api.createServiceRequest({
          productId: lookup.product.id,
          customerId: lookup.customer?.id ?? null,
          issueDescription: issue.trim(),
        }),
      );
    } catch (err) {
      setSubmitError(
        err instanceof ApiError ? err.message : "접수 처리에 실패했습니다.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  function reset() {
    setSource(null);
    setOcr(null);
    setOcrError(null);
    setSerial("");
    setLookup(null);
    setLookupError(null);
    setReceipt(null);
    setSubmitError(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  /* ---------------- 파서가 사용한 줄 강조 ---------------- */
  const highlightIndexes = useMemo(() => {
    const set = new Set<number>();
    if (!ocr) return set;
    const sources = Object.values(ocr.parsed)
      .map((f) => f.sourceText)
      .filter((t): t is string => Boolean(t));
    ocr.rawText.forEach((line, i) => {
      if (sources.some((s) => s === line.text || s.includes(line.text))) set.add(i);
    });
    return set;
  }, [ocr]);

  const activeSampleId = source?.kind === "sample" ? source.sample.id : null;

  return (
    <div className="min-h-dvh bg-canvas">
      {/* ---------------- Header ---------------- */}
      <header className="sticky top-0 z-10 border-b border-line bg-canvas/85 backdrop-blur">
        <div className="mx-auto flex max-w-(--container-measure) items-center gap-3 px-5 py-3">
          <IconScan size={18} className="text-accent" />
          <span className="text-[14.5px] font-semibold">
            OCR A/S 접수 자동화
          </span>
          <span className="rounded-sm border border-line-2 bg-inset px-1.5 py-px text-[11px] text-ink-3">
            Demo
          </span>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="테마 전환"
            className="ml-auto grid size-7 cursor-pointer place-items-center rounded-sm text-ink-2 transition-colors hover:bg-hover hover:text-ink"
          >
            {dark ? <IconSun size={15} /> : <IconMoon size={15} />}
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-(--container-measure) px-5 pb-20">
        {/* ---------------- Step 1. 프로젝트 소개 ---------------- */}
        <section className="py-10">
          <h1 className="font-serif text-[30px] leading-tight font-bold tracking-[-0.015em] sm:text-[36px]">
            OCR 기반 제품 A/S 접수 자동화
          </h1>
          <p className="mt-3 max-w-[46rem] text-[15px] text-ink-2">
            제품 명판에서 모델명과 Serial Number 를 자동으로 인식하고, 제품 DB와
            연결하여 A/S 접수 데이터를 자동 완성합니다. 상담 직원이 명판을 보고
            직접 입력하던 과정을 대체하는 것이 목표입니다.
          </p>

          <ol className="mt-5 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-[13px] text-ink-3">
            {[
              "명판 이미지",
              "OCR",
              "필드 구조화",
              "신뢰도 검증",
              "제품 DB 조회",
              "A/S 접수",
            ].map((label, i, arr) => (
              <li key={label} className="flex items-center gap-2">
                <span className="rounded-sm border border-line bg-inset px-2 py-0.5 text-ink-2">
                  {label}
                </span>
                {i < arr.length - 1 && <span aria-hidden>→</span>}
              </li>
            ))}
          </ol>
        </section>

        {/* ---------------- Step 2. 샘플 선택 ---------------- */}
        <section className="border-t border-line py-8">
          <h2 className="text-[17px] font-semibold">체험할 명판을 선택해주세요</h2>
          <p className="mt-1 mb-5 text-[13.5px] text-ink-2">
            샘플마다 서로 다른 업무 상황(보증기간 내 · 만료 · 낮은 인식 신뢰도 ·
            미등록 제품)이 재현됩니다.
          </p>

          {loadError ? (
            <p
              role="alert"
              className="flex items-start gap-1.5 rounded-md border border-danger-line bg-danger-soft px-3 py-2.5 text-[13.5px] text-danger"
            >
              <IconAlert size={14} className="mt-0.5 shrink-0" />
              {loadError}
            </p>
          ) : samples.length === 0 ? (
            <p className="flex items-center gap-2 text-[13.5px] text-ink-3">
              <IconSpinner size={14} />
              샘플을 불러오는 중…
            </p>
          ) : (
            <SampleGrid
              samples={samples}
              activeId={activeSampleId}
              busyId={ocrBusy && activeSampleId ? activeSampleId : null}
              onSelect={(sample) => analyze({ kind: "sample", sample }, false)}
            />
          )}
        </section>

        {/* ---------------- Step 3. 분석 진행 / 결과 ---------------- */}
        <div ref={resultRef} className="scroll-mt-16">
          {ocrBusy && (
            <section className="border-t border-line py-10">
              <p className="flex items-center gap-2 text-[15px] font-medium">
                <IconSpinner size={16} />
                명판을 분석하고 있습니다.
              </p>
              <ol className="mt-4 flex flex-wrap gap-2">
                {STEPS.map((step) => (
                  <li
                    key={step}
                    className="animate-(--animate-pulse-soft) rounded-md border border-line bg-inset px-2.5 py-1 text-[13px] text-ink-2"
                  >
                    {step}
                  </li>
                ))}
              </ol>
            </section>
          )}

          {ocrError && (
            <section className="border-t border-line py-8">
              <p
                role="alert"
                className="flex items-start gap-1.5 rounded-md border border-danger-line bg-danger-soft px-3 py-2.5 text-[13.5px] text-danger"
              >
                <IconAlert size={14} className="mt-0.5 shrink-0" />
                {ocrError}
              </p>
            </section>
          )}

          {ocr && !ocrBusy && (
            <section className="border-t border-line py-8">
              <header className="mb-5 flex flex-wrap items-center gap-x-3 gap-y-2">
                <h2 className="text-[17px] font-semibold">OCR 분석 결과</h2>
                <span className="text-[13px] text-ink-3">
                  OCR {formatMs(ocr.timing.ocrMs)} · 구조화{" "}
                  {formatMs(ocr.timing.parsingMs)} · 합계{" "}
                  {formatMs(ocr.timing.totalMs)}
                </span>
                {source && (
                  <button
                    type="button"
                    onClick={() => analyze(source, !preprocessed)}
                    className="ml-auto flex cursor-pointer items-center gap-1.5 rounded-md border border-line-2 px-2.5 py-1.5 text-[13px] transition-colors hover:bg-hover"
                    title="확대 · 대비 보정 · 샤프닝을 적용해 다시 인식합니다"
                  >
                    <IconRefresh size={13} />
                    {preprocessed ? "전처리 없이 다시 분석" : "전처리 적용해 다시 분석"}
                  </button>
                )}
              </header>

              {preprocessed && (
                <p className="mb-4 rounded-md border border-accent-line bg-accent-soft px-3 py-2 text-[13px] text-accent">
                  이미지 전처리(확대 · 국소 대비 보정 · 샤프닝)를 적용한 결과입니다.
                  원본 이미지는 그대로 두고 사본에만 적용합니다.
                </p>
              )}

              {ocr.rawText.length === 0 && (
                <p className="mb-4 flex items-start gap-1.5 rounded-md border border-warn-line bg-warn-soft px-3 py-2.5 text-[13.5px] text-warn">
                  <IconAlert size={14} className="mt-0.5 shrink-0" />
                  명판에서 텍스트를 인식하지 못했습니다. 조명이 밝은 환경에서
                  명판 전체가 보이도록 다시 촬영해주세요.
                </p>
              )}

              <div className="grid gap-6 md:grid-cols-2">
                {ocr.imageUrl ? (
                  <NameplateViewer
                    imageUrl={ocr.imageUrl}
                    width={ocr.imageSize.width}
                    height={ocr.imageSize.height}
                    lines={ocr.rawText}
                    highlightIndexes={highlightIndexes}
                  />
                ) : (
                  <div className="rounded-md border border-line bg-inset p-4 text-[13.5px] text-ink-3">
                    업로드한 이미지는 서버에 저장하지 않으므로 원본을 다시
                    보여줄 수 없습니다. 인식된 텍스트만 표시합니다.
                    <ul className="mt-3 divide-y divide-line rounded-md border border-line bg-elevated">
                      {ocr.rawText.map((line, i) => (
                        <li
                          key={i}
                          className="flex items-baseline justify-between gap-3 px-3 py-1.5 text-[13px]"
                        >
                          <span className="font-mono break-all text-ink">
                            {line.text}
                          </span>
                          <span className="shrink-0 tabular-nums">
                            {Math.round(line.confidence * 100)}%
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <ParsedFields
                  parsed={ocr.parsed}
                  serial={serial}
                  onSerialChange={setSerial}
                  onSearch={() => runLookup(serial)}
                  searching={lookupBusy}
                />
              </div>
            </section>
          )}

          {/* ---------------- Step 4. 제품 조회 ---------------- */}
          {ocr && !ocrBusy && (
            <section className="border-t border-line py-8">
              <h2 className="mb-4 text-[17px] font-semibold">제품 조회</h2>

              {lookupBusy && (
                <p className="flex items-center gap-2 text-[13.5px] text-ink-2">
                  <IconSpinner size={14} />
                  제품 DB를 조회하고 있습니다.
                </p>
              )}

              {lookupError && (
                <p
                  role="alert"
                  className="flex items-start gap-1.5 rounded-md border border-danger-line bg-danger-soft px-3 py-2.5 text-[13.5px] text-danger"
                >
                  <IconAlert size={14} className="mt-0.5 shrink-0" />
                  {lookupError}
                </p>
              )}

              {!lookupBusy && !lookupError && lookup && (
                <ProductPanel
                  lookup={lookup}
                  onPickCandidate={(value) => {
                    setSerial(value);
                    runLookup(value);
                  }}
                />
              )}

              {!lookupBusy && !lookupError && !lookup && (
                <p className="text-[13.5px] text-ink-3">
                  Serial Number 를 확인한 뒤 &lsquo;제품 조회&rsquo;를
                  눌러주세요.
                </p>
              )}
            </section>
          )}

          {/* ---------------- Step 5. A/S 접수 ---------------- */}
          {lookup?.found && lookup.product && (
            <section className="border-t border-line py-8">
              <ServiceRequestForm
                product={lookup.product}
                reviewRequired={ocr?.reviewRequired ?? false}
                submitting={submitting}
                error={submitError}
                receipt={receipt}
                onSubmit={submitRequest}
                onReset={reset}
              />
            </section>
          )}
        </div>

        {/* ---------------- Step 6. Experimental 업로드 ---------------- */}
        <section className="border-t border-line py-8">
          <UploadPanel
            busy={ocrBusy}
            onAnalyze={(file) => analyze({ kind: "upload", file }, false)}
          />
        </section>

        {/* ---------------- 고지 ---------------- */}
        <footer className="border-t border-line pt-6 text-[12.5px] leading-relaxed text-ink-3">
          <p>
            본 프로젝트는 실제 업무에서 구현했던 OCR 기반 A/S 접수 자동화 경험을
            포트폴리오 목적으로 재구현한 데모입니다.
          </p>
          <p className="mt-1.5">
            이전 회사의 제품 이미지, 고객 정보 및 내부 데이터는 사용하지
            않았으며, 데모용으로 제작한 삼성 모니터 형식의 명판 샘플과 가상의
            제품 / 고객 데이터를 사용했습니다. 화면에 표시되는 고객명 · 연락처 ·
            Serial Number 는 모두 실재하지 않는 값입니다.
          </p>
        </footer>
      </main>
    </div>
  );
}
