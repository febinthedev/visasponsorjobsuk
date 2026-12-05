import { MapPinIcon, SearchIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import type { Filters } from "@/lib/jobs/filters";

// A plain GET form: works without JavaScript and gives every search a shareable URL. The other
// filters ride along as hidden fields, so a new search keeps them.
export function SearchForm({ filters }: { filters: Filters }) {
  return (
    <form action="/" method="get" role="search" className="flex flex-col gap-2 sm:flex-row">
      <InputGroup className="h-11 bg-card sm:flex-[2]">
        <InputGroupAddon>
          <SearchIcon aria-hidden />
        </InputGroupAddon>
        <InputGroupInput name="q" defaultValue={filters.q} placeholder="Job title, skill or employer" aria-label="Job title, skill or employer" />
      </InputGroup>
      <InputGroup className="h-11 bg-card sm:flex-1">
        <InputGroupAddon>
          <MapPinIcon aria-hidden />
        </InputGroupAddon>
        <InputGroupInput name="location" defaultValue={filters.location} placeholder="Town or city" aria-label="Town or city" />
      </InputGroup>
      {filters.labels.map((l) => (
        <input key={l} type="hidden" name="label" value={l} />
      ))}
      {filters.category && <input type="hidden" name="category" value={filters.category} />}
      {filters.source && <input type="hidden" name="source" value={filters.source} />}
      {filters.salary && <input type="hidden" name="salary" value={filters.salary} />}
      {filters.remote && <input type="hidden" name="remote" value="1" />}
      <Button type="submit" size="lg" className="h-11 px-5">
        Search jobs
      </Button>
    </form>
  );
}
