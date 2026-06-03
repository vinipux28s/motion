import { Gauge, Laptop, RadioTower, Wifi, WifiOff } from "lucide-react";

import type { ConnectionMode } from "../App";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut,
} from "./ui/command";

type CommandSpeedPaletteProps = {
  mode: ConnectionMode;
  onModeChange: (mode: ConnectionMode) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function CommandSpeedPalette({
  mode,
  onModeChange,
  open,
  onOpenChange,
}: CommandSpeedPaletteProps) {
  function selectMode(nextMode: ConnectionMode) {
    onModeChange(nextMode);
    onOpenChange(false);
  }

  function modeItemClass(nextMode: ConnectionMode) {
    return mode === nextMode
      ? "border-l-2 border-l-accent bg-white/[0.055] text-foreground"
      : "border-l-2 border-l-transparent";
  }

  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Motion speed console"
      description="Switch the landing page demo between local and relay modes."
    >
      <CommandInput placeholder="Search workspace actions..." />
      <CommandList>
        <CommandEmpty>No matching action.</CommandEmpty>
        <CommandGroup heading="Workspace mode">
          <CommandItem className={modeItemClass("online")} onSelect={() => selectMode("online")}>
            <span className={`size-2 rounded-full ${mode === "online" ? "bg-accent shadow-[0_0_16px_rgba(16,185,129,0.9)]" : "bg-muted-foreground/35"}`} />
            <RadioTower className="size-4" />
            <span>Online relay sync</span>
            <CommandShortcut>{mode === "online" ? "Active" : "Cloud"}</CommandShortcut>
          </CommandItem>
          <CommandItem className={modeItemClass("offline")} onSelect={() => selectMode("offline")}>
            <span className={`size-2 rounded-full ${mode === "offline" ? "bg-amber-300 shadow-[0_0_16px_rgba(252,211,77,0.8)]" : "bg-muted-foreground/35"}`} />
            <WifiOff className="size-4" />
            <span>Offline local mode</span>
            <CommandShortcut>{mode === "offline" ? "Active" : "Local"}</CommandShortcut>
          </CommandItem>
        </CommandGroup>
        <CommandGroup heading="Signals">
          <CommandItem onSelect={() => selectMode("online")}>
            <span className="size-2 rounded-full bg-accent/70" />
            <Gauge className="size-4" />
            <span>Latency probe</span>
            <CommandShortcut>0 ms</CommandShortcut>
          </CommandItem>
          <CommandItem onSelect={() => selectMode("offline")}>
            <span className="size-2 rounded-full bg-amber-300/80" />
            <Laptop className="size-4" />
            <span>Local write path</span>
            <CommandShortcut>SQLite</CommandShortcut>
          </CommandItem>
          <CommandItem onSelect={() => selectMode("online")}>
            <span className="size-2 rounded-full bg-cyan-300/80" />
            <Wifi className="size-4" />
            <span>Reconnect relay</span>
            <CommandShortcut>CRDT</CommandShortcut>
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}
