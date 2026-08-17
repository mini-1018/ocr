"use client";

import { useRef, useState } from "react";
import { IconAlert, IconSpinner, IconUpload } from "./icons";

const MAX_MB = 10;
const ACCEPT = "image/jpeg,image/png,image/webp";

export default function UploadPanel({
  busy,
  onAnalyze,
}: {
  busy: boolean;
  onAnalyze: (file: File) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);

  function pick(file: File | undefined) {
    if (!file) return;
    // 서버에서도 다시 검증한다. 여기서는 왕복을 아끼기 위한 1차 확인일 뿐이다.
    if (!ACCEPT.split(",").includes(file.type)) {
      setError("JPG / PNG / WEBP 이미지만 업로드할 수 있습니다.");
      return;
    }
    if (file.size > MAX_MB * 1024 * 1024) {
      setError(`이미지 크기는 최대 ${MAX_MB}MB 까지 업로드할 수 있습니다.`);
      return;
    }
    setError(null);
    setFileName(file.name);
    onAnalyze(file);
  }

  return (
    <section className="rounded-lg border border-line bg-inset p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-[15px] font-semibold">직접 명판 이미지로 테스트</h2>
        <span className="rounded-sm border border-line-2 bg-elevated px-1.5 py-px text-[11px] font-medium text-ink-2">
          Experimental
        </span>
      </div>

      <p className="mt-1.5 text-[13.5px] text-ink-2">
        현재 데모는 삼성 모니터 명판 형식에 맞춰 필드 추출 로직이 최적화되어
        있습니다. 다른 제조사나 다른 종류의 제품 명판에서는 필드 추출 정확도가
        낮을 수 있습니다.
      </p>
      <p className="mt-1 text-[12.5px] text-ink-3">
        업로드한 이미지는 인식 처리 직후 서버에서 삭제되며 저장되지 않습니다.
        (JPG · PNG · WEBP / 최대 {MAX_MB}MB)
      </p>

      <div className="mt-3.5 flex flex-wrap items-center gap-3">
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPT}
          className="hidden"
          onChange={(e) => {
            pick(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={busy}
          className="flex cursor-pointer items-center gap-1.5 rounded-md border border-line-2 bg-elevated px-3.5 py-2 text-[14px] font-medium transition-colors hover:bg-hover disabled:cursor-not-allowed disabled:opacity-45"
        >
          {busy ? <IconSpinner size={14} /> : <IconUpload size={14} />}
          이미지 선택
        </button>
        {fileName && (
          <span className="truncate text-[13px] text-ink-3">{fileName}</span>
        )}
      </div>

      {error && (
        <p
          role="alert"
          className="mt-2.5 flex items-start gap-1.5 text-[13.5px] text-danger"
        >
          <IconAlert size={14} className="mt-0.5 shrink-0" />
          {error}
        </p>
      )}
    </section>
  );
}
