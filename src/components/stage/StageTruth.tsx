import type { ReactNode } from "react";

/**
 * The honesty strip under the Web experience tab: what this view really does,
 * in its own words. The items are passed in, so the claims sit next to the code
 * they describe (src/modules/web-experience.tsx).
 */
export function StageTruth({ items }: { items: { title: string; body: ReactNode }[] }) {
  return (
    <div className="st-truth warn">
      {items.map((it) => (
        <div key={it.title}>
          <b>{it.title}</b>
          <p>{it.body}</p>
        </div>
      ))}
    </div>
  );
}
