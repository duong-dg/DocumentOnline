import "./globals.css";
import { branding } from "../lib/branding.mjs";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  return { title: (await branding()).name, description: "Thư viện tài liệu nội bộ" };
}

export default function RootLayout({ children }) {
  return <html lang="vi"><body>{children}</body></html>;
}
