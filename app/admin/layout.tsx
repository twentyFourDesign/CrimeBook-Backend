import type { Metadata } from "next";
import { AdminProviders } from "./_components/AdminProviders";

export const metadata: Metadata = {
  title: "CrimeBook admin",
  description: "For CrimeBook administrators",
};

export default function AdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <AdminProviders>{children}</AdminProviders>;
}
