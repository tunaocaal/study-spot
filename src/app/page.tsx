import { Suspense } from "react";
import { FloorApp } from "@/components/floor-app";

export default function HomePage() {
  return (
    <Suspense fallback={<div className="flex-1" />}>
      <FloorApp />
    </Suspense>
  );
}
