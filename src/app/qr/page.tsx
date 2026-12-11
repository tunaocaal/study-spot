import type { Metadata } from "next";
import { QrSheet } from "./qr-sheet";

export const metadata: Metadata = { title: "QR labels" };

export default function QrPage() {
  return <QrSheet />;
}
