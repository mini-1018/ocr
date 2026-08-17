"use client";

import { useState } from "react";
import type { Product, ProductLookup } from "@/lib/api";
import {
  formatDate,
  formatMs,
  maskSerial,
  WARRANTY_LABEL,
  WARRANTY_TONE,
} from "@/lib/format";
import { IconAlert, IconCheck, IconDatabase } from "./icons";

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline gap-3 py-1.5">
      <dt className="w-[92px] shrink-0 text-[13px] text-ink-2">{label}</dt>
      <dd className="min-w-0 flex-1 text-[14.5px]">{children}</dd>
    </div>
  );
}

function SerialText({ serial }: { serial: string }) {
  // 식별값이라 기본은 마스킹하고, 원본 대조가 필요할 때만 펼친다.
  const [revealed, setRevealed] = useState(false);
  return (
    <span className="flex items-center gap-2">
      <span className="font-mono">{revealed ? serial : maskSerial(serial)}</span>
      <button
        type="button"
        onClick={() => setRevealed((v) => !v)}
        className="cursor-pointer text-[12px] text-ink-3 underline underline-offset-2 hover:text-ink-2"
      >
        {revealed ? "가리기" : "전체 보기"}
      </button>
    </span>
  );
}

function ProductFacts({ product }: { product: Product }) {
  return (
    <dl className="divide-y divide-line">
      <Row label="제품명">{product.productName}</Row>
      <Row label="모델">
        <span className="font-mono">{product.model}</span>
      </Row>
      <Row label="모델코드">
        <span className="font-mono text-[13.5px] text-ink-2">
          {product.modelCode}
        </span>
      </Row>
      <Row label="Serial No.">
        <SerialText serial={product.serialNumber} />
      </Row>
      <Row label="구매일">{formatDate(product.purchaseDate)}</Row>
      <Row label="보증 종료일">
        {formatDate(product.warrantyEndDate)}
        {product.warrantyDaysLeft !== null && (
          <span className="ml-2 text-[13px] text-ink-3">
            {product.warrantyDaysLeft >= 0
              ? `${product.warrantyDaysLeft.toLocaleString("ko-KR")}일 남음`
              : `${Math.abs(product.warrantyDaysLeft).toLocaleString("ko-KR")}일 경과`}
          </span>
        )}
      </Row>
    </dl>
  );
}

export default function ProductPanel({
  lookup,
  onPickCandidate,
}: {
  lookup: ProductLookup;
  onPickCandidate: (serial: string) => void;
}) {
  if (!lookup.found) {
    return (
      <div className="rounded-lg border border-line bg-elevated p-5">
        <div className="flex items-start gap-2.5">
          <IconAlert size={18} className="mt-0.5 shrink-0 text-warn" />
          <div className="min-w-0">
            <h3 className="text-[15px] font-semibold">
              등록된 제품을 찾지 못했습니다
            </h3>
            <p className="mt-1 text-[13.5px] text-ink-2">
              조회한 Serial Number{" "}
              <span className="font-mono">{lookup.queriedSerialNumber}</span> 로
              등록된 제품이 없습니다. 위에서 값을 다시 확인하고 조회해주세요.
            </p>
          </div>
        </div>

        {lookup.candidates.length > 0 && (
          <div className="mt-4 rounded-md border border-line bg-inset p-3.5">
            <p className="text-[13px] text-ink-2">
              OCR 이 혼동하기 쉬운 문자(O↔0, I↔1, B↔8 …)를 되돌려 찾은
              후보입니다. 자동으로 적용하지 않으니 원본 명판과 비교해
              선택해주세요.
            </p>
            <ul className="mt-2.5 space-y-1.5">
              {lookup.candidates.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => onPickCandidate(c.serialNumber)}
                    className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-md border border-line-2 bg-elevated px-3 py-2 text-left transition-colors hover:border-accent-line"
                  >
                    <span className="min-w-0">
                      <span className="block font-mono text-[14px]">
                        {c.serialNumber}
                      </span>
                      <span className="block truncate text-[12.5px] text-ink-3">
                        {c.productName} · {c.model}
                      </span>
                    </span>
                    <span className="shrink-0 text-[12px] text-accent">선택</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    );
  }

  const product = lookup.product!;

  return (
    <div className="rounded-lg border border-line bg-elevated p-5">
      <header className="mb-3 flex flex-wrap items-center gap-2">
        <IconCheck size={18} className="text-ok" />
        <h3 className="text-[15px] font-semibold">제품 확인 완료</h3>
        <span
          className={`rounded-sm border px-1.5 py-px text-[11px] font-medium ${WARRANTY_TONE[product.warrantyStatus]}`}
        >
          {WARRANTY_LABEL[product.warrantyStatus]}
        </span>
        <span className="ml-auto flex items-center gap-1 text-[12px] text-ink-3">
          <IconDatabase size={12} />
          조회 {formatMs(lookup.databaseMs)}
        </span>
      </header>

      <div className="grid gap-5 md:grid-cols-[1fr_240px]">
        <ProductFacts product={product} />

        <aside className="rounded-md border border-line bg-inset p-3.5">
          <h4 className="mb-2 text-[12px] font-semibold tracking-[0.04em] text-ink-2 uppercase">
            고객 정보
          </h4>
          {lookup.customer ? (
            <dl className="space-y-1 text-[14px]">
              <div>{lookup.customer.name}</div>
              <div className="text-[13px] text-ink-2">
                {lookup.customer.phone ?? "—"}
              </div>
              <div className="text-[13px] break-all text-ink-2">
                {lookup.customer.email ?? "—"}
              </div>
            </dl>
          ) : (
            <p className="text-[13px] text-ink-3">연결된 고객 정보가 없습니다.</p>
          )}
          <p className="mt-3 border-t border-line pt-2 text-[11.5px] text-ink-3">
            가상의 시연용 데이터입니다.
          </p>
        </aside>
      </div>

      {product.warrantyStatus === "EXPIRED" && (
        <p className="mt-4 flex items-start gap-1.5 rounded-md border border-danger-line bg-danger-soft px-3 py-2.5 text-[13.5px] text-danger">
          <IconAlert size={14} className="mt-0.5 shrink-0" />
          보증기간이 만료된 제품입니다. 접수는 가능하지만 수리 비용이 청구될 수
          있습니다.
        </p>
      )}
    </div>
  );
}
