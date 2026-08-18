"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import AuthScreen from "@/components/AuthScreen";
import Composer from "@/components/Composer";
import GuideModal from "@/components/GuideModal";
import NameplateCard from "@/components/NameplateCard";
import NameplateModal from "@/components/NameplateModal";
import RichText from "@/components/RichText";
import SchemaModal from "@/components/SchemaModal";
import Sidebar from "@/components/Sidebar";
import {
  IconArrowRight,
  IconBook,
  IconCheck,
  IconClose,
  IconCopy,
  IconDatabase,
  IconMoon,
  IconScan,
  IconSidebar,
  IconSun,
} from "@/components/icons";
import {
  api,
  ApiError,
  clearToken,
  getToken,
  type ChatRecord,
  type Member,
  type Sample,
} from "@/lib/api";
import {
  buildThreads,
  newSessionId,
  parseUtc,
  titleFrom,
  uid,
  type Thread,
  type Turn,
} from "@/lib/threads";

const SUGGESTIONS = [
  {
    kind: "조회",
    text: "진행 중인 접수 현황 보여줘",
    note: "검수된 쿼리 카탈로그 매칭 (LLM SQL 생성 생략)",
  },
  {
    kind: "재고",
    text: "안전재고 미달 부품 알려줘",
    note: "재주문 필요 부품 판정",
  },
  {
    kind: "통계",
    text: "기사별로 이번 달 완료 건수와 평균 처리일 알려줘",
    note: "조인 + 집계 + 처리시간 계산",
  },
  {
    kind: "통계",
    text: "증상별 접수 분포 알려줘",
    note: "윈도우 함수로 비율까지 계산",
  },
  {
    kind: "조회",
    text: "보증이 30일 안에 끝나는 제품 알려줘",
    note: "만료 임박 안내 대상 추출",
  },
];

/** 응답 경로 배지 라벨 */
const SOURCE_LABEL: Record<string, string> = {
  catalog: "카탈로그 매칭",
  generated: "SQL 생성",
  action: "작업",
  general: "대화",
  ocr: "명판 분석",
};

const ICON_BTN =
  "grid size-7 cursor-pointer place-items-center rounded-sm text-ink-2 transition-colors hover:bg-hover hover:text-ink";

//  Tailwind 의 md 브레이크포인트(48rem = 768px)와 맞춘다.
const MOBILE_QUERY = "(max-width: 767px)";

const isMobile = () =>
  typeof window !== "undefined" && window.matchMedia(MOBILE_QUERY).matches;

type Status = "checking" | "ok" | "down";

/** 스레드에서 가장 최근 명판 분석의 시리얼을 찾는다 (대화 컨텍스트 복원용) */
function lastSerialOf(thread: Thread | null): string | null {
  if (!thread) return null;
  for (let i = thread.turns.length - 1; i >= 0; i--) {
    const np = thread.turns[i].nameplate;
    if (np) return np.ocr.parsed.serialNumber.value;
  }
  return null;
}

