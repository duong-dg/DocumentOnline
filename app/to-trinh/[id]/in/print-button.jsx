"use client";

export default function PrintButton() {
  return <button className="primary" type="button" onClick={() => window.print()}>In hoặc lưu PDF</button>;
}
