"use client";

import { useState } from "react";
import { assetUrl, type NameplatePayload, type ParsedField } from "@/lib/api";
import { IconAlert, IconCheck, IconScan } from "./icons";

const STATUS_LABEL: Record<string, string> = {
  VALID: "정상",
  REVIEW_REQUIRED: "확인 권장",
  MANUAL_CHECK: "수동 확인",
  NOT_FOUND: "인식 실패",
};

const STATUS_TONE: Record<string, string> = {
  VALID: "border-ok-line bg-ok-soft text-ok",
  REVIEW_REQUIRED: "border-warn-line bg-warn-soft text-warn",
  MANUAL_CHECK: "border-danger-line bg-danger-soft text-danger",
  NOT_FOUND: "border-line-2 bg-inset text-ink-3",
};

const WARRANTY_LABEL: Record<string, string> = {
  VALID: "보증기간 내",
  EXPIRED: "보증 만료",
  UNKNOWN: "보증정보 없음",
};

const WARRANTY_TONE: Record<string, string> = {
  VALID: "border-ok-line bg-ok-soft text-ok",
  EXPIRED: "border-danger-line bg-danger-soft text-danger",
  UNKNOWN: "border-line-2 bg-inset text-ink-3",
};

const pct = (v: number | null) => (v === null ? "—" : `${Math.round(v * 100)}%`);

function FieldRow({ label, field }: { label: string; field: ParsedField }) {
  return (
    <div className="flex items-center gap-2 py-[3px] text-[13px]">
      <span className="w-14 shrink-0 text-ink-3">{label}</span>
      <span className={`min-w-0 flex-1 truncate ${field.value ? "font-mono" : "text-ink-3"}`}>
        {field.value ?? "인식되지 않음"}
      </span>
      {field.value && (
        <span className="w-10 shrink-0 text-right text-[11.5px] tabular-nums text-ink-3">
          {pct(field.confidence)}
        </span>
      )}
      <span
        className={`shrink-0 rounded-sm border px-1 py-px text-[10px] font-medium ${STATUS_TONE[field.status]}`}
      >
        {STATUS_LABEL[field.status]}
      </span>
    </div>
  );
}

/**
 * 채팅 안의 명판 분석 카드.
 * 원본 이미지 위 bounding box(SVG viewBox = 원본 픽셀 좌표) + 필드/신뢰도 + 제품 조회 결과.
 */
