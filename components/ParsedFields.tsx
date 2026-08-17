"use client";

import type { ParsedField, ParsedNameplate } from "@/lib/api";
import {
  FIELD_STATUS_LABEL,
  FIELD_STATUS_TONE,
  formatConfidence,
} from "@/lib/format";
import { IconAlert, IconSearch, IconSpinner } from "./icons";

const ROWS: { key: keyof ParsedNameplate; label: string; critical: boolean }[] = [
  { key: "manufacturer", label: "제조사", critical: false },
  { key: "model", label: "모델명", critical: true },
  { key: "modelCode", label: "모델코드", critical: true },
  { key: "manufacturedDate", label: "제조일", critical: false },
  { key: "power", label: "정격", critical: false },
];

function ConfidenceBar({ value, status }: { value: number | null; status: string }) {
  const pct = value === null ? 0 : Math.round(value * 100);
  const tone =
    status === "VALID"
      ? "bg-ok"
      : status === "REVIEW_REQUIRED"
        ? "bg-warn"
        : "bg-danger";
  return (
    <div className="h-1 w-full overflow-hidden rounded-full bg-line-2">
      <div className={`h-full ${tone}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

function StatusBadge({ field }: { field: ParsedField }) {
  return (
    <span
      className={`shrink-0 rounded-sm border px-1.5 py-px text-[11px] font-medium ${FIELD_STATUS_TONE[field.status]}`}
    >
      {FIELD_STATUS_LABEL[field.status]}
    </span>
  );
}

export default function ParsedFields({
  parsed,
  serial,
  onSerialChange,
  onSearch,
  searching,
}: {
  parsed: ParsedNameplate;
  /** 사용자가 수정할 수 있는 현재 Serial Number */
  serial: string;
  onSerialChange: (value: string) => void;
  onSearch: () => void;
  searching: boolean;
}) {
  const sn = parsed.serialNumber;
  const edited = serial !== (sn.value ?? "");

  return (
    <div className="space-y-4">
      {/* Serial Number — 제품을 특정하는 값이라 별도로 크게 다룬다 */}
      <section className="rounded-md border border-line bg-inset p-4">
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <h4 className="text-[12px] font-semibold tracking-[0.04em] text-ink-2 uppercase">
            Serial Number
          </h4>
          <div className="flex items-center gap-2">
            <span className="text-[12px] tabular-nums text-ink-3">
              신뢰도 {formatConfidence(sn.confidence)}
            </span>
            <StatusBadge field={sn} />
          </div>
        </div>

        <ConfidenceBar value={sn.confidence} status={sn.status} />

        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <input
            value={serial}
            onChange={(e) => onSerialChange(e.target.value.toUpperCase())}
            onKeyDown={(e) => {
              if (e.key === "Enter") onSearch();
            }}
            placeholder="Serial Number 를 입력하세요"
            aria-label="Serial Number"
            className="w-full rounded-md border border-line-2 bg-elevated px-3 py-2 font-mono text-[15px] tracking-[0.03em] outline-none transition-colors placeholder:font-sans placeholder:text-ink-3 focus:border-accent focus:ring-2 focus:ring-accent-soft"
          />
          <button
            type="button"
            onClick={onSearch}
            disabled={searching || serial.trim().length < 3}
            className="flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-md border border-line-2 bg-elevated px-3.5 py-2 text-[14px] font-medium transition-colors hover:bg-hover disabled:cursor-not-allowed disabled:opacity-45"
          >
            {searching ? <IconSpinner size={14} /> : <IconSearch size={14} />}
            제품 조회
          </button>
        </div>

        {sn.status !== "VALID" && (
          <p className="mt-2.5 flex items-start gap-1.5 text-[13px] text-warn">
            <IconAlert size={14} className="mt-0.5 shrink-0" />
            {sn.status === "NOT_FOUND"
              ? "Serial Number 를 찾지 못했습니다. 명판을 보고 직접 입력해주세요."
              : "인식 정확도가 낮습니다. 원본 명판과 비교해 값을 확인해주세요."}
          </p>
        )}

        {edited && (
          <p className="mt-2 text-[12.5px] text-ink-3">
            OCR 원본:{" "}
            <span className="font-mono">{sn.value ?? "(인식 실패)"}</span> — 값을
            수정했습니다.
          </p>
        )}
      </section>

      {/* 나머지 필드 */}
      <dl className="divide-y divide-line overflow-hidden rounded-md border border-line">
        {ROWS.map(({ key, label, critical }) => {
          const field = parsed[key];
          return (
            <div key={key} className="flex items-center gap-3 px-3.5 py-2.5">
              <dt className="w-[72px] shrink-0 text-[13px] text-ink-2">{label}</dt>
              <dd className="flex min-w-0 flex-1 items-center gap-3">
                <span
                  className={`min-w-0 flex-1 truncate text-[14.5px] ${
                    field.value ? "font-mono" : "text-ink-3"
                  }`}
                  title={field.sourceText ?? undefined}
                >
                  {field.value ?? "인식되지 않음"}
                </span>
                {field.value && (
                  <span className="w-16 shrink-0 text-right text-[12px] tabular-nums text-ink-3">
                    {formatConfidence(field.confidence)}
                  </span>
                )}
                {critical && <StatusBadge field={field} />}
              </dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}
