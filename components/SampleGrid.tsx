"use client";

import { assetUrl, type Sample, type SampleScenario } from "@/lib/api";
import { IconScan, IconSpinner } from "./icons";

const SCENARIO_TONE: Record<SampleScenario, string> = {
  WARRANTY_VALID: "border-ok-line bg-ok-soft text-ok",
  WARRANTY_EXPIRED: "border-danger-line bg-danger-soft text-danger",
  REVIEW_REQUIRED: "border-warn-line bg-warn-soft text-warn",
  PRODUCT_NOT_FOUND: "border-line-2 bg-inset text-ink-2",
};

export default function SampleGrid({
  samples,
  activeId,
  busyId,
  onSelect,
}: {
  samples: Sample[];
  activeId: string | null;
  busyId: string | null;
  onSelect: (sample: Sample) => void;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {samples.map((sample) => {
        const active = sample.id === activeId;
        const busy = sample.id === busyId;
        return (
          <article
            key={sample.id}
            className={`flex flex-col overflow-hidden rounded-lg border bg-elevated transition-colors ${
              active ? "border-accent-line" : "border-line hover:border-line-2"
            }`}
          >
            {/* 실제 명판 사진이므로 비율을 고정하고 잘라 카드 높이를 맞춘다 */}
            <div className="aspect-[5/3] overflow-hidden border-b border-line bg-inset">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={assetUrl(sample.imageUrl)}
                alt={`${sample.name} 명판 이미지`}
                className="size-full object-cover"
                loading="lazy"
              />
            </div>

            <div className="flex flex-1 flex-col gap-2 p-4">
              <div className="flex items-center gap-2">
                <h3 className="text-[15px] font-semibold">{sample.name}</h3>
                {active && (
                  <span className="rounded-sm border border-accent-line bg-accent-soft px-1.5 py-px text-[10px] font-semibold text-accent">
                    선택됨
                  </span>
                )}
              </div>

              <p className="text-[13.5px] text-ink-2">{sample.title}</p>

              <span
                className={`inline-flex w-fit rounded-sm border px-1.5 py-px text-[11px] font-medium ${SCENARIO_TONE[sample.scenario]}`}
              >
                {sample.description}
              </span>

              <button
                type="button"
                onClick={() => onSelect(sample)}
                disabled={busyId !== null}
                className="mt-auto flex cursor-pointer items-center justify-center gap-1.5 rounded-md bg-ink px-3 py-2 text-[14px] font-medium text-canvas transition-opacity hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-45"
              >
                {busy ? (
                  <>
                    <IconSpinner size={14} />
                    분석 중…
                  </>
                ) : (
                  <>
                    <IconScan size={14} />
                    분석하기
                  </>
                )}
              </button>
            </div>
          </article>
        );
      })}
    </div>
  );
}
