"use client";
import dynamic from "next/dynamic";
import { useState, useTransition } from "react";
import { saveCatAction } from "@/actions/cat";
import type { CatSpec } from "@/lib/voxel/cat";

const CatCreator = dynamic(() => import("@/components/three/cat-creator").then((m) => m.CatCreator), {
  ssr: false,
  loading: () => <div className="aspect-square w-full max-w-xl animate-pulse rounded-[28px] bg-bath" />,
});

export function CatOnboarding({ initial }: { initial?: CatSpec }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <CatCreator
        initial={initial}
        pending={pending}
        onSave={(spec) =>
          start(async () => {
            const r = await saveCatAction(spec);
            if (!r.ok) return setError(r.error);
            // a full load: the router may still hold the «no cat yet» answer for the map
            window.location.assign(r.next);
          })
        }
      />
      {error ? <p className="mt-3 text-danger" role="alert">{error}</p> : null}
    </>
  );
}
