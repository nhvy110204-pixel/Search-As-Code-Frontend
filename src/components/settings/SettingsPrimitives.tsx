import type { HTMLAttributes, ReactNode } from 'react'
import clsx from 'clsx'
import css from './SettingsPrimitives.module.css'

export function SettingsSection({
  title,
  children,
  className,
  style,
}: {
  title?: string
  children: ReactNode
  className?: string
  style?: React.CSSProperties
}) {
  return (
    <section className={clsx(css.section, className)} style={style}>
      {title && <h4 className={css.sectionTitle}>{title}</h4>}
      {children}
    </section>
  )
}

export function SettingsCard({
  className,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return <div className={clsx(css.card, className)} {...props} />
}
