import { Suspense } from "react";
import { RoleHome } from "@/components/role-home";

export default function TeacherHome() {
  return (
    <Suspense>
      <RoleHome roles={["teacher", "admin"]} title="Кабинет преподавателя (скоро)" />
    </Suspense>
  );
}