export default function NameplateCard({
  payload,
  onUseSerial,
  onLookupSerial,
}: {
  payload: NameplatePayload;
  /** "이 제품으로 접수" — Composer 에 접수 문구를 채운다 */
  onUseSerial: (serial: string) => void;
  /** 혼동 문자 보정 후보 클릭 — 그 시리얼로 재조회 질문을 보낸다 */
  onLookupSerial: (serial: string) => void;
}) {
  const [showBoxes, setShowBoxes] = useState(true);
  const { ocr, lookup } = payload;
  const parsed = ocr.parsed;
  const serial = parsed.serialNumber.value;
  const product = lookup?.product ?? null;

  return (
    <div className="mt-3 ml-7 max-w-[560px] overflow-hidden rounded-lg border border-line-2 bg-elevated shadow-card">
      <div className="flex items-center gap-2 border-b border-line px-4 py-2.5">
        <IconScan size={13} className="text-accent" />
        <span className="text-[12px] font-semibold tracking-wider text-ink-3 uppercase">
          명판 분석
        </span>
        <span className="ml-auto text-[11px] text-ink-3">
          OCR {(ocr.timing.ocrMs / 1000).toFixed(1)}s · 영역 {ocr.rawText.length}개
        </span>
      </div>

      {/* 명판 이미지 + bounding box */}
      {ocr.imageUrl && (
        <div className="border-b border-line p-3">
          <div className="relative overflow-hidden rounded-md border border-line bg-inset">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={assetUrl(ocr.imageUrl)} alt="분석한 명판" className="block w-full" />
            {showBoxes && (
              <svg
                viewBox={`0 0 ${ocr.imageSize.width} ${ocr.imageSize.height}`}
                preserveAspectRatio="none"
                className="pointer-events-none absolute inset-0 size-full"
                aria-hidden
              >
                {ocr.rawText.map((line, i) =>
                  line.box.length < 4 ? null : (
                    <polygon
                      key={i}
                      points={line.box.map((p) => `${p[0]},${p[1]}`).join(" ")}
                      className="fill-accent/10 stroke-accent"
                      strokeWidth={2}
                    />
                  ),
                )}
              </svg>
            )}
          </div>
          <label className="mt-1.5 flex cursor-pointer items-center gap-1.5 text-[11.5px] text-ink-3">
            <input
              type="checkbox"
              checked={showBoxes}
              onChange={(e) => setShowBoxes(e.target.checked)}
              className="cursor-pointer accent-current"
            />
            인식 영역 표시
          </label>
        </div>
      )}

      {/* 구조화 필드 */}
      <div className="border-b border-line px-4 py-2.5">
        <FieldRow label="제조사" field={parsed.manufacturer} />
        <FieldRow label="모델" field={parsed.model} />
        <FieldRow label="모델코드" field={parsed.modelCode} />
        <FieldRow label="시리얼" field={parsed.serialNumber} />
        {ocr.reviewRequired && (
          <p className="mt-1.5 flex items-start gap-1.5 text-[12px] text-warn">
            <IconAlert size={12} className="mt-0.5 shrink-0" />
            인식 신뢰도가 낮은 필드가 있습니다. 원본 명판과 비교해주세요.
          </p>
        )}
      </div>

      {/* 제품 조회 결과 */}
      <div className="px-4 py-3">
        {product ? (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <IconCheck size={13} className="text-ok" />
              <span className="text-[13.5px] font-semibold">{product.productName}</span>
              <span
                className={`rounded-sm border px-1.5 py-px text-[10.5px] font-medium ${WARRANTY_TONE[product.warrantyStatus]}`}
              >
                {WARRANTY_LABEL[product.warrantyStatus]}
                {product.warrantyStatus === "VALID" && product.warrantyDaysLeft !== null
                  ? ` · ${product.warrantyDaysLeft}일`
                  : ""}
              </span>
            </div>
            <dl className="mt-1.5 grid grid-cols-[56px_1fr] gap-x-3 gap-y-0.5 text-[12.5px]">
              <dt className="text-ink-3">고객</dt>
              <dd className="m-0">
                {lookup?.customer
                  ? `${lookup.customer.name}${lookup.customer.phone ? ` · ${lookup.customer.phone}` : ""}`
                  : "—"}
              </dd>
              <dt className="text-ink-3">구매일</dt>
              <dd className="m-0 tabular-nums">{product.purchaseDate ?? "—"}</dd>
              <dt className="text-ink-3">보증종료</dt>
              <dd className="m-0 tabular-nums">{product.warrantyEndDate ?? "—"}</dd>
            </dl>
          </>
        ) : serial ? (
          <div>
            <p className="flex items-start gap-1.5 text-[13px] text-warn">
              <IconAlert size={13} className="mt-0.5 shrink-0" />
              등록된 제품을 찾지 못했습니다. 시리얼을 확인해주세요.
            </p>
            {lookup && lookup.candidates.length > 0 && (
              <div className="mt-2">
                <p className="text-[12px] text-ink-3">
                  혼동 문자(O↔0 등)를 보정한 후보 — 자동 적용하지 않습니다:
                </p>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {lookup.candidates.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => onLookupSerial(c.serialNumber)}
                      className="cursor-pointer rounded-md border border-accent-line bg-accent-soft px-2 py-1 font-mono text-[12px] text-accent transition-opacity hover:opacity-80"
                    >
                      {c.serialNumber}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <p className="flex items-start gap-1.5 text-[13px] text-danger">
            <IconAlert size={13} className="mt-0.5 shrink-0" />
            시리얼 번호를 인식하지 못했습니다. 직접 입력해 조회해주세요.
          </p>
        )}
      </div>

      {/* 액션 */}
      {serial && product && (
        <div className="flex items-center gap-2 border-t border-line px-4 py-2.5">
          <button
            type="button"
            onClick={() => onUseSerial(serial)}
            className="cursor-pointer rounded-md bg-ink px-3 py-1.5 text-[12.5px] font-medium text-canvas transition-opacity hover:opacity-85"
          >
            이 제품으로 접수 작성
          </button>
          <span className="text-[11.5px] text-ink-3">
            증상을 입력하면 접수 확인 카드가 만들어집니다
          </span>
        </div>
      )}
    </div>
  );
}
