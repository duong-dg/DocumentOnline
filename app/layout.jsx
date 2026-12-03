import "./globals.css";

export const metadata = {
  title: "Document Online",
  description: "Thư viện tài liệu nội bộ"
};

export default function RootLayout({ children }) {
  return <html lang="vi"><body>{children}</body></html>;
}
