import type { ReactNode } from 'react'

/** Yttre länk. Bara http(s) blir klickbart. */
export const SafeLink = ({ href, children }: { href: string | null; children: ReactNode }) =>
  href && /^https?:\/\//i.test(href) ? (
    <a href={href} target="_blank" rel="noopener noreferrer nofollow" className="wrap">{children}</a>
  ) : (
    <>{children}</>
  )
