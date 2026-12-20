import { Boxes } from 'lucide-react'
import claude from './logos/claude.svg'
import copilot from './logos/copilot.svg'
import deepseek from './logos/deepseek.svg'
import goose from './logos/goose.svg'
import kiro from './logos/kiro.svg'
import openai from './logos/openai.svg'
import opencode from './logos/opencode.svg'
import pi from './logos/pi.svg'

/** Display names as the host's acpBackendName gives them; Kiro Agent and Kiro CLI share one card. */
const NAMES: Record<string, string> = {
  kiro: 'Kiro',
  claude: 'Claude Code',
  codex: 'Codex',
  copilot: 'GitHub Copilot',
  antigravity: 'Google Antigravity',
  opencode: 'OpenCode',
  deepseek: 'DeepSeek',
  goose: 'Goose',
  pi: 'Pi',
  strands: 'Strands',
  mimocode: 'MiMo Code',
}

/** Card order: the harnesses that report plan windows first. */
export const ORDER = ['kiro', 'claude', 'codex', 'copilot', 'antigravity', 'opencode']

/** The CLI a person runs to refresh an expired sign-in. */
export const CLI: Record<string, string> = { antigravity: 'agy', codex: 'codex', claude: 'claude', kiro: 'kiro-cli', copilot: 'copilot' }

/** Harnesses whose plan windows this app reads. */
export const READS_QUOTA = new Set(['kiro', 'codex', 'antigravity'])

/** Harnesses that bill in Kiro credits rather than dollars. */
export const BILLS_CREDITS = new Set(['kiro'])

// Same marks as the host's HarnessLogo.tsx (website/src/assets/harness-logos), painted in currentColor.
const MARKS: Record<string, string> = { kiro, claude, codex: openai, copilot, deepseek, goose, opencode, pi }

export function harnessName(id: string): string {
  return NAMES[id] ?? id
}

/** The host's backend ids, folded the way the summary folds them (kas and kiro are one Kiro account). */
export function harnessGroup(id: string): string {
  return id === 'kas' ? 'kiro' : id
}

export function HarnessLogo({ id, size = 14 }: { id: string; size?: number }) {
  const url = MARKS[id]
  if (!url) return <Boxes size={size} aria-hidden="true" />
  return (
    <span
      aria-hidden="true"
      className="hu-mark"
      style={{ width: size, height: size, WebkitMaskImage: `url("${url}")`, maskImage: `url("${url}")` }}
    />
  )
}
