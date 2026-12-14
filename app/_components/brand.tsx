import Image from "next/image";

export function Brand({ name = "OTPilot" }: { name?: string }) {
  return <div className="brand"><span className="brand-icon"><Image src="/otpilot-logo.png" alt="" width={34} height={34} unoptimized /></span><span>{name}</span></div>;
}