export default function Page() {
  const [ready, setReady] = useState(false);
  const [member, setMember] = useState<Member | null>(null);
  const [status, setStatus] = useState<Status>("checking");

  const [threads, setThreads] = useState<Thread[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [collapsed, setCollapsed] = useState(isMobile);
  const [dark, setDark] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [schemaOpen, setSchemaOpen] = useState(false);
  const [nameplateOpen, setNameplateOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  //  'SQL 보기'가 열려 있는 턴 id 집합
  const [sqlOpen, setSqlOpen] = useState<Set<string>>(new Set());
  //  확인/취소 요청이 진행 중인 접수 id (버튼 중복 클릭 방지)
  const [pendingBusy, setPendingBusy] = useState<number | null>(null);
  //  명판 분석 직후의 활성 제품 시리얼 — "이 제품 접수해줘" 를 해석하는 컨텍스트
  const [contextSerial, setContextSerial] = useState<string | null>(null);

  const scrollRef = useRef<HTMLDivElement>(null);

  const active = useMemo(
    () => threads.find((t) => t.id === activeId) ?? null,
    [threads, activeId],
  );

  /* ---------------- 초기화: 토큰 검증 + 서버 스레드 복원 ---------------- */
  useEffect(() => {
    setDark(document.documentElement.getAttribute("data-theme") === "dark");

    const token = getToken();
    if (!token) {
      setStatus("ok");
      setReady(true);
      return;
    }

    api
      .me()
      .then(async (m) => {
        setMember(m);
        setStatus("ok");
        try {
          const restored = buildThreads(await api.chatHistory());
          setThreads(restored);
          setActiveId(restored.length ? restored[0].id : null);
        } catch {
          /* 이력 로드 실패는 치명적이지 않다 — 빈 상태로 시작 */
        }
      })
      .catch((err) => {
        if (err instanceof ApiError && err.status === 0) setStatus("down");
        else {
          clearToken();
          setStatus("ok");
        }
      })
      .finally(() => setReady(true));
  }, []);

  /* ---------------- 스레드 전환 시 컨텍스트 복원 ---------------- */
  useEffect(() => {
    setContextSerial(lastSerialOf(active));
    // active 객체 참조가 아니라 스레드 전환에만 반응한다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId]);

  /* ---------------- 새 메시지 도착 시 하단으로 스크롤 ---------------- */
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [active?.turns.length, busy, analyzing]);

  /* ---------------- 모바일 사이드바 ---------------- */
  useEffect(() => {
    if (member && isMobile()) setCollapsed(true);
  }, [member]);

  useEffect(() => {
    const mq = window.matchMedia(MOBILE_QUERY);
    const onChange = (e: MediaQueryListEvent) => {
      if (e.matches) setCollapsed(true);
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const closeSidebarOnMobile = useCallback(() => {
    if (isMobile()) setCollapsed(true);
  }, []);

  /* ---------------- 공통 액션 ---------------- */
  const toggleTheme = useCallback(() => {
    const next = !dark;
    setDark(next);
    document.documentElement.setAttribute(
      "data-theme",
      next ? "dark" : "light",
    );
    try {
      localStorage.setItem("ocr.theme", next ? "dark" : "light");
    } catch {
      /* noop */
    }
  }, [dark]);

  const afterAuth = useCallback(() => {
    api
      .me()
      .then(async (m) => {
        setMember(m);
        try {
          const restored = buildThreads(await api.chatHistory());
          setThreads(restored);
          setActiveId(restored.length ? restored[0].id : null);
        } catch {
          /* 이력 없이 시작 */
        }
      })
      .catch(() => clearToken());
  }, []);

  const signOut = useCallback(() => {
    clearToken();
    setMember(null);
    setThreads([]);
    setActiveId(null);
    setDraft("");
    setContextSerial(null);
  }, []);

  //  "새 대화" = 새 세션 id 발급. 서버 chats.session_id 로 저장되어 재접속 후에도 분리 복원된다.
  const startNew = useCallback(() => {
    const empty = threads.find((t) => t.turns.length === 0);
    if (empty) {
      setActiveId(empty.id);
    } else {
      const id = newSessionId();
      setThreads((prev) => [
        { id, title: "새 대화", turns: [], updatedAt: Date.now() },
        ...prev,
      ]);
      setActiveId(id);
    }
    setDraft("");
    setContextSerial(null);
  }, [threads]);

  const removeThread = useCallback(
    (id: string) => {
      const target = threads.find((t) => t.id === id);
      const chatIds = [
        ...new Set(
          (target?.turns ?? [])
            .map((x) => x.chatId)
            .filter((x): x is number => typeof x === "number"),
        ),
      ];
      void Promise.allSettled(chatIds.map((cid) => api.deleteChat(cid)));

      setThreads((prev) => {
        const next = prev.filter((t) => t.id !== id);
        if (id === activeId) {
          const sorted = [...next].sort((a, b) => b.updatedAt - a.updatedAt);
          setActiveId(sorted.length ? sorted[0].id : null);
        }
        return next;
      });
    },
    [activeId, threads],
  );

  const copyTurn = useCallback((turn: Turn) => {
    navigator.clipboard?.writeText(turn.text).then(
      () => {
        setCopiedId(turn.id);
        setTimeout(() => setCopiedId(null), 1400);
      },
      () => {
        /* 클립보드 권한 없음 — 무시 */
      },
    );
  }, []);

  /* ---------------- 스레드 조작 헬퍼 ---------------- */
  const appendTurns = useCallback(
    (threadId: string, turns: Turn[], firstMessage?: string) => {
      setThreads((prev) => {
        const exists = prev.some((t) => t.id === threadId);
        const base = exists
          ? prev
          : [
              {
                id: threadId,
                title: titleFrom(firstMessage ?? turns[0]?.text ?? "새 대화"),
                turns: [],
                updatedAt: Date.now(),
              },
              ...prev,
            ];
        return base.map((t) =>
          t.id === threadId
            ? {
                ...t,
                title:
                  t.turns.length === 0 && firstMessage
                    ? titleFrom(firstMessage)
                    : t.title,
                turns: [...t.turns, ...turns],
                updatedAt: Date.now(),
              }
            : t,
        );
      });
    },
    [],
  );

  const patchTurn = useCallback(
    (turnId: string, patch: (turn: Turn) => Turn) => {
      setThreads((prev) =>
        prev.map((t) =>
          t.turns.some((x) => x.id === turnId)
            ? {
                ...t,
                turns: t.turns.map((x) => (x.id === turnId ? patch(x) : x)),
              }
            : t,
        ),
      );
    },
    [],
  );

  const appendAssistant = useCallback(
    (threadId: string, text: string, error = false) => {
      appendTurns(threadId, [
        { id: uid(), role: "assistant", text, at: Date.now(), error },
      ]);
    },
    [appendTurns],
  );

  /** 서버 ChatRecord → assistant 턴 */
  const recordToTurn = useCallback((record: ChatRecord): Turn => {
    const p = record.pending_request;
    return {
      id: uid(),
      chatId: record.id,
      role: "assistant",
      text: record.response,
      at: parseUtc(record.created_at),
      meta: record.meta
        ? {
            source: record.meta.source,
            templateName: record.meta.template_name,
            elapsedMs: record.meta.elapsed_ms,
            sql: record.meta.sql,
          }
        : undefined,
      nameplate:
        record.payload?.kind === "nameplate" ? record.payload : undefined,
      pending: p
        ? {
            requestId: p.id,
            productLabel: p.product_label,
            serialNumber: p.serial_number,
            customerName: p.customer_name,
            issueDescription: p.issue_description,
            symptomCategory: p.symptom_category,
            warrantyStatus: p.warranty_status,
            warrantyDaysLeft: p.warranty_days_left,
          }
        : undefined,
    };
  }, []);

  /* ---------------- 메시지 전송 ---------------- */
  const send = useCallback(
    async (raw?: string) => {
      const message = (raw ?? draft).trim();
      if (!message || busy) return;

      const threadId = activeId ?? newSessionId();
      const userTurn: Turn = {
        id: uid(),
        role: "user",
        text: message,
        at: Date.now(),
      };

      setDraft("");
      setBusy(true);
      setActiveId(threadId);
      appendTurns(threadId, [userTurn], message);

      try {
        const record = await api.chat(message, threadId, contextSerial);
        setStatus("ok");
        appendTurns(threadId, [recordToTurn(record)]);
      } catch (err) {
        const isApi = err instanceof ApiError;
        if (isApi && (err as ApiError).status === 0) setStatus("down");
        if (isApi && (err as ApiError).status === 401) {
          clearToken();
          setMember(null);
          setBusy(false);
          return;
        }
        appendTurns(threadId, [
          {
            id: uid(),
            role: "assistant",
            text: isApi
              ? (err as ApiError).message
              : "응답을 받지 못했습니다. 잠시 후 다시 시도해 주세요.",
            at: Date.now(),
            error: true,
          },
        ]);
      } finally {
        setBusy(false);
      }
    },
    [draft, busy, activeId, contextSerial, appendTurns, recordToTurn],
  );

  /* ---------------- 명판 분석 ---------------- */
  const analyze = useCallback(
    async (
      run: (sessionId: string) => Promise<ChatRecord>,
      requestLabel: string,
    ) => {
      if (analyzing) return;
      const threadId = activeId ?? newSessionId();

      setNameplateOpen(false);
      setAnalyzing(true);
      setActiveId(threadId);
      appendTurns(
        threadId,
        [{ id: uid(), role: "user", text: requestLabel, at: Date.now() }],
        requestLabel,
      );

      try {
        const record = await run(threadId);
        setStatus("ok");
        appendTurns(threadId, [recordToTurn(record)]);
        const serial = record.payload?.ocr.parsed.serialNumber.value ?? null;
        setContextSerial(serial);
      } catch (err) {
        const isApi = err instanceof ApiError;
        if (isApi && (err as ApiError).status === 0) setStatus("down");
        if (isApi && (err as ApiError).status === 401) {
          clearToken();
          setMember(null);
          setAnalyzing(false);
          return;
        }
        appendAssistant(
          threadId,
          isApi
            ? (err as ApiError).message
            : "명판 분석에 실패했습니다. 잠시 후 다시 시도해 주세요.",
          true,
        );
      } finally {
        setAnalyzing(false);
      }
    },
    [analyzing, activeId, appendTurns, appendAssistant, recordToTurn],
  );

  const analyzeSample = useCallback(
    (sample: Sample) =>
      analyze(
        (sid) => api.analyzeSample(sample.id, sid),
        `명판 분석: ${sample.name} (${sample.title})`,
      ),
    [analyze],
  );

  const analyzeFile = useCallback(
    (file: File) =>
      analyze(
        (sid) => api.analyzeUpload(file, sid),
        `명판 분석: 직접 업로드 (${file.name})`,
      ),
    [analyze],
  );

  /* ---------------- 접수 확인 카드 ---------------- */
  const resolvePending = useCallback(
    async (turn: Turn, action: "confirm" | "cancel") => {
      if (!turn.pending || turn.pending.resolved || !activeId) return;
      const requestId = turn.pending.requestId;
      setPendingBusy(requestId);
      try {
        if (action === "confirm") {
          const r = await api.confirmServiceRequest(requestId);
          patchTurn(turn.id, (x) => ({
            ...x,
            pending: {
              ...x.pending!,
              resolved: { kind: "confirmed", receiptNo: r.receipt_no ?? "-" },
            },
          }));
          appendAssistant(
            activeId,
            [
              "A/S 접수가 완료되었습니다.",
              `- 접수번호: ${r.receipt_no}`,
              `- 제품: ${turn.pending.productLabel}`,
              `- 상태: 접수 완료 (${r.status})`,
              '기사 배정이 필요하면 "이 접수 ○○○ 기사한테 배정해줘" 라고 말씀해주세요.',
            ].join("\n"),
          );
        } else {
          await api.cancelServiceRequest(requestId);
          patchTurn(turn.id, (x) => ({
            ...x,
            pending: { ...x.pending!, resolved: { kind: "canceled" } },
          }));
          appendAssistant(activeId, "접수가 취소되었습니다.");
        }
      } catch (err) {
        const msg =
          err instanceof ApiError ? err.message : "요청을 처리하지 못했습니다.";
        // 만료된 PENDING 은 백엔드가 자동 취소한다 — 카드도 만료로 고정
        if (msg.includes("유효시간")) {
          patchTurn(turn.id, (x) => ({
            ...x,
            pending: { ...x.pending!, resolved: { kind: "expired" } },
          }));
        }
        appendAssistant(activeId, msg, true);
      } finally {
        setPendingBusy(null);
      }
    },
    [activeId, appendAssistant, patchTurn],
  );

  const toggleSql = useCallback((turnId: string) => {
    setSqlOpen((prev) => {
      const next = new Set(prev);
      if (next.has(turnId)) next.delete(turnId);
      else next.add(turnId);
      return next;
    });
  }, []);

  /* ---------------- 렌더 ---------------- */
  if (!ready) return <div className="min-h-dvh bg-canvas" />;
  if (!member) return <AuthScreen onDone={afterAuth} />;

  const turns = active?.turns ?? [];
  const account = member.name || member.login_id;

  return (
    <div className="flex h-dvh overflow-hidden">
      <Sidebar
        collapsed={collapsed}
        member={member}
        threads={threads}
        activeId={activeId}
        onNew={() => {
          startNew();
          closeSidebarOnMobile();
        }}
        onPick={(id) => {
          setActiveId(id);
          closeSidebarOnMobile();
        }}
        onDelete={removeThread}
        onSignOut={signOut}
        onOpenSchema={() => {
          setSchemaOpen(true);
          closeSidebarOnMobile();
        }}
        onOpenNameplate={() => {
          setNameplateOpen(true);
          closeSidebarOnMobile();
        }}
        onOpenGuide={() => {
          setGuideOpen(true);
          closeSidebarOnMobile();
        }}
      />

      {!collapsed && (
        <div
          onClick={() => setCollapsed(true)}
          aria-hidden
          className="fixed inset-0 z-20 bg-black/30 md:hidden"
        />
      )}

      {schemaOpen && <SchemaModal onClose={() => setSchemaOpen(false)} />}
      {guideOpen && (
        <GuideModal
          onClose={() => setGuideOpen(false)}
          onPickExample={(text) => {
            setGuideOpen(false);
            send(text);
          }}
          onStartNameplate={() => {
            setGuideOpen(false);
            setNameplateOpen(true);
          }}
        />
      )}
      {nameplateOpen && (
        <NameplateModal
          busy={analyzing}
          onClose={() => setNameplateOpen(false)}
          onPickSample={analyzeSample}
          onPickFile={analyzeFile}
        />
      )}

      <main className="flex min-w-0 flex-1 flex-col bg-canvas">
        <header className="flex h-[45px] shrink-0 items-center gap-1 border-b border-line px-3">
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label="사이드바 토글"
            title="사이드바 토글"
            className={ICON_BTN}
          >
            <IconSidebar />
          </button>
          <div className="min-w-0 flex-1 truncate rounded-sm px-1.75 py-0.75 text-[14px] font-medium">
            {active?.title ?? "새 대화"}
          </div>
          <div
            title={status === "down" ? "서버 연결 끊김" : "서버 연결됨"}
            className="flex shrink-0 items-center gap-1.5 rounded-full border border-line py-0.75 pr-2.25 pl-2 text-[12px] text-ink-2 max-sm:border-0 max-sm:px-1"
          >
            <span
              className={`size-1.5 shrink-0 rounded-full ${
                status === "ok"
                  ? "bg-ok"
                  : status === "down"
                    ? "bg-danger"
                    : "bg-ink-3"
              }`}
            />
            <span className="max-sm:hidden">
              {status === "down" ? "서버 연결 끊김" : "서버 연결됨"}
            </span>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="테마 전환"
            title="테마 전환"
            className={ICON_BTN}
          >
            {dark ? <IconSun /> : <IconMoon />}
          </button>
        </header>

        <div className="flex-1 scroll-smooth overflow-y-auto" ref={scrollRef}>
          {turns.length === 0 && !analyzing ? (
            <section className="mx-auto max-w-measure px-14 pt-20 pb-6 max-md:px-5.5">
              <h1 className="mb-2.5 font-serif text-[38px] leading-tight font-bold tracking-[-0.018em] max-md:text-[30px]">
                명판 한 장으로, A/S 업무 전체를.
              </h1>
              <p className="mb-6 max-w-[36rem] text-[15px] text-ink-2">
                제품 명판을 분석해 모델·시리얼을 인식하고 고객·보증 정보를
                자동으로 연결합니다. 접수 현황과 부품 재고는 검수된 쿼리
                카탈로그 또는 실시간 SQL 로 조회되고, 접수·배정·완료 같은 업무는
                확인 절차를 거쳐 검증된 API 로만 처리됩니다.
              </p>

              <div className="mb-8 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setNameplateOpen(true)}
                  className="flex cursor-pointer items-center gap-2 rounded-md bg-ink px-4 py-2.5 text-[14.5px] font-medium text-canvas transition-opacity hover:opacity-85"
                >
                  <IconScan size={15} />
                  명판 분석으로 시작하기
                </button>
                <button
                  type="button"
                  onClick={() => setGuideOpen(true)}
                  className="flex cursor-pointer items-center gap-2 rounded-md border border-line-2 px-4 py-2.5 text-[14.5px] font-medium text-ink-2 transition-colors hover:bg-hover hover:text-ink"
                >
                  <IconBook size={15} />
                  질문 가이드
                </button>
              </div>

              <div className="mb-2 text-[11px] font-semibold tracking-[0.05em] text-ink-3 uppercase">
                이렇게 물어보세요
              </div>
              <div className="border-t border-line">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s.text}
                    type="button"
                    onClick={() => send(s.text)}
                    className="group flex w-full cursor-pointer items-start gap-[11px] border-b border-line py-3.25 pr-2.5 pl-2 text-left transition-colors hover:bg-hover"
                  >
                    <span className="mt-0.5 min-w-[60px] shrink-0 rounded-sm border border-line bg-inset px-1.5 py-0.5 text-center text-[10px] font-semibold tracking-[0.05em] text-ink-3">
                      {s.kind}
                    </span>
                    <span className="min-w-0 flex-1 text-[14.5px]">
                      {s.text}
                      <span className="mt-0.5 block text-[12.5px] text-ink-3">
                        {s.note}
                      </span>
                    </span>
                    <span className="mt-[3px] shrink-0 -translate-x-[3px] text-ink-3 opacity-0 transition group-hover:translate-x-0 group-hover:opacity-100">
                      <IconArrowRight />
                    </span>
                  </button>
                ))}
              </div>
            </section>
          ) : (
            <div className="mx-auto max-w-measure px-14 pt-10 pb-6 max-md:px-5.5">
              {turns.map((turn) => (
                <article key={turn.id} className="group mb-7.5 animate-rise">
                  <div className="mb-[7px] flex items-center gap-2">
                    <span
                      className={`grid size-5 shrink-0 place-items-center rounded-sm text-[10px] font-semibold ${
                        turn.role === "user"
                          ? "border border-line bg-inset text-ink-2"
                          : "bg-ink text-canvas"
                      }`}
                    >
                      {turn.role === "user"
                        ? account.charAt(0).toUpperCase()
                        : "A"}
                    </span>
                    <span className="text-[13px] font-semibold">
                      {turn.role === "user" ? account : "Assistant"}
                    </span>
                    <span className="text-[12px] text-ink-3">
                      {new Date(turn.at).toLocaleTimeString("ko-KR", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                    {turn.meta && (
                      <span
                        className="text-[11px] text-ink-3"
                        title="응답 처리 경로 · 소요 시간"
                      >
                        · {SOURCE_LABEL[turn.meta.source] ?? turn.meta.source}
                        {turn.meta.templateName
                          ? ` — ${turn.meta.templateName}`
                          : ""}{" "}
                        · {(turn.meta.elapsedMs / 1000).toFixed(1)}s
                      </span>
                    )}
                  </div>

                  <div
                    className={`prose-reply pl-7 text-[15.5px] leading-[1.72] wrap-break-word whitespace-pre-wrap ${
                      turn.error ? "text-danger" : ""
                    }`}
                  >
                    <RichText text={turn.text} />
                  </div>

                  {/* 명판 분석 카드 */}
                  {turn.nameplate && (
                    <NameplateCard
                      payload={turn.nameplate}
                      onUseSerial={(serial) => {
                        setContextSerial(serial);
                        setDraft("이 제품 A/S 접수해줘. 증상: ");
                      }}
                      onLookupSerial={(serial) =>
                        send(`시리얼 ${serial} 제품 정보 조회해줘`)
                      }
                    />
                  )}

                  {/* 접수 확인 카드 — LLM 은 준비까지만, 확정은 이 버튼에서만 */}
                  {turn.pending && (
                    <div className="mt-3 ml-7 max-w-104 rounded-lg border border-line-2 bg-elevated shadow-card">
                      <div className="border-b border-line px-4 py-2.5 text-[12px] font-semibold tracking-wider text-ink-3 uppercase">
                        A/S 접수 확인
                      </div>
                      <dl className="grid grid-cols-[64px_1fr] gap-x-3 gap-y-1.5 px-4 py-3 text-[13.5px]">
                        <dt className="text-ink-3">제품</dt>
                        <dd className="m-0">{turn.pending.productLabel}</dd>
                        <dt className="text-ink-3">시리얼</dt>
                        <dd className="m-0 font-mono text-[13px]">
                          {turn.pending.serialNumber}
                        </dd>
                        <dt className="text-ink-3">고객</dt>
                        <dd className="m-0">
                          {turn.pending.customerName ?? "—"}
                        </dd>
                        <dt className="text-ink-3">증상</dt>
                        <dd className="m-0">
                          {turn.pending.issueDescription}
                          {turn.pending.symptomCategory && (
                            <span className="ml-1.5 rounded-sm border border-line bg-inset px-1 py-px text-[10.5px] text-ink-3">
                              {turn.pending.symptomCategory}
                            </span>
                          )}
                        </dd>
                        <dt className="text-ink-3">보증</dt>
                        <dd
                          className={`m-0 font-medium ${
                            turn.pending.warrantyStatus === "VALID"
                              ? "text-ok"
                              : turn.pending.warrantyStatus === "EXPIRED"
                                ? "text-danger"
                                : "text-ink-2"
                          }`}
                        >
                          {turn.pending.warrantyStatus === "VALID"
                            ? `보증기간 내 (무상${
                                turn.pending.warrantyDaysLeft !== null
                                  ? ` · ${turn.pending.warrantyDaysLeft}일 남음`
                                  : ""
                              })`
                            : turn.pending.warrantyStatus === "EXPIRED"
                              ? "보증 만료 (유상 안내 필요)"
                              : "보증정보 없음"}
                        </dd>
                      </dl>
                      <div className="flex items-center gap-2 border-t border-line px-4 py-2.5">
                        {turn.pending.resolved ? (
                          <span
                            className={`text-[12.5px] font-medium ${
                              turn.pending.resolved.kind === "confirmed"
                                ? "text-ok"
                                : "text-ink-3"
                            }`}
                          >
                            {turn.pending.resolved.kind === "confirmed"
                              ? `접수 완료 · ${turn.pending.resolved.receiptNo}`
                              : turn.pending.resolved.kind === "canceled"
                                ? "취소됨"
                                : "유효시간 만료"}
                          </span>
                        ) : (
                          <>
                            <button
                              type="button"
                              disabled={pendingBusy === turn.pending.requestId}
                              onClick={() => resolvePending(turn, "confirm")}
                              className="cursor-pointer rounded-md bg-ink px-3.5 py-1.5 text-[13px] font-medium text-canvas transition-opacity hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-45"
                            >
                              {pendingBusy === turn.pending.requestId
                                ? "처리 중…"
                                : "접수 확정"}
                            </button>
                            <button
                              type="button"
                              disabled={pendingBusy === turn.pending.requestId}
                              onClick={() => resolvePending(turn, "cancel")}
                              className="cursor-pointer rounded-md border border-line-2 px-3.5 py-1.5 text-[13px] text-ink-2 transition-colors hover:bg-hover disabled:cursor-not-allowed disabled:opacity-45"
                            >
                              취소
                            </button>
                            <span className="ml-auto text-[11.5px] text-ink-3">
                              5분 내 확인
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  )}

                  {turn.role === "assistant" && !turn.error && (
                    <div className="mt-2 flex gap-0.5 pl-7 opacity-0 transition-opacity group-hover:opacity-100">
                      <button
                        type="button"
                        onClick={() => copyTurn(turn)}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-sm px-1.75 py-0.75 text-[12px] text-ink-3 transition-colors hover:bg-hover hover:text-ink-2"
                      >
                        {copiedId === turn.id ? <IconCheck /> : <IconCopy />}
                        {copiedId === turn.id ? "복사됨" : "복사"}
                      </button>
                      {turn.meta?.sql && (
                        <button
                          type="button"
                          onClick={() => toggleSql(turn.id)}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-sm px-1.75 py-0.75 text-[12px] text-ink-3 transition-colors hover:bg-hover hover:text-ink-2"
                        >
                          <IconDatabase size={12} />
                          {sqlOpen.has(turn.id) ? "SQL 닫기" : "SQL 보기"}
                        </button>
                      )}
                    </div>
                  )}

                  {turn.meta?.sql && sqlOpen.has(turn.id) && (
                    <pre className="mt-2 ml-7 overflow-x-auto rounded-md border border-line bg-inset px-3.5 py-3 font-mono text-[12px] leading-relaxed text-ink-2">
                      {turn.meta.sql}
                    </pre>
                  )}
                </article>
              ))}

              {(busy || analyzing) && (
                <div className="mb-7.5">
                  <div className="mb-[7px] flex items-center gap-2">
                    <span className="grid size-5 shrink-0 place-items-center rounded-sm bg-ink text-[10px] font-semibold text-canvas">
                      A
                    </span>
                    <span className="text-[13px] font-semibold">Assistant</span>
                  </div>
                  <div className="flex items-center gap-[7px] pl-7 text-[14px] text-ink-3">
                    <span className="inline-flex gap-[3px]">
                      <i className="size-1 animate-blink rounded-full bg-current" />
                      <i className="size-1 animate-blink rounded-full bg-current [animation-delay:0.16s]" />
                      <i className="size-1 animate-blink rounded-full bg-current [animation-delay:0.32s]" />
                    </span>
                    {analyzing
                      ? "명판을 분석하는 중 (OCR → 필드 구조화 → 제품 조회)"
                      : "데이터를 조회하는 중"}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* 컨텍스트 칩 — 명판 분석 직후 '이 제품' 이 가리키는 시리얼 */}
        {contextSerial && (
          <div className="shrink-0 px-14 max-md:px-4">
            <div className="mx-auto flex max-w-measure items-center gap-2">
              <span className="flex items-center gap-1.5 rounded-t-md border border-b-0 border-line bg-inset px-2.5 py-1 text-[11.5px] text-ink-2">
                <IconScan size={11} className="text-accent" />
                분석된 제품:{" "}
                <span className="font-mono text-[11px]">{contextSerial}</span>
                <button
                  type="button"
                  onClick={() => setContextSerial(null)}
                  aria-label="제품 컨텍스트 해제"
                  title="제품 컨텍스트 해제"
                  className="cursor-pointer text-ink-3 transition-colors hover:text-ink"
                >
                  <IconClose size={11} />
                </button>
              </span>
            </div>
          </div>
        )}

        <Composer
          value={draft}
          onChange={setDraft}
          onSend={() => send()}
          busy={busy || analyzing}
        />
      </main>
    </div>
  );
}
