"use client";

import { useEffect, useState, type ReactNode } from "react";
import { SplashScreen } from "./splash-screen";

export function StartupSplash({ children }: { children: ReactNode }) {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(false), 700);
    return () => window.clearTimeout(timer);
  }, []);

  return <>
    {visible && <div className="startup-splash"><SplashScreen /></div>}
    <div className="startup-content">{children}</div>
  </>;
}
