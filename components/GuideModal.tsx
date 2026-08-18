"use client";

import { useEffect } from "react";
import { IconClose, IconScan } from "./icons";

/**
 * 기능 안내 — 이 워크스페이스로 무엇을 할 수 있는지 보여준다.
 *
 * 예시 질문은 클릭하면 그대로 전송된다. 데모 방문자가 무엇을 물어봐야 할지
 * 몰라 빈 입력창 앞에서 멈추는 것을 막는 것이 이 화면의 목적이다.
 */

type Group = {
  title: string;
  summary: string;
  /** 이 그룹의 질문이 주로 타는 처리 경로 */
  route: "catalog" | "generated" | "action" | "ocr";
  examples: string[];
};

const ROUTE_BADGE: Record<Group["route"], { label: string; tone: string }> = {
  catalog: {
    label: "카탈로그 매칭",
    tone: "border-accent-line bg-accent-soft text-accent",
  },
  generated: { label: "SQL 생성", tone: "border-line-2 bg-inset text-ink-2" },
  action: {
    label: "업무 실행",
    tone: "border-warn-line bg-warn-soft text-warn",
  },
  ocr: { label: "명판 분석", tone: "border-ok-line bg-ok-soft text-ok" },
};

const GROUPS: Group[] = [
  {
    title: "접수 현황",
    summary: "오늘·기간별 접수, 진행 중인 건, 미배정·지연 건을 확인합니다.",
    route: "catalog",
    examples: [
      "오늘 접수된 A/S 보여줘",
      "진행 중인 접수 보여줘",
      "기사 배정 안 된 접수 보여줘",
      "7일 넘게 처리 안 된 접수 보여줘",
      "상태별 접수 건수 알려줘",
      "두 번 이상 접수된 제품 보여줘",
    ],
  },
  {
    title: "기사 · 배정",
    summary:
      "기사별 담당 물량과 처리 실적을 보고, 접수 건에 기사를 배정합니다.",
    route: "catalog",
    examples: [
      "기사별로 지금 몇 건씩 맡고 있어?",
      "기사별 이번달 완료 건수",
      "박준호 기사 지금 맡은 건 보여줘",
      "기사 목록 보여줘",
    ],
  },
  {
    title: "부품 재고",
    summary:
      "재주문이 필요한 부품과 모델별 호환 부품, 사용량·비용을 조회합니다.",
    route: "catalog",
    examples: [
      "재고 부족한 부품 알려줘",
      "S27C310 호환 부품 재고 알려줘",
      "많이 쓰는 부품 톱10 알려줘",
      "월별 부품 비용 보여줘",
      "패널 부품 검색해줘",
    ],
  },
  {
    title: "제품 · 고객",
    summary:
      "시리얼·고객명으로 제품과 수리 이력을 찾고, 보증 만료 대상을 추립니다.",
    route: "catalog",
    examples: [
      "DEMOA1230001 제품 정보 조회",
      "DEMOA1230001 수리 이력 보여줘",
      "보증 만료 임박 제품 알려줘",
      "홍길동 고객 접수 이력 보여줘",
    ],
  },
  {
    title: "통계 · 비용",
    summary:
      "증상 분포, 평균 처리 기간, 모델별 고장률, 유상 수리 매출을 집계합니다.",
    route: "catalog",
    examples: [
      "증상별 접수 분포 알려줘",
      "평균 수리 기간이 얼마나 돼?",
      "모델별 고장률 보여줘",
      "월별 유상 수리 매출 보여줘",
      "모델별 평균 수리비 보여줘",
    ],
  },
  {
    title: "자유 질문",
    summary:
      "준비된 질문에 없어도 됩니다. 조건을 조합하면 그 자리에서 SQL을 만들어 조회합니다.",
    route: "generated",
    examples: [
      "올해 증상 분류별로 무상 접수와 유상 접수가 각각 몇 건인지 알려줘",
      "지역별로 접수가 가장 많은 곳 3군데 알려줘",
      "패널 교체한 수리 건들의 평균 비용이 얼마야?",
    ],
  },
  {
    title: "업무 실행",
    summary:
      "조회만이 아니라 실행도 합니다. 접수·취소는 확인 카드의 버튼을 눌러야 최종 반영됩니다.",
    route: "action",
    examples: [
      "이 제품 A/S 접수해줘. 화면이 안 켜진대",
      "AS-20260818-0001 박준호 기사한테 배정해줘",
      "AS-20260818-0001 수리 완료 처리해줘. 패널 교체했고 기술료 3만원",
    ],
  },
];

function Section({
  group,
  onPick,
}: {
  group: Group;
  onPick: (text: string) => void;
}) {
  const badge = ROUTE_BADGE[group.route];
  return (
    <section>
      <div className="mb-1 flex flex-wrap items-center gap-2">
        <h3 className="text-[14.5px] font-semibold">{group.title}</h3>
        <span
          className={`rounded-sm border px-1.5 py-px text-[10.5px] font-medium ${badge.tone}`}
        >
          {badge.label}
        </span>
      </div>
      <p className="mb-2 text-[13px] text-ink-2">{group.summary}</p>
      <div className="flex flex-wrap gap-1.5">
        {group.examples.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => onPick(q)}
            title="클릭하면 이 질문이 전송됩니다"
            className="cursor-pointer rounded-full border border-line-2 px-2.5 py-1 text-left text-[12.5px] text-ink-2 transition-colors hover:border-accent-line hover:bg-accent-soft hover:text-accent"
          >
            {q}
          </button>
        ))}
      </div>
    </section>
  );
}

