/** @type {import('next').NextConfig} */

// FastAPI 백엔드 주소. .env.local 에서 덮어쓸 수 있다.
// 컨테이너는 8000 을 리슨하고 호스트에는 10183 으로 노출된다.
const API_ORIGIN = process.env.API_ORIGIN ?? "http://127.0.0.1:10183";

const nextConfig = {
  // 로컬 개발에서는 Next 서버가 백엔드로 프록시한다 (CORS 설정 없이 바로 동작).
  // 프로덕션에서는 NEXT_PUBLIC_API_ORIGIN 을 지정해 브라우저가 백엔드를 직접 호출한다.
  async rewrites() {
    return [
      { source: "/api/v1/:path*", destination: `${API_ORIGIN}/api/v1/:path*` },
      { source: "/health", destination: `${API_ORIGIN}/health` },
      { source: "/health/:path*", destination: `${API_ORIGIN}/health/:path*` },
    ];
  },
};

export default nextConfig;
