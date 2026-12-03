import "./globals.css";
import { branding } from "../lib/branding.mjs";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const { name, logo } = await branding();
  return { title:name, description:"Thư viện tài liệu nội bộ", icons:logo ? { icon:logo } : undefined };
}

export default function RootLayout({ children }) {
  return <html lang="vi"><body>{children}</body></html>;
}
