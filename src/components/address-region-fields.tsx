import { useState } from "react";
import { ChevronsUpDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Label } from "@/components/ui/label";
import directory from "@/lib/india-districts.json";

const states = Object.keys(directory);

function RegionPicker({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  function select(next: string) {
    if (next !== value) onChange(next);
    setOpen(false);
  }

  return (
    <div className="min-w-0 space-y-1.5">
      <Label>{label}</Label>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            role="combobox"
            aria-label={label}
            aria-expanded={open}
            disabled={!options.length && !value}
            className="w-full justify-between font-normal"
          >
            <span className="truncate">
              {value || (options.length ? "Select " + label : "Select a state first")}
            </span>
            <ChevronsUpDown className="size-4 shrink-0 opacity-60" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0" align="start">
          <Command>
            <CommandInput placeholder={"Search " + label} />
            <CommandList>
              <CommandEmpty>No matches found</CommandEmpty>
              {value && <CommandItem onSelect={() => select("")}>Clear selection</CommandItem>}
              {value && !options.includes(value) && (
                <CommandItem onSelect={() => select(value)}>{value} (saved)</CommandItem>
              )}
              {options.map((name) => (
                <CommandItem key={name} onSelect={() => select(name)}>
                  {name}
                </CommandItem>
              ))}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </div>
  );
}

export function AddressRegionFields({
  state,
  district,
  onChange,
}: {
  state: string;
  district: string;
  onChange: (patch: { state?: string; district: string }) => void;
}) {
  const match = states.find((name) => name.toLowerCase() === state.trim().toLowerCase());
  const districts = match ? directory[match as keyof typeof directory] : [];
  return (
    <>
      <RegionPicker
        label="State / Union Territory"
        value={state}
        options={states}
        onChange={(next) => onChange({ state: next, district: "" })}
      />
      <RegionPicker
        label="District"
        value={district}
        options={districts}
        onChange={(next) => onChange({ district: next })}
      />
    </>
  );
}
