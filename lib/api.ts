// FastAPI 백엔드 호출 래퍼.
//
// NEXT_PUBLIC_API_ORIGIN 이 있으면 브라우저가 백엔드를 직접 호출한다 (프로덕션).
//   → 백엔드의 CORS_ORIGINS 에 이 사이트 오리진이 등록돼 있어야 한다.
//   → 프록시를 거치지 않으므로 긴 LLM 응답에서 게이트웨이 타임아웃이 나지 않는다.
//
// 없으면 Next.js 서버의 rewrites 프록시를 쓴다 (로컬 개발 기본값).
//   → next.config.mjs 의 API_ORIGIN 이 대상이 된다.
const ORIGIN = process.env.NEXT_PUBLIC_API_ORIGIN;
const BASE = ORIGIN ? ORIGIN.replace(/\/+$/, "") : "";

const TOKEN_KEY = "asws.token";

/** 백엔드가 준 상대 경로(샘플 이미지 등)를 로드 가능한 URL 로 바꾼다. */
export function assetUrl(path: string): string {
  return `${BASE}${path}`;
}

export type Member = {
  id: number;
  login_id: string;
  name: string | null;
  role: string | null;
  created_at: string;
};

/* ---------------- 명판 분석 payload (camelCase — OCR 계열 응답) ---------------- */

export type FieldStatus = "VALID" | "REVIEW_REQUIRED" | "MANUAL_CHECK" | "NOT_FOUND";

export type ParsedField = {
  value: string | null;
  confidence: number | null;
  status: FieldStatus;
  sourceText: string | null;
};

export type OcrPayload = {
  source: "sample" | "upload";
  sampleId: string | null;
  imageUrl: string | null;
  imageSize: { width: number; height: number };
  rawText: { text: string; confidence: number; box: number[][] }[];
  parsed: {
    manufacturer: ParsedField;
    model: ParsedField;
    modelCode: ParsedField;
    serialNumber: ParsedField;
    manufacturedDate: ParsedField;
    power: ParsedField;
  };
  reviewRequired: boolean;
  timing: { ocrMs: number; parsingMs: number; totalMs: number };
};

export type ProductDetail = {
  id: number;
  manufacturer: string;
  productName: string;
  model: string;
  modelCode: string;
  serialNumber: string;
  purchaseDate: string | null;
  warrantyEndDate: string | null;
  warrantyStatus: "VALID" | "EXPIRED" | "UNKNOWN";
  warrantyDaysLeft: number | null;
};

export type LookupPayload = {
  found: boolean;
  queriedSerialNumber: string;
  product: ProductDetail | null;
  customer: { id: number; name: string; phone: string | null } | null;
  candidates: ProductDetail[];
  databaseMs: number;
};

export type NameplatePayload = {
  kind: "nameplate";
  ocr: OcrPayload;
  lookup: LookupPayload | null;
};

export type Sample = {
  id: string;
  name: string;
  title: string;
  description: string;
  scenario: string;
  imageUrl: string;
};

/* ---------------- 채팅 (snake_case) ---------------- */

export type PendingRequest = {
  id: number;
  product_label: string;
  serial_number: string;
  customer_name: string | null;
  issue_description: string;
  symptom_category: string | null;
  warranty_status: "VALID" | "EXPIRED" | "UNKNOWN";
  warranty_days_left: number | null;
  warranty_applied: boolean | null;
  expires_at: string;
};

export type ChatMeta = {
  source: "catalog" | "generated" | "action" | "general" | "ocr";
  template_name: string | null;
  elapsed_ms: number;
  sql: string | null;
  retry_count: number;
};

export type ChatRecord = {
  id: number;
  member_id: number;
  request: string;
  response: string;
  created_at: string;
  session_id: string | null;
  pending_request?: PendingRequest | null;
  meta: ChatMeta | null;
  payload?: NameplatePayload | null;
};

export type ServiceRequestRecord = {
  id: number;
  receipt_no: string | null;
  status: string;
  issue_description: string;
  received_at: string | null;
};

