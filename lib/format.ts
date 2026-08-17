import type { FieldStatus, WarrantyStatus } from "./api";

/** 2025-03-15 → 2025.03.15 */
export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const [y, m, d] = value.split("-");
  return d ? `${y}.${m}.${d}` : value;
}

export function formatDateTime(value: string): string {
  const dt = new Date(value.endsWith("Z") ? value : `${value}Z`);
  if (Number.isNaN(dt.getTime())) return value;
  return dt.toLocaleString("ko-KR", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** 0.9231 → 92% */
export function formatConfidence(value: number | null): string {
  if (value === null) return "—";
  return `${Math.round(value * 100)}%`;
}

/** 851 → 0.85초 */
export function formatMs(ms: number): string {
  return ms < 1000 ? `${ms}ms` : `${(ms / 1000).toFixed(2)}초`;
}

/**
 * Serial Number 는 개체를 특정하는 값이라 화면에서 일부를 가린다.
 * 사용자가 원본과 대조할 수 있도록 앞 4자리와 뒤 2자리는 남긴다.
 */
export function maskSerial(serial: string): string {
  if (serial.length <= 6) return "*".repeat(serial.length);
  return `${serial.slice(0, 4)}${"*".repeat(serial.length - 6)}${serial.slice(-2)}`;
}

export const FIELD_STATUS_LABEL: Record<FieldStatus, string> = {
  VALID: "정상",
  REVIEW_REQUIRED: "확인 권장",
  MANUAL_CHECK: "수동 확인 필요",
  NOT_FOUND: "인식 실패",
};

/** 상태별 배지 색. Tailwind 토큰은 globals.css 에 정의돼 있다. */
export const FIELD_STATUS_TONE: Record<FieldStatus, string> = {
  VALID: "border-ok-line bg-ok-soft text-ok",
  REVIEW_REQUIRED: "border-warn-line bg-warn-soft text-warn",
  MANUAL_CHECK: "border-danger-line bg-danger-soft text-danger",
  NOT_FOUND: "border-line-2 bg-inset text-ink-3",
};

export const WARRANTY_LABEL: Record<WarrantyStatus, string> = {
  VALID: "보증기간 내",
  EXPIRED: "보증기간 만료",
  UNKNOWN: "보증정보 없음",
};

export const WARRANTY_TONE: Record<WarrantyStatus, string> = {
  VALID: "border-ok-line bg-ok-soft text-ok",
  EXPIRED: "border-danger-line bg-danger-soft text-danger",
  UNKNOWN: "border-line-2 bg-inset text-ink-3",
};
