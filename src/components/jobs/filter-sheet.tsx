"use client";

import { SlidersHorizontalIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

// The filter panel in a side sheet on small screens. The parent gives it a key built from the
// current filters, so choosing a filter (a new URL) mounts a fresh, closed sheet.
export function FilterSheet({ activeCount, children }: { activeCount: number; children: React.ReactNode }) {
  return (
    <Sheet>
      <SheetTrigger render={<Button variant="outline" />}>
        <SlidersHorizontalIcon data-icon="inline-start" />
        {activeCount ? `Filters (${activeCount})` : "Filters"}
      </SheetTrigger>
      <SheetContent side="left" className="overflow-y-auto">
        <SheetHeader>
          <SheetTitle>Filters</SheetTitle>
          <SheetDescription>Choose a filter to update the results.</SheetDescription>
        </SheetHeader>
        <div className="px-2 pb-6">{children}</div>
      </SheetContent>
    </Sheet>
  );
}