export type SchemaColumn = {
  name: string;
  type: string;
  nullable: boolean;
  primary_key: boolean;
  references: string | null;
  comment: string;
};

export type SchemaTable = {
  name: string;
  description: string;
  row_count: number | null;
  /** 조회 시 :current_member_id 필터가 강제되는 테이블 */
  row_level_secured: boolean;
  columns: SchemaColumn[];
  ddl: string;
};

export type SchemaInfo = {
  tables: SchemaTable[];
  relationships: { parent: string; child: string; note: string }[];
  notes: { allowed_tables: string[]; personal_tables: string[] };
};

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
    this.name = "ApiError";
  }
}

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string) {
  window.localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken() {
  window.localStorage.removeItem(TOKEN_KEY);
}

async function request<T>(
  path: string,
  init: RequestInit & { auth?: boolean; formData?: boolean } = {},
): Promise<T> {
  const { auth = false, formData = false, headers, ...rest } = init;
  const h = new Headers(headers);
  // FormData 는 브라우저가 boundary 포함 Content-Type 을 직접 설정해야 한다
  if (!formData) h.set("Content-Type", "application/json");

  if (auth) {
    const token = getToken();
    if (!token) throw new ApiError(401, "로그인이 필요합니다.");
    h.set("Authorization", `Bearer ${token}`);
  }

  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, { ...rest, headers: h });
  } catch {
    // fetch 가 던지는 경우: 서버 다운, DNS/TLS 실패, 그리고 CORS 차단.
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

export const api = {
  // 회원가입은 제공하지 않는다. 계정은 백엔드 seed.py 로 미리 생성한다.
  login: (body: { login_id: string; password: string }) =>
    request<{ access_token: string }>("/members/login", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  me: () => request<Member>("/members/me", { auth: true }),

  schema: () => request<SchemaInfo>("/schema", { auth: true }),

  chat: (message: string, sessionId: string, contextSerial: string | null) =>
    request<ChatRecord>("/chats", {
      method: "POST",
      auth: true,
      body: JSON.stringify({
        message,
        session_id: sessionId,
        context_serial: contextSerial,
      }),
    }),

  // 대화 이력 (최신순) — 로그인 시 스레드 복원에 사용. 명판 카드도 payload 로 복원된다.
  chatHistory: (limit = 300) =>
    request<ChatRecord[]>(`/chats?limit=${limit}`, { auth: true }),

  deleteChat: (id: number) =>
    request<void>(`/chats/${id}`, { method: "DELETE", auth: true }),

  /* ---------------- 명판 분석 ---------------- */

  samples: () =>
    request<{ items: Sample[] }>("/api/v1/samples").then((r) => r.items),

  /** 샘플 명판 분석 → 명판 카드 턴 생성. allowlist 의 샘플 ID 만 처리된다. */
  analyzeSample: (sampleId: string, sessionId: string, preprocess = false) =>
    request<ChatRecord>("/chats/nameplate", {
      method: "POST",
      auth: true,
      body: JSON.stringify({ sample_id: sampleId, session_id: sessionId, preprocess }),
    }),

  /** Experimental — 직접 업로드. 이미지는 처리 직후 서버에서 삭제된다. */
  analyzeUpload: (file: File, sessionId: string, preprocess = false) => {
    const form = new FormData();
    form.append("file", file);
    return request<ChatRecord>(
      `/chats/nameplate/upload?session_id=${encodeURIComponent(sessionId)}&preprocess=${preprocess}`,
      { method: "POST", auth: true, formData: true, body: form },
    );
  },

  /* ---------------- 접수 확인 카드 (LLM 은 이 경로를 부를 수 없다) ---------------- */

  confirmServiceRequest: (id: number) =>
    request<ServiceRequestRecord>(`/service-requests/${id}/confirm`, {
      method: "POST",
      auth: true,
    }),

  cancelServiceRequest: (id: number) =>
    request<ServiceRequestRecord>(`/service-requests/${id}`, {
      method: "DELETE",
      auth: true,
    }),
};
