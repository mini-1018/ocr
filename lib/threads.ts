// 대화 스레드 모델.
//
// 이력의 원본은 백엔드(chats 테이블)다 — 로그인하면 GET /chats 로 불러와
// 세션별 스레드로 복원한다. 명판 분석 턴은 payload 로 카드까지 복원된다.

import type { ChatRecord, NameplatePayload } from "./api";

export type TurnMeta = {
  source: "catalog" | "generated" | "action" | "general" | "ocr";
  templateName: string | null;
  elapsedMs: number;
  sql: string | null;
};

export type TurnPending = {
  requestId: number;
  productLabel: string;
  serialNumber: string;
  customerName: string | null;
  issueDescription: string;
  symptomCategory: string | null;
  warrantyStatus: "VALID" | "EXPIRED" | "UNKNOWN";
  warrantyDaysLeft: number | null;
  /** 확정/취소/만료 후 카드가 비활성 상태로 남는다 */
  resolved?: { kind: "confirmed"; receiptNo: string } | { kind: "canceled" } | { kind: "expired" };
};

export type Turn = {
  id: string;
  role: "user" | "assistant";
  text: string;
  at: number;
  /** 서버 chats.id — 스레드 삭제 시 이 id 로 DELETE /chats/{id} 를 부른다 */
  chatId?: number;
  error?: boolean;
  meta?: TurnMeta;
  pending?: TurnPending;
  /** 명판 분석 카드 (source=ocr 턴) */
  nameplate?: NameplatePayload;
};

export type Thread = {
  /** 대화 세션 id. 서버 chats.session_id 와 같은 값 (구 데이터는 날짜 기반 fallback) */
  id: string;
  title: string;
  turns: Turn[];
  updatedAt: number;
};

export const uid = () =>
  `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

/**
 * 백엔드 타임스탬프 → epoch(ms).
 * 서버는 naive UTC 로 보낸다. 타임존 표기가 없으면 JS 가 로컬 시간으로 오해해
 * KST 에서 9시간 어긋나므로 'Z' 를 붙여 UTC 로 해석한다.
 */
export function parseUtc(value: string): number {
  const iso = /(Z|[+-]\d{2}:?\d{2})$/.test(value) ? value : `${value}Z`;
  const t = Date.parse(iso);
  return Number.isNaN(t) ? Date.now() : t;
}

/** 첫 사용자 메시지로 스레드 제목을 만든다. */
export function titleFrom(message: string): string {
  const flat = message.replace(/\s+/g, " ").trim();
  if (!flat) return "새 대화";
  return flat.length > 34 ? `${flat.slice(0, 34)}…` : flat;
}

/** epoch → 그 날짜(로컬 = KST) 기반 스레드 id. session_id 가 없는 구 데이터의 fallback */
export function dayIdOf(at: number): string {
  const d = new Date(at);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `day-${y}-${m}-${day}`;
}

/** 새 대화를 시작할 때 발급하는 세션 id */
export const newSessionId = () => `s-${uid()}`;

/** 서버 이력(최신순 배열)을 대화 세션별 스레드로 재구성한다. */
export function buildThreads(records: ChatRecord[]): Thread[] {
  const bySession = new Map<string, Thread>();

  // 오래된 것부터 넣어야 턴 순서가 시간순이 된다.
  for (const r of [...records].reverse()) {
    const at = parseUtc(r.created_at);
    const key = r.session_id || dayIdOf(at);

    let thread = bySession.get(key);
    if (!thread) {
      thread = { id: key, title: titleFrom(r.request), turns: [], updatedAt: at };
      bySession.set(key, thread);
    }

    thread.turns.push({
      id: `c${r.id}u`,
      chatId: r.id,
      role: "user",
      text: r.request,
      at,
    });
    thread.turns.push({
      id: `c${r.id}a`,
      chatId: r.id,
      role: "assistant",
      text: r.response,
      at,
      meta: r.meta
        ? {
            source: r.meta.source,
            templateName: r.meta.template_name,
            elapsedMs: r.meta.elapsed_ms,
            sql: r.meta.sql,
          }
        : undefined,
      // 명판 카드는 payload 로 복원한다.
      nameplate: r.payload?.kind === "nameplate" ? r.payload : undefined,
      // PENDING 접수 카드는 복원하지 않는다 — 유효시간 5분이라 이력 시점에는 만료됐다.
    });
    thread.updatedAt = Math.max(thread.updatedAt, at);
  }

  return [...bySession.values()].sort((a, b) => b.updatedAt - a.updatedAt);
}

/** 사이드바 그룹 라벨 */
export function groupOf(ts: number): string {
  const d = new Date(ts);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  if (ts >= startOfToday) return "오늘";
  if (ts >= startOfToday - 86400000) return "어제";
  if (ts >= startOfToday - 86400000 * 7) return "지난 7일";
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월`;
}
