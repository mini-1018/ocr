"use client";

import { useState } from "react";
import type { Product, ServiceRequest } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { IconAlert, IconCheck, IconRefresh, IconSpinner } from "./icons";

const PRESETS = [
  "화면이 켜지지 않습니다.",
  "화면에 세로줄이 보입니다.",
  "전원 어댑터에서 소리가 납니다.",
  "특정 각도에서 화면이 깜빡입니다.",
];

export default function ServiceRequestForm({
  product,
  reviewRequired,
  submitting,
  error,
  receipt,
  onSubmit,
  onReset,
}: {
  product: Product;
  /** 핵심 필드 신뢰도가 낮으면 확인 전 접수를 막는다 */
  reviewRequired: boolean;
  submitting: boolean;
  error: string | null;
  receipt: ServiceRequest | null;
  onSubmit: (issue: string) => void;
  onReset: () => void;
}) {
  const [issue, setIssue] = useState("");
  const [acknowledged, setAcknowledged] = useState(false);

  if (receipt) {
    return (
      <div className="rounded-lg border border-ok-line bg-ok-soft p-5">
        <div className="flex items-center gap-2">
          <IconCheck size={18} className="text-ok" />
          <h3 className="text-[15px] font-semibold">{receipt.message}</h3>
        </div>

        <dl className="mt-3 space-y-1.5 text-[14px]">
          <div className="flex gap-3">
            <dt className="w-[72px] shrink-0 text-ink-2">접수번호</dt>
            <dd className="font-mono font-semibold">{receipt.receiptNo}</dd>
          </div>
          <div className="flex gap-3">
            <dt className="w-[72px] shrink-0 text-ink-2">상태</dt>
            <dd>접수 완료 ({receipt.status})</dd>
          </div>
          <div className="flex gap-3">
            <dt className="w-[72px] shrink-0 text-ink-2">접수일시</dt>
            <dd className="tabular-nums">{formatDateTime(receipt.receivedAt)}</dd>
          </div>
          <div className="flex gap-3">
            <dt className="w-[72px] shrink-0 text-ink-2">증상</dt>
            <dd className="min-w-0 break-words">{receipt.issueDescription}</dd>
          </div>
        </dl>

        <button
          type="button"
          onClick={onReset}
          className="mt-4 flex cursor-pointer items-center gap-1.5 rounded-md border border-line-2 bg-elevated px-3.5 py-2 text-[14px] font-medium transition-colors hover:bg-hover"
        >
          <IconRefresh size={14} />
          다른 샘플로 다시 체험하기
        </button>
      </div>
    );
  }

  const blocked = reviewRequired && !acknowledged;
  const canSubmit = issue.trim().length >= 2 && !submitting && !blocked;

  return (
    <div className="rounded-lg border border-line bg-elevated p-5">
      <h3 className="text-[15px] font-semibold">A/S 접수</h3>
      <p className="mt-1 text-[13.5px] text-ink-2">
        {product.productName} · <span className="font-mono">{product.model}</span>{" "}
        제품의 증상을 입력해주세요.
      </p>

      {reviewRequired && (
        <label className="mt-3.5 flex cursor-pointer items-start gap-2 rounded-md border border-warn-line bg-warn-soft px-3 py-2.5 text-[13.5px] text-warn">
          <input
            type="checkbox"
            checked={acknowledged}
            onChange={(e) => setAcknowledged(e.target.checked)}
            className="mt-0.5 cursor-pointer"
          />
          <span>
            인식 신뢰도가 낮은 필드가 있습니다. 위의 제품 정보가 원본 명판과
            일치하는지 확인했습니다.
          </span>
        </label>
      )}

      <div className="mt-3.5 flex flex-wrap gap-1.5">
        {PRESETS.map((preset) => (
          <button
            key={preset}
            type="button"
            onClick={() => setIssue(preset)}
            className="cursor-pointer rounded-full border border-line-2 px-2.5 py-1 text-[12.5px] text-ink-2 transition-colors hover:bg-hover hover:text-ink"
          >
            {preset}
          </button>
        ))}
      </div>

      <textarea
        value={issue}
        onChange={(e) => setIssue(e.target.value)}
        rows={3}
        maxLength={1000}
        placeholder="예) 전원은 들어오는데 화면이 검은 상태로 유지됩니다."
        className="mt-2.5 w-full resize-y rounded-md border border-line-2 bg-inset px-3 py-2.5 text-[14.5px] outline-none transition-colors placeholder:text-ink-3 focus:border-accent focus:bg-elevated focus:ring-2 focus:ring-accent-soft"
      />

      {error && (
        <p
          role="alert"
          className="mt-2.5 flex items-start gap-1.5 rounded-md border border-danger-line bg-danger-soft px-3 py-2 text-[13.5px] text-danger"
        >
          <IconAlert size={14} className="mt-0.5 shrink-0" />
          {error}
        </p>
      )}

      <button
        type="button"
        onClick={() => onSubmit(issue)}
        disabled={!canSubmit}
        className="mt-3 flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-md bg-ink px-3.5 py-2.5 text-[14.5px] font-medium text-canvas transition-opacity hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-45 sm:w-auto"
      >
        {submitting && <IconSpinner size={14} />}
        A/S 접수하기
      </button>
    </div>
  );
}
