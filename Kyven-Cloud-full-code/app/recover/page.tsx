import Security from "@/components/security";
import { mailReady } from "@/lib/mail";
export default function Recover() {
  return (
    <main className="auth">
      {mailReady() ? (
        <Security purpose="reset" />
      ) : (
        <div className="panel">
          Password recovery is unavailable until email delivery is configured.
        </div>
      )}
    </main>
  );
}
