import type { IconProps } from './icons/props.ts'
import css from './BrandWordmark.module.css'

/**
 * Render the RAGFlash brand wordmark with the VAI symbol.
 */
export function BrandWordmark({ size = 26.5, className }: IconProps) {
  return (
    <img
      src="/vai-harness-40-carlito-black-badge.svg"
      width={(size * 2155) / 773}
      height={size}
      className={[css.logo, className].filter(Boolean).join(' ')}
      style={{ objectFit: 'contain' }}
      alt="VAI HARNESS"
    />
  )
}
