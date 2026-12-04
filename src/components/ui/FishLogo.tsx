import type { IconProps } from './icons/props.ts'

/**
 * Render the VAI logo.
 * @param props.size - width and height in px (default 24).
 * @param props.className - extra class for layout placement.
 * @returns the logo svg (aria-hidden; pair with the wordmark for accessibility).
 */
export function FishLogo({ size = 24, className }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      className={className}
      viewBox="0 0 1932 1932"
      fill="none"
      aria-hidden="true"
    >
      <g transform="translate(966 966) scale(1.6569) translate(-636.0 -396.0)">
        <path fill="currentColor" fillRule="evenodd" d="M300.0 396.0 L362.0 360.2 L489.5 433.8 L838.0 85.4 L888.0 56.5 L888.0 735.5 L826.0 699.7 L826.0 323.1 L688.0 323.1 L499.7 511.3 Z M826.0 185.1 L826.0 261.1 L750.0 261.1 Z"/>
        <polygon fill="currentColor" points="938.0,27.7 1000.0,-8.1 1000.0,800.1 938.0,764.3"/>
      </g>
    </svg>
  )
}
