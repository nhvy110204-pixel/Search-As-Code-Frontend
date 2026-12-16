import { Tooltip } from '@/components/ui'
import css from './ModeLabel.module.css'

export interface ModeLabelProps {
  label?: string
}

/** Session-header active-mode label (from backend preferences.modes):
 *  static chrome, never a control. */
export function ModeLabel({ label = 'Normal' }: ModeLabelProps) {
  return (
    <Tooltip label={`Active mode: ${label}`} delayMs={300}>
      <span className={css.label}>
        <span>{label}</span>
      </span>
    </Tooltip>
  )
}
