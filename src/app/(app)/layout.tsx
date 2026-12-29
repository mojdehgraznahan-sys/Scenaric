import { AppShell } from "@/components/app-shell";

// Logged-in app shell wraps every (app) route with the sidenav/topbar chrome (and the app's one
// toast, GlobalToast). StoreProvider lives in the root layout so auth/onboarding can use it too.
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
