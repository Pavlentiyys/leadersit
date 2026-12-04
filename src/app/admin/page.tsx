import { Suspense } from "react";
import { RoleHome } from "@/components/role-home";

export default function AdminHome() {
  return (
    <Suspense>
      <RoleHome roles={["admin"]} title="Админка (скоро)" />
    </Suspense>
  );
}
