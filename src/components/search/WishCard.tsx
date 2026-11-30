"use client";

import { Plus, X } from "lucide-react";
import type { RunResult, Wish, WishField } from "@/lib/hybrid/types";
import {
  BORDER_TYPES,
  COLOUR_HEX,
  COLOUR_NAMES,
  COLOUR_ROLES,
  FABRICS,
  MAX_MOTIFS,
  MAX_WISH_COLOURS,
  MOTIFS,
  OCCASIONS,
  ZARI,
  type ColourName,
  type ColourRole,
  type Provenance,
} from "@/lib/pudavai/vocabulary";
import { editWish } from "@/lib/pudavai/compile-wish";
import { labToHex } from "@/lib/vision/colour";
import { Badge, Card, CardBody, CardHeader, CardTitle, Chip, FieldLabel } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Stamp } from "@/components/common/Stamp";

const PROV_LABEL: Record<Provenance, string> = { measured: "measured", on_device_model: "on-device model", user: "you" };

function Prov({ wish, field }: { wish: Wish; field: WishField }) {
  const p = wish.provenance[field];
  return p ? <span className="ml-2 text-[11px] font-normal normal-case tracking-normal text-idle">· {PROV_LABEL[p]}</span> : null;
}

function Row<T extends string>({
  label,
  field,
  wish,
  options,
  value,
  onPick,
}: {
  label: string;
  field: WishField;
  wish: Wish;
  options: readonly T[];
  value: T;
  onPick: (v: T) => void;
}) {
  return (
    <div className="space-y-1.5">
      <FieldLabel>
        {label}
        <Prov wish={wish} field={field} />
      </FieldLabel>
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => (
          <Chip key={o} active={o === value} onClick={() => onPick(o)}>
            {o}
          </Chip>
        ))}
      </div>
    </div>
  );
}

/** Step 3: the wish as chips she can change, with the stamp of the call that made it. */
export function WishCard({
  wish,
  onChange,
  result,
  note,
}: {
  wish: Wish;
  onChange: (w: Wish) => void;
  result: RunResult | null;
  note: string | null;
}) {
  const setColour = (i: number, patch: Partial<{ role: ColourRole; name: ColourName }>) =>
    onChange(editWish(wish, "colours", wish.colours.map((c, j) => (j === i ? { role: patch.role ?? c.role, name: patch.name ?? c.name } : { role: c.role, name: c.name }))));

  return (
    <Card data-testid="wish-card">
      <CardHeader className="flex-wrap">
        <CardTitle>Your wish</CardTitle>
        {result ? <Stamp result={result} /> : <Badge tone="local">Made by you on this device · no AI call</Badge>}
      </CardHeader>
      <CardBody className="space-y-4">
        {note && <p className="rounded-[9px] bg-muted px-3 py-2 text-[12.5px] text-muted-foreground">{note}</p>}

        <div className="space-y-1.5">
          <FieldLabel>
            Colours (up to {MAX_WISH_COLOURS})
            <Prov wish={wish} field="colours" />
          </FieldLabel>
          <div className="space-y-2">
            {wish.colours.map((c, i) => (
              <div key={i} className="flex flex-wrap items-center gap-2">
                <span
                  className="size-6 shrink-0 rounded border border-border"
                  style={{ background: c.lab ? labToHex(c.lab) : COLOUR_HEX[c.name] }}
                  title={c.lab ? `measured Lab ${c.lab.map((v) => v.toFixed(1)).join(", ")}` : "reference colour"}
                />
                <select
                  aria-label="Colour role"
                  value={c.role}
                  onChange={(e) => setColour(i, { role: e.target.value as ColourRole })}
                  className="h-8 rounded-[9px] border border-border bg-surface px-2 text-[13px]"
                >
                  {COLOUR_ROLES.map((r) => (
                    <option key={r}>{r}</option>
                  ))}
                </select>
                <select
                  aria-label="Colour name"
                  value={c.name}
                  onChange={(e) => setColour(i, { name: e.target.value as ColourName })}
                  className="h-8 rounded-[9px] border border-border bg-surface px-2 text-[13px]"
                >
                  {COLOUR_NAMES.map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
                {c.lab && <Badge tone="local">measured</Badge>}
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label="Remove colour"
                  onClick={() => onChange(editWish(wish, "colours", wish.colours.filter((_, j) => j !== i).map(({ role, name }) => ({ role, name }))))}
                >
                  <X />
                </Button>
              </div>
            ))}
            {wish.colours.length < MAX_WISH_COLOURS && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  const role = COLOUR_ROLES.find((r) => !wish.colours.some((c) => c.role === r)) ?? "body";
                  onChange(editWish(wish, "colours", [...wish.colours.map(({ role, name }) => ({ role, name })), { role, name: "red" }]));
                }}
              >
                <Plus /> Add colour
              </Button>
            )}
          </div>
        </div>

        <Row label="Fabric" field="fabric" wish={wish} options={FABRICS} value={wish.fabric} onPick={(v) => onChange(editWish(wish, "fabric", v))} />
        <Row label="Border" field="borderType" wish={wish} options={BORDER_TYPES} value={wish.borderType} onPick={(v) => onChange(editWish(wish, "borderType", v))} />

        <div className="space-y-1.5">
          <FieldLabel>
            Motifs (up to {MAX_MOTIFS})
            <Prov wish={wish} field="motifs" />
          </FieldLabel>
          <div className="flex flex-wrap gap-1.5">
            {MOTIFS.map((m) => {
              const on = wish.motifs.includes(m);
              return (
                <Chip
                  key={m}
                  active={on}
                  onClick={() => {
                    const next = on ? wish.motifs.filter((x) => x !== m) : wish.motifs.length < MAX_MOTIFS ? [...wish.motifs, m] : wish.motifs;
                    onChange(editWish(wish, "motifs", next));
                  }}
                >
                  {m}
                </Chip>
              );
            })}
          </div>
        </div>

        <Row label="Zari" field="zari" wish={wish} options={ZARI} value={wish.zari} onPick={(v) => onChange(editWish(wish, "zari", v))} />
        <Row label="Occasion" field="occasion" wish={wish} options={OCCASIONS} value={wish.occasion} onPick={(v) => onChange(editWish(wish, "occasion", v))} />
      </CardBody>
    </Card>
  );
}
