"use client";

import { useState } from "react";
import { assetUrl, type OcrTextLine } from "@/lib/api";

/**
 * 명판 원본 위에 OCR bounding box 를 겹쳐 보여준다.
 *
 * SVG viewBox 를 원본 이미지 픽셀 크기로 두면, 이미지가 어떤 크기로 늘어나든
 * 좌표 변환 없이 박스가 따라간다.
 */
export default function NameplateViewer({
  imageUrl,
  width,
  height,
  lines,
  highlightIndexes,
}: {
  imageUrl: string;
  width: number;
  height: number;
  lines: OcrTextLine[];
  /** 파서가 실제로 사용한 줄 — 강조해서 보여준다 */
  highlightIndexes: Set<number>;
}) {
  const [showBoxes, setShowBoxes] = useState(true);
  const [hovered, setHovered] = useState<number | null>(null);

  const drawable = lines.filter((l) => l.box.length >= 4);

  return (
    <div>
      <div className="relative overflow-hidden rounded-md border border-line bg-inset">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={assetUrl(imageUrl)}
          alt="분석한 명판 원본"
          className="block w-full"
        />

        {showBoxes && drawable.length > 0 && (
          <svg
            viewBox={`0 0 ${width} ${height}`}
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 size-full"
            aria-hidden
          >
            {lines.map((line, i) =>
              line.box.length < 4 ? null : (
                <polygon
                  key={i}
                  points={line.box.map((p) => `${p[0]},${p[1]}`).join(" ")}
                  className={
                    highlightIndexes.has(i)
                      ? "fill-accent/12 stroke-accent"
                      : "fill-transparent stroke-ink-3"
                  }
                  strokeWidth={highlightIndexes.has(i) ? 3 : 1.5}
                  opacity={hovered === null || hovered === i ? 1 : 0.25}
                />
              ),
            )}
          </svg>
        )}
      </div>

      <div className="mt-2 flex items-center justify-between gap-3">
        <label className="flex cursor-pointer items-center gap-2 text-[13px] text-ink-2">
          <input
            type="checkbox"
            checked={showBoxes}
            onChange={(e) => setShowBoxes(e.target.checked)}
            className="cursor-pointer accent-current"
          />
          인식 영역 표시
        </label>
        <span className="text-[12px] text-ink-3">{drawable.length}개 영역</span>
      </div>

      {/* 원문 목록 — 어떤 줄을 어떤 신뢰도로 읽었는지 그대로 노출한다 */}
      <ul className="mt-3 divide-y divide-line overflow-hidden rounded-md border border-line">
        {lines.map((line, i) => (
          <li
            key={i}
            onMouseEnter={() => setHovered(i)}
            onMouseLeave={() => setHovered(null)}
            className={`flex items-baseline justify-between gap-3 px-3 py-1.5 text-[13px] transition-colors ${
              highlightIndexes.has(i) ? "bg-accent-soft" : "hover:bg-hover"
            }`}
          >
            <span className="font-mono break-all">{line.text}</span>
            <span className="shrink-0 tabular-nums text-ink-3">
              {Math.round(line.confidence * 100)}%
            </span>
          </li>
        ))}
        {lines.length === 0 && (
          <li className="px-3 py-3 text-[13px] text-ink-3">
            인식된 텍스트가 없습니다.
          </li>
        )}
      </ul>
    </div>
  );
}
