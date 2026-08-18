"use client";

import { useEffect, useRef, useState } from "react";
import { api, ApiError, assetUrl, type Sample } from "@/lib/api";
import { IconAlert, IconClose, IconScan, IconSpinner, IconUpload } from "./icons";

const MAX_MB = 10;
const ACCEPT = "image/jpeg,image/png,image/webp";

const SCENARIO_TONE: Record<string, string> = {
  WARRANTY_VALID: "border-ok-line bg-ok-soft text-ok",
  WARRANTY_EXPIRED: "border-danger-line bg-danger-soft text-danger",
  REVIEW_REQUIRED: "border-warn-line bg-warn-soft text-warn",
  PRODUCT_NOT_FOUND: "border-line-2 bg-inset text-ink-2",
};

/**
 * 명판 분석 시작 모달.
 * 메인 플로우는 준비된 샘플 선택이고, 직접 업로드는 Experimental 로 아래에 둔다.
 */
export default function NameplateModal({
  busy,
  onClose,
  onPickSample,
  onPickFile,
}: {
  busy: boolean;
  onClose: () => void;
  onPickSample: (sample: Sample) => void;
  onPickFile: (file: File) => void;
}) {
  const [samples, setSamples] = useState<Sample[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api
      .samples()
      .then(setSamples)
      .catch((err) =>
        setError(err instanceof ApiError ? err.message : "샘플 목록을 불러오지 못했습니다."),
      );
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  function pickFile(file: File | undefined) {
    if (!file) return;
    // 서버에서도 다시 검증한다. 여기서는 왕복을 아끼기 위한 1차 확인.
    if (!ACCEPT.split(",").includes(file.type)) {
      setFileError("JPG / PNG / WEBP 이미지만 업로드할 수 있습니다.");
      return;
    }
    if (file.size > MAX_MB * 1024 * 1024) {
      setFileError(`이미지 크기는 최대 ${MAX_MB}MB 까지 업로드할 수 있습니다.`);
      return;
    }
    setFileError(null);
    onPickFile(file);
  }

  return (
    <div
      className="fixed inset-0 z-40 grid place-items-center bg-black/40 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="명판 분석"
    >
      <div
        className="max-h-[86dvh] w-full max-w-[720px] overflow-y-auto rounded-xl border border-line bg-canvas shadow-pop"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="sticky top-0 flex items-center gap-2 border-b border-line bg-canvas px-5 py-3.5">
          <IconScan size={16} className="text-accent" />
          <h2 className="text-[15px] font-semibold">명판 분석</h2>
          <span className="text-[12.5px] text-ink-3">
            분석 결과가 대화에 카드로 추가됩니다
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="ml-auto grid size-7 cursor-pointer place-items-center rounded-sm text-ink-2 transition-colors hover:bg-hover"
          >
            <IconClose />
          </button>
        </header>

        <div className="p-5">
          <p className="mb-3 text-[13.5px] text-ink-2">
            체험할 명판을 선택하세요. 샘플마다 다른 업무 상황(보증 내 · 만료 · 낮은
            신뢰도 · 미등록)이 재현됩니다.
          </p>

          {error ? (
            <p
              role="alert"
              className="flex items-start gap-1.5 rounded-md border border-danger-line bg-danger-soft px-3 py-2.5 text-[13.5px] text-danger"
            >
              <IconAlert size={14} className="mt-0.5 shrink-0" />
              {error}
            </p>
          ) : !samples ? (
            <p className="flex items-center gap-2 py-6 text-[13.5px] text-ink-3">
              <IconSpinner size={14} />
              샘플을 불러오는 중…
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {samples.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  disabled={busy}
                  onClick={() => onPickSample(s)}
                  className="group cursor-pointer overflow-hidden rounded-lg border border-line bg-elevated text-left transition-colors hover:border-accent-line disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <div className="aspect-[5/2.6] overflow-hidden border-b border-line bg-inset">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={assetUrl(s.imageUrl)}
                      alt={`${s.name} 명판`}
                      className="size-full object-cover transition-transform group-hover:scale-[1.02]"
                      loading="lazy"
                    />
                  </div>
                  <div className="flex flex-col gap-1 p-3">
                    <span className="text-[13.5px] font-semibold">
                      {s.name}
                      <span className="ml-1.5 font-normal text-ink-2">{s.title}</span>
                    </span>
                    <span
                      className={`inline-flex w-fit rounded-sm border px-1.5 py-px text-[10.5px] font-medium ${SCENARIO_TONE[s.scenario] ?? "border-line-2 bg-inset text-ink-2"}`}
                    >
                      {s.description}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}

          {/* Experimental 직접 업로드 — 메인 CTA 보다 시각적 우선순위를 낮춘다 */}
          <div className="mt-5 rounded-lg border border-line bg-inset px-4 py-3.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[13px] font-semibold">직접 이미지로 테스트</span>
              <span className="rounded-sm border border-line-2 bg-elevated px-1.5 py-px text-[10.5px] font-medium text-ink-2">
                Experimental
              </span>
              <input
                ref={inputRef}
                type="file"
                accept={ACCEPT}
                className="hidden"
                onChange={(e) => {
                  pickFile(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => inputRef.current?.click()}
                className="ml-auto flex cursor-pointer items-center gap-1.5 rounded-md border border-line-2 bg-elevated px-2.5 py-1.5 text-[12.5px] font-medium transition-colors hover:bg-hover disabled:cursor-not-allowed disabled:opacity-50"
              >
                {busy ? <IconSpinner size={13} /> : <IconUpload size={13} />}
                이미지 선택
              </button>
            </div>
            <p className="mt-1.5 text-[12px] text-ink-3">
              삼성 모니터 명판 형식에 최적화되어 있어 다른 명판은 정확도가 낮을 수
              있습니다. 업로드 이미지는 처리 직후 삭제되며 저장되지 않습니다. (JPG ·
              PNG · WEBP / 최대 {MAX_MB}MB)
            </p>
            {fileError && (
              <p role="alert" className="mt-1.5 text-[12.5px] text-danger">
                {fileError}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
