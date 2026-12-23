import type { PayModeOption } from "@/lib/constants";
import { Select } from "./ui";

/** Payment mode dropdown with the club's own modes; starts on `preferred` when the club still uses it. */
export function ModeSelect({ modes, preferred }: { modes: PayModeOption[]; preferred: string }) {
  return (
    <Select name="mode" required defaultValue={modes.some((m) => m.code === preferred) ? preferred : modes[0]?.code}>
      {modes.map((m) => (
        <option key={m.code} value={m.code}>
          {m.name}
        </option>
      ))}
    </Select>
  );
}
