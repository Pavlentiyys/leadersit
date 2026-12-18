import Link from "next/link";
import { RingArrow } from "@/components/brand";

/** The one primary action of the landing: registration, where the group code is asked for. */
export function JoinButton({ className = "" }: { className?: string }) {
  return (
    <Link href="/register" className={`btn-cta shrink-0 ${className}`}>
      Вступить <RingArrow size={22} />
    </Link>
  );
}
