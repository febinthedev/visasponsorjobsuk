import { BadgeCheckIcon, DoorOpenIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { Label } from "@/lib/jobs/filters";
import { LABEL_INFO } from "@/lib/jobs/labels";

const VARIANT = { sponsorship_offered: "offered", open_to_all: "open" } as const;
// Every label has its own icon and words, so it never depends on colour alone.
const ICON = { sponsorship_offered: BadgeCheckIcon, open_to_all: DoorOpenIcon };

export function JobLabel({ label, full = false, className }: { label: Label; full?: boolean; className?: string }) {
  const Icon = ICON[label];
  return (
    <Badge variant={VARIANT[label]} className={className}>
      <Icon data-icon="inline-start" aria-hidden />
      {full ? LABEL_INFO[label].name : LABEL_INFO[label].short}
    </Badge>
  );
}
