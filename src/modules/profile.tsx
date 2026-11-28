"use client";

/**
 * My Profile — local-only personalization. Stored in this browser only.
 * Used by Gemini Nano prompts (ONLY_ON_DEVICE) and by on-device re-ranking.
 * Never part of a cloud prompt, the order record or sync.
 */
import { Lock, Trash2, UserRound } from "lucide-react";
import type { WorkspaceModule } from "./types";
import { useHybrid } from "@/state/hybrid-store";
import { ProfileStore, toLocalContext } from "@/lib/shop/profile";
import { BRANDS, COLORS, STYLES } from "@/lib/shop/catalog";
import { Badge, Card, CardBody, CardHeader, CardTitle, Chip, FieldLabel, Segmented, inputClass } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";

const TOP = ["XS", "S", "M", "L", "XL", "XXL"] as const;
const WAIST = ["", "26", "28", "30", "32", "34", "36", "38", "40"];
const FOOT = ["", "UK 4", "UK 5", "UK 6", "UK 7", "UK 8", "UK 9", "UK 10", "UK 11"];

function toggleIn(list: string[], v: string) {
  return list.includes(v) ? list.filter((x) => x !== v) : [...list, v];
}

function ProfilePanel() {
  const { profile: p } = useHybrid();
  const set = ProfileStore.set;
  const ctx = toLocalContext(p);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3 rounded-lg border border-[#cfe3d5] bg-local-soft px-4 py-3">
        <div className="flex items-center gap-2.5 text-[13.5px] text-[#1f5e3a]">
          <Lock className="size-4" />
          <span>
            <strong className="font-semibold">Stored on this device only.</strong> Used by Gemini Nano and on-device ranking. Never sent to
            the cloud.
          </span>
        </div>
        <Button variant="outline" size="sm" onClick={ProfileStore.clear}>
          <Trash2 /> Clear
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Sizes</CardTitle>
        </CardHeader>
        <CardBody className="flex flex-wrap items-end gap-6">
          <div className="space-y-1.5">
            <FieldLabel>Top</FieldLabel>
            <div>
              <Segmented
                ariaLabel="Top size"
                size="sm"
                value={(p.topSize ?? "") as (typeof TOP)[number]}
                onChange={(v) => set({ topSize: p.topSize === v ? undefined : v })}
                options={TOP.map((v) => ({ value: v, label: v }))}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <FieldLabel htmlFor="waist">Waist</FieldLabel>
            <select
              id="waist"
              value={p.bottomSize ?? ""}
              onChange={(e) => set({ bottomSize: e.target.value || undefined })}
              className="block h-9 rounded-md border border-border bg-surface px-3 text-[13.5px]"
            >
              {WAIST.map((w) => (
                <option key={w} value={w}>
                  {w ? `${w}"` : "—"}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <FieldLabel htmlFor="foot">Footwear</FieldLabel>
            <select
              id="foot"
              value={p.footwearSize ?? ""}
              onChange={(e) => set({ footwearSize: e.target.value || undefined })}
              className="block h-9 rounded-md border border-border bg-surface px-3 text-[13.5px]"
            >
              {FOOT.map((w) => (
                <option key={w} value={w}>
                  {w || "—"}
                </option>
              ))}
            </select>
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Taste</CardTitle>
        </CardHeader>
        <CardBody className="space-y-4">
          <div className="space-y-2">
            <FieldLabel>Brands you like</FieldLabel>
            <div className="flex flex-wrap gap-1.5">
              {BRANDS.map((b) => (
                <Chip key={b} active={p.brands.includes(b)} onClick={() => set({ brands: toggleIn(p.brands, b) })}>
                  {b}
                </Chip>
              ))}
            </div>
          </div>
          <div className="space-y-2">
            <FieldLabel>Styles</FieldLabel>
            <div className="flex flex-wrap gap-1.5">
              {STYLES.map((s) => (
                <Chip key={s} active={p.styles.includes(s)} onClick={() => set({ styles: toggleIn(p.styles, s) })} className="capitalize">
                  {s}
                </Chip>
              ))}
            </div>
          </div>
          <div className="space-y-2">
            <FieldLabel>Colours</FieldLabel>
            <div className="flex flex-wrap gap-1.5">
              {COLORS.map((c) => (
                <Chip key={c} active={p.colors.includes(c)} onClick={() => set({ colors: toggleIn(p.colors, c) })} className="capitalize">
                  {c}
                </Chip>
              ))}
            </div>
          </div>
          <div className="flex items-end gap-3">
            <div className="space-y-1.5">
              <FieldLabel htmlFor="bmin">Usual budget from (₹)</FieldLabel>
              <input
                id="bmin"
                type="number"
                min={0}
                value={p.budgetMin ?? ""}
                onChange={(e) => set({ budgetMin: e.target.value ? Number(e.target.value) : undefined })}
                className={inputClass + " w-40"}
              />
            </div>
            <div className="space-y-1.5">
              <FieldLabel htmlFor="bmax">to (₹)</FieldLabel>
              <input
                id="bmax"
                type="number"
                min={0}
                value={p.budgetMax ?? ""}
                onChange={(e) => set({ budgetMax: e.target.value ? Number(e.target.value) : undefined })}
                className={inputClass + " w-40"}
              />
            </div>
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>What Gemini Nano sees</CardTitle>
          <Badge tone="local" dot>
            On-device only
          </Badge>
        </CardHeader>
        <CardBody>
          <p className="font-mono text-[12.5px] leading-relaxed text-foreground">
            {ctx ?? "Nothing yet. Set a size, brand, style or colour to personalise results."}
          </p>
          <p className="mt-2 text-[12px] text-muted-foreground">
            Cloud requests get none of this. Cloud results are re-ranked with it here, on your device.
          </p>
        </CardBody>
      </Card>
    </div>
  );
}

export const profileModule: WorkspaceModule = {
  id: "profile",
  label: "My Profile",
  icon: UserRound,
  description: "Sizes, brands, styles and budget that personalise results — kept on this device.",
  systemInstruction: "",
  Panel: ProfilePanel,
};
