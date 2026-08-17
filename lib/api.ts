// FastAPI 백엔드 호출 래퍼.
//
// NEXT_PUBLIC_API_ORIGIN 이 있으면 브라우저가 백엔드를 직접 호출한다 (프로덕션).
//   → 백엔드의 CORS_ORIGINS 에 이 사이트 오리진이 등록돼 있어야 한다.
//
// 없으면 Next.js 서버의 rewrites 프록시를 쓴다 (로컬 개발 기본값).
//   → next.config.mjs 의 API_ORIGIN 이 대상이 된다.
//
// NEXT_PUBLIC_* 는 빌드 시점에 문자열로 치환되므로, 값을 바꾸면 반드시 재배포해야 한다.
const ORIGIN = process.env.NEXT_PUBLIC_API_ORIGIN;
export const API_BASE = ORIGIN ? ORIGIN.replace(/\/+$/, "") : "";

/** 백엔드가 준 상대 경로를 실제로 로드 가능한 URL 로 바꾼다. */
export function assetUrl(path: string): string {
  return `${API_BASE}${path}`;
}

export type FieldStatus =
  | "VALID"
  | "REVIEW_REQUIRED"
  | "MANUAL_CHECK"
  | "NOT_FOUND";

export type SampleScenario =
  | "WARRANTY_VALID"
  | "WARRANTY_EXPIRED"
  | "REVIEW_REQUIRED"
  | "PRODUCT_NOT_FOUND";

export type Sample = {
  id: string;
  name: string;
  title: string;
  description: string;
  scenario: SampleScenario;
  imageUrl: string;
};

export type OcrTextLine = {
  text: string;
  confidence: number;
  /** 시계방향 4점 [x, y]. 원본 이미지 픽셀 좌표계. */
  box: number[][];
};

export type ParsedField = {
  value: string | null;
  confidence: number | null;
  status: FieldStatus;
  sourceText: string | null;
};

export type ParsedNameplate = {
  manufacturer: ParsedField;
  model: ParsedField;
  modelCode: ParsedField;
  serialNumber: ParsedField;
  manufacturedDate: ParsedField;
  power: ParsedField;
};

export type OcrResult = {
  source: "sample" | "upload";
  sampleId: string | null;
  imageUrl: string | null;
  imageSize: { width: number; height: number };
  rawText: OcrTextLine[];
  parsed: ParsedNameplate;
  reviewRequired: boolean;
  timing: { ocrMs: number; parsingMs: number; totalMs: number };
};

export type WarrantyStatus = "VALID" | "EXPIRED" | "UNKNOWN";

export type Product = {
  id: number;
  manufacturer: string;
  productName: string;
  model: string;
  modelCode: string;
  serialNumber: string;
  purchaseDate: string | null;
  warrantyStartDate: string | null;
  warrantyEndDate: string | null;
  warrantyStatus: WarrantyStatus;
  warrantyDaysLeft: number | null;
};

export type Customer = {
  id: number;
  name: string;
  phone: string | null;
  email: string | null;
};

export type ProductLookup = {
  found: boolean;
  queriedSerialNumber: string;
  product: Product | null;
  customer: Customer | null;
  /** exact match 실패 시 OCR 혼동 문자를 되돌려 찾은 후보 */
  candidates: Product[];
  databaseMs: number;
};

export type ServiceRequest = {
  id: number;
  receiptNo: string;
  productId: number;
  customerId: number | null;
  issueDescription: string;
  status: string;
  receivedAt: string;
  message: string;
};

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
    this.name = "ApiError";
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, init);
  } catch {
    // fetch 가 던지는 경우: 서버 다운, DNS/TLS 실패, 그리고 CORS 차단.
    // 브라우저 보안상 CORS 실패는 일반 네트워크 오류와 구분되지 않는다.
    throw new ApiError(
      0,
      ORIGIN
        ? `백엔드(${ORIGIN})에 연결할 수 없습니다. 서버 상태와 CORS 허용 오리진 설정을 확인해 주세요.`
        : "백엔드에 연결할 수 없습니다. FastAPI 서버가 실행 중인지 확인해 주세요.",
    );
  }

  if (!res.ok) {
    let detail = `요청이 실패했습니다 (${res.status})`;
    try {
      const body = await res.json();
      if (typeof body?.detail === "string") detail = body.detail;
      else if (Array.isArray(body?.detail) && body.detail[0]?.msg)
        detail = body.detail[0].msg;
    } catch {
      /* 본문이 JSON이 아니면 기본 메시지 사용 */
    }
    throw new ApiError(res.status, detail);
  }

  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

function json(body: unknown): RequestInit {
  return {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
}

export const api = {
  samples: () =>
    request<{ items: Sample[] }>("/api/v1/samples").then((r) => r.items),

  /** 허용된 샘플 ID 만 처리된다 (백엔드 allowlist). */
  ocrSample: (sampleId: string, preprocess = false) =>
    request<OcrResult>(
      `/api/v1/ocr/samples/${encodeURIComponent(sampleId)}?preprocess=${preprocess}`,
      { method: "POST" },
    ),

  /** Experimental — 직접 업로드. 이미지는 서버에 저장되지 않는다. */
  ocrUpload: (file: File, preprocess = false) => {
    const form = new FormData();
    form.append("file", file);
    return request<OcrResult>(`/api/v1/ocr/nameplate?preprocess=${preprocess}`, {
      method: "POST",
      body: form,
    });
  },

  productBySerial: (serial: string) =>
    request<ProductLookup>(
      `/api/v1/products/by-serial/${encodeURIComponent(serial)}`,
    ),

  createServiceRequest: (body: {
    productId: number;
    customerId: number | null;
    issueDescription: string;
  }) => request<ServiceRequest>("/api/v1/service-requests", json(body)),
};
