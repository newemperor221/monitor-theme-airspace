import manifest from "../../theme.json"
import { api } from "@/lib/api"

export type AirspaceConfig = {
  show_radar: boolean
  show_summary: boolean
  radar_hub_country: "CN" | "US" | "DE" | "NONE"
  default_view: "strips" | "table"
  default_theme: "dark" | "light" | "system"
  cjk_font: "system" | "noto-cn" | "noto-google"
  show_card_ping: boolean
  show_remark: boolean
  show_billing: boolean
}

export const DEFAULT_CONFIG: AirspaceConfig = {
  show_radar: true,
  show_summary: true,
  radar_hub_country: "CN",
  default_view: "strips",
  default_theme: "dark",
  cjk_font: "system",
  show_card_ping: true,
  show_remark: true,
  show_billing: true,
}

type ManifestField =
  | { type: "title"; label: string }
  | {
      type: "boolean" | "select" | "string" | "number"
      key: keyof AirspaceConfig
      default: unknown
      options?: { value: string; label: string }[]
    }

/**
 * Merges operator settings saved on the hub over the defaults declared in
 * `theme.json`, validating both value types and select option whitelists.
 * Older hubs without `/api/themes/{short}/config` fall back cleanly to defaults.
 */
export function resolveConfig(saved: Record<string, unknown>): AirspaceConfig {
  const result: Record<string, unknown> = { ...DEFAULT_CONFIG }
  for (const field of manifest.config as ManifestField[]) {
    if (field.type === "title") continue
    const raw = saved[field.key]
    if (typeof raw !== typeof field.default) {
      result[field.key] = field.default
      continue
    }
    if (field.type === "select" && field.options) {
      const allowed = field.options.some((o) => o.value === raw)
      result[field.key] = allowed ? raw : field.default
    } else {
      result[field.key] = raw
    }
  }
  return result as AirspaceConfig
}

export function loadConfig(): Promise<AirspaceConfig> {
  return api<Record<string, unknown>>(`/themes/${manifest.short}/config`)
    .then(resolveConfig)
    .catch(() => ({ ...DEFAULT_CONFIG }))
}