export default function GuideModal({
  onClose,
  onPickExample,
  onStartNameplate,
}: {
  onClose: () => void;
  /** 예시 질문 클릭 → 그대로 전송 */
  onPickExample: (text: string) => void;
  /** 명판 분석 모달로 이동 */
  onStartNameplate: () => void;
}) {
  // ESC 로 닫기 + 배경 스크롤 잠금
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/30 p-4 md:p-10"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="기능 안내"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[52rem] rounded-lg border border-line bg-canvas shadow-pop max-sm:rounded-md"
      >
        <header className="sticky top-0 z-10 flex items-start gap-3 rounded-t-lg border-b border-line bg-canvas px-6 py-4 max-sm:px-4">
          <div className="min-w-0 flex-1">
            <h2 className="font-serif text-[20px] font-bold tracking-[-0.01em]">
              질문 가이드
            </h2>
            <p className="mt-1 text-[13px] text-ink-2">
              A/S 상담원의 업무를 대화로 처리합니다. 아래 질문을 누르면 바로
              전송됩니다.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="grid size-7 shrink-0 cursor-pointer place-items-center rounded-sm text-ink-2 transition-colors hover:bg-hover hover:text-ink"
          >
            <IconClose />
          </button>
        </header>

        <div className="px-6 py-5 max-sm:px-4">
          {/* 시작점 — 명판 분석 */}
          <div className="mb-5 rounded-lg border border-line bg-inset px-4 py-3.5">
            <div className="flex flex-wrap items-center gap-2">
              <IconScan size={14} className="text-accent" />
              <h3 className="text-[14.5px] font-semibold">
                명판 분석으로 시작
              </h3>
              <span className="rounded-sm border border-ok-line bg-ok-soft px-1.5 py-px text-[10.5px] font-medium text-ok">
                명판 분석
              </span>
            </div>
            <p className="mt-1.5 text-[13px] text-ink-2">
              제품 명판 사진에서 모델·시리얼을 읽고 고객·보증 정보까지 자동으로
              찾아 카드로 보여줍니다. 인식 신뢰도가 낮은 값은 표시되고, 잘못
              읽었을 가능성이 있는 시리얼은 임의로 고치지 않고 후보를
              제시합니다. 분석 후에는{" "}
              <b className="font-semibold text-ink">&ldquo;이 제품&rdquo;</b>{" "}
              이라고만 해도 그 제품을 가리킵니다.
            </p>
            <button
              type="button"
              onClick={onStartNameplate}
              className="mt-2.5 flex cursor-pointer items-center gap-1.5 rounded-md bg-ink px-3 py-1.5 text-[13px] font-medium text-canvas transition-opacity hover:opacity-85"
            >
              <IconScan size={13} />
              명판 분석 열기
            </button>
          </div>

          <div className="flex flex-col gap-5">
            {GROUPS.map((g) => (
              <Section key={g.title} group={g} onPick={onPickExample} />
            ))}
          </div>

          {/* 처리 경로 설명 — 배지가 무슨 뜻인지 */}
          <section className="mt-6 rounded-md border border-line bg-inset px-4 py-3.5">
            <h3 className="mb-2 text-[11px] font-semibold tracking-[0.05em] text-ink-3 uppercase">
              답변에 붙는 배지의 뜻
            </h3>
            <dl className="flex flex-col gap-1.5 text-[13px]">
              <div className="flex flex-wrap items-baseline gap-2">
                <dt className="shrink-0 rounded-sm border border-accent-line bg-accent-soft px-1.5 py-px text-[10.5px] font-medium text-accent">
                  카탈로그 매칭
                </dt>
                <dd className="m-0 min-w-0 flex-1 text-ink-2">
                  자주 쓰는 질문은 미리 검수해 둔 SQL 을 재사용합니다. 매번 새로
                  만들지 않아 더 빠르고 결과가 일정합니다.
                </dd>
              </div>
              <div className="flex flex-wrap items-baseline gap-2">
                <dt className="shrink-0 rounded-sm border border-line-2 bg-canvas px-1.5 py-px text-[10.5px] font-medium text-ink-2">
                  SQL 생성
                </dt>
                <dd className="m-0 min-w-0 flex-1 text-ink-2">
                  준비된 질문에 없으면 그 자리에서 SQL 을 만듭니다. 조회 전용
                  검사를 통과해야 실행되고, 실패하면 스스로 고쳐 다시
                  시도합니다.
                </dd>
              </div>
              <div className="flex flex-wrap items-baseline gap-2">
                <dt className="shrink-0 rounded-sm border border-warn-line bg-warn-soft px-1.5 py-px text-[10.5px] font-medium text-warn">
                  업무 실행
                </dt>
                <dd className="m-0 min-w-0 flex-1 text-ink-2">
                  데이터를 바꾸는 작업입니다. 접수는 확인 카드를 먼저 보여주고,
                  버튼을 눌러야 접수번호가 발급됩니다.
                </dd>
              </div>
            </dl>
            <p className="mt-2.5 border-t border-line pt-2 text-[12.5px] text-ink-3">
              답변 아래 <b className="font-semibold">SQL 보기</b> 를 누르면
              실제로 실행된 쿼리를 확인할 수 있고, 왼쪽{" "}
              <b className="font-semibold">데이터베이스 보기</b> 에서는 조회
              대상 테이블 구조를 볼 수 있습니다.
            </p>
          </section>

          <p className="mt-4 text-[12px] text-ink-3">
            표시되는 고객·제품·접수 데이터는 모두 시연용 가상 데이터입니다.
          </p>
        </div>
      </div>
    </div>
  );
}
