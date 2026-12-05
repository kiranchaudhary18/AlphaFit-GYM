import { Suspense } from "react";
import AuthCompleteContent from "@/components/auth/auth-complete-content";

export default function AuthCompletePage() {
  return (
    <Suspense fallback={<p className="py-16 text-center" role="status">Checking your session…</p>}>
      <AuthCompleteContent />
    </Suspense>
  );
}
