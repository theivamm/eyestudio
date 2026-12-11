import type { CSSProperties } from 'react'
import './avatar.css'

export const AVATAR_OPTIONS = [
  '3ddd_01.png', '3ddd_05.png', '3ddd_04.png',
  'no_comments_12.png', 'no_comments_13.png',
  'upstream_01.png', 'upstream_09.png', 'upstream_10.png',
  'upstream_11.png', 'upstream_12.png', 'teamwork_01.png', 'cranks.png',
] as const

export function Avatar({ id, name, size, className, avatar }: {
  id?: string
  name?: string
  size?: number
  className?: string
  avatar?: string | null
}) {
  const identity = id || name || 'anonymous'
  let hash = 2166136261
  for (let i = 0; i < identity.length; i++) {
    hash = Math.imul(hash ^ identity.charCodeAt(i), 16777619) >>> 0
  }
  const initials = (name || '').trim().split(/\s+/).filter(Boolean)
    .slice(0, 2).map(part => Array.from(part)[0]).join('').toUpperCase() || '?'
  const selected = avatar && (AVATAR_OPTIONS as readonly string[]).includes(avatar) ? avatar : AVATAR_OPTIONS[hash % AVATAR_OPTIONS.length]
  const src = `${import.meta.env.BASE_URL}userpics/${selected}`
  const style = size !== undefined && Number.isFinite(size) && size > 0
    ? { '--avatar-size': `${size}px` } as CSSProperties
    : undefined

  return (
    <span
      className={`cw-avatar cw-avatar--${hash % 4}${className ? ` ${className}` : ''}`}
      style={style}
      aria-hidden="true"
      title={name}
    >
      <span className="cw-avatar__initials">{initials}</span>
      <img
        key={src}
        src={src}
        alt=""
        draggable={false}
        decoding="async"
        onError={event => { event.currentTarget.hidden = true }}
      />
    </span>
  )
}
