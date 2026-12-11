import type {
  BehaviorBindingParametersSet,
  BehaviorParameterValueDescription,
  GetBehaviorDetailsResponse,
} from "@zmkfirmware/zmk-studio-ts-client/behaviors";
import type { BehaviorBinding } from "@zmkfirmware/zmk-studio-ts-client/keymap";

import { hid_usage_get_labels } from "../hid-usages";
import { validateValue } from "../behaviors/parameters";

// Text drawn on a key: `label` is the big centre text, `header` the small
// line above it (undefined = let the key fall back to the behavior name).
export interface BindingLabel {
  header?: string;
  label: string;
}

export interface LayerRef {
  id: number;
  name: string;
}

// ZMK packs implicit modifiers into the top byte of a HID usage
// (e.g. LS(N1) for "!"): bit 0 LCtrl, 1 LShift, 2 LAlt, 3 LGUI, 4-7 the
// right-hand versions.
const MOD_CTRL = 0x11;
const MOD_SHIFT = 0x22;
const MOD_ALT = 0x44;
const MOD_GUI = 0x88;

// US layout: what Shift + key types, keyed by keyboard-page usage id.
const SHIFTED: Record<number, string> = {
  0x1e: "!",
  0x1f: "@",
  0x20: "#",
  0x21: "$",
  0x22: "%",
  0x23: "^",
  0x24: "&",
  0x25: "*",
  0x26: "(",
  0x27: ")",
  0x2d: "_",
  0x2e: "+",
  0x2f: "{",
  0x30: "}",
  0x31: "|",
  0x33: ":",
  0x34: '"',
  0x35: "~",
  0x36: "<",
  0x37: ">",
  0x38: "?",
};

// Short forms for long parameter names that ZMK's built-in behaviors use.
const SHORT_CONSTANTS: Record<string, string> = {
  "Select Profile": "BT",
  "Disconnect Profile": "Disc",
  "Clear Selected Profile": "Clear",
  "Clear All Profiles": "Clr All",
  "Next Profile": "BT Next",
  "Previous Profile": "BT Prev",
};

const shortConstant = (name: string) => SHORT_CONSTANTS[name] ?? name;

export function hidUsageText(usage: number): string {
  const mods = (usage >>> 24) & 0xff;
  const page = (usage >> 16) & 0xff;
  const id = usage & 0xffff;

  const base =
    hid_usage_get_labels(page, id).short?.replace(/^Keyboard /, "") ?? "";

  let remaining = mods;
  let text = base;
  if (page === 7 && mods & MOD_SHIFT && SHIFTED[id]) {
    text = SHIFTED[id];
    remaining &= ~MOD_SHIFT;
  }

  // macOS order: Control, Option, Shift, Command.
  const prefix =
    (remaining & MOD_CTRL ? "⌃" : "") +
    (remaining & MOD_ALT ? "⌥" : "") +
    (remaining & MOD_SHIFT ? "⇧" : "") +
    (remaining & MOD_GUI ? "⌘" : "");

  return prefix + text;
}

function matchingDescription(
  value: number,
  values: BehaviorParameterValueDescription[],
  layerIds: number[]
): BehaviorParameterValueDescription | undefined {
  return values.find((v) => validateValue(layerIds, value, [v]));
}

function formatValue(
  value: number,
  values: BehaviorParameterValueDescription[],
  layers: LayerRef[]
): string | undefined {
  if (values.length === 0) return undefined;
  const desc = matchingDescription(
    value,
    values,
    layers.map((l) => l.id)
  );
  if (!desc || desc.nil) return undefined;
  if (desc.constant !== undefined) return shortConstant(desc.name);
  if (desc.range) return String(value);
  if (desc.hidUsage) return hidUsageText(value);
  if (desc.layerId)
    return layers.find((l) => l.id === value)?.name ?? `Layer ${value}`;
  return undefined;
}

function pickSet(
  binding: BehaviorBinding,
  sets: BehaviorBindingParametersSet[],
  layerIds: number[]
): BehaviorBindingParametersSet | undefined {
  return (
    sets.find(
      (s) =>
        validateValue(layerIds, binding.param1, s.param1) &&
        validateValue(layerIds, binding.param2, s.param2)
    ) ?? sets[0]
  );
}

export function bindingLabel(
  binding: BehaviorBinding,
  behavior: GetBehaviorDetailsResponse | undefined,
  layers: LayerRef[]
): BindingLabel {
  if (!behavior) {
    return { header: "Unknown", label: "" };
  }

  const name = behavior.displayName;

  switch (name) {
    case "Key Press":
      return { header: "", label: hidUsageText(binding.param1) };
    case "Transparent":
      return { header: "", label: "▽" };
    case "None":
      return { header: "", label: "" };
  }

  const set = pickSet(
    binding,
    behavior.metadata,
    layers.map((l) => l.id)
  );
  const p1 = set ? formatValue(binding.param1, set.param1, layers) : undefined;
  const p2 = set ? formatValue(binding.param2, set.param2, layers) : undefined;

  // No parameters (Bootloader, Studio Unlock, custom behaviors...): the
  // behavior name is the most useful label.
  if (p1 === undefined && p2 === undefined) {
    return { header: "", label: name };
  }

  if (p2 === undefined) {
    return { label: p1! };
  }

  // A command plus an argument, e.g. Bluetooth "Select Profile" + 0.
  const p1Desc = set
    ? matchingDescription(
        binding.param1,
        set.param1,
        layers.map((l) => l.id)
      )
    : undefined;
  if (p1Desc?.constant !== undefined) {
    return { label: `${p1} ${p2}` };
  }

  // Hold-tap style (mod-tap, layer-tap, custom hold-taps): param1 is the
  // hold action, param2 the tap. Show the tap big and the hold on top.
  return { header: p1, label: p2 };
}
