import { Suspense } from "react";
import { connection } from "next/server";
import { cookies } from "next/headers";
import Workspace from "./_components/dashboard";
import { Login } from "./_components/login";
import { SplashScreen } from "./_components/splash-screen";
import ViewerLookup from "./_components/viewer-lookup";
import { demoDashboard } from "../lib/demo";
import { sessionUser, sessionCookie } from "../lib/security";
import { isDemo, readDashboard } from "../lib/store";

export default function Home(props: PageProps<"/">) {
  return <Suspense fallback={<SplashScreen />}><PrivateWorkspace {...props} /></Suspense>;
}

async function PrivateWorkspace({ searchParams }: PageProps<"/">) {
  await connection();
  // eslint-disable-next-line react-hooks/purity -- Snapshot the request time for both server HTML and hydration.
  const now = Date.now();
  if (isDemo()) return <Workspace initial={demoDashboard(now)} initialNow={now} demo />;
  const { connection: result } = await searchParams;
  const status = typeof result === "string" ? result : undefined;
  const user = await sessionUser((await cookies()).get(sessionCookie)?.value);
  if (!user) return <Login connection={status} />;
  if (user.role === "viewer") return <ViewerLookup />;
  const initial = await readDashboard().catch(() => null);
  if (!initial) return <main className="login-page"><section className="panel login-panel"><h1>Workspace unavailable</h1><p>Check the database connection, then reload the page.</p></section></main>;
  return <Workspace initial={initial} initialNow={now} demo={false} connection={status} />;
}
