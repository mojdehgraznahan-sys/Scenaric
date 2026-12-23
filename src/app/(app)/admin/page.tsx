import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/actions/me";
import { PageAdmin } from "@/components/page-admin";

// Super admin console. Anyone else gets a plain 404 — the page's existence isn't advertised.
// (The admin RPCs refuse non-super-admins on their own; this only keeps the page itself hidden.)
export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const me = await getCurrentUser();
  if (!me?.isSuperAdmin) notFound();
  return <PageAdmin />;
}
