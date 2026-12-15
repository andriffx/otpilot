import Image from "next/image";

export function SplashScreen({ message = "Loading workspace…" }: { message?: string }) {
  return <main className="login-page splash-page">
    <div className="splash-screen" role="status">
      <span className="splash-mark"><Image src="/otpilot-logo.png" alt="" width={52} height={52} unoptimized /></span>
      <strong>OTPilot</strong>
      <p>{message}</p>
      <div className="splash-track" aria-hidden="true"><span /></div>
    </div>
  </main>;
}
