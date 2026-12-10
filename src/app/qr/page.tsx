import type { Metadata } from "next";
import { QrSheet } from "./qr-sheet";

export const metadata: Metadata = { title: "QR etiketleri" };

export default function QrPage() {
  return <QrSheet />;
}
