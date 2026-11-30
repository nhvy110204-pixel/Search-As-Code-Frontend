import { useState, useEffect, useRef } from 'react'
import clsx from 'clsx'
import { IconCloseOutline16, IconCheckOutline16, IconEditOutline16 } from '@/components/ui'
// IconCheckOutline16 still used for statusBadge & successMsg
import { useAuthStore } from '@/store/useAuthStore'
import { useThemeStore } from '@/store/useThemeStore'
import css from './UserProfileModal.module.css'

type EditField = 'fullName' | 'username' | 'email' | 'avatarUrl' | null
type ActivityTab = 'daily' | 'weekly' | 'cumulative'

// ── Demo heatmap data (deterministic, module-level) ──────────────
function buildDemoData() {
  const now = new Date()
  const startDate = new Date(now)
  startDate.setDate(startDate.getDate() - 52 * 7)
  startDate.setDate(startDate.getDate() - startDate.getDay()) // align Sunday

  const NUM_WEEKS = 53
  const weeks: number[][] = []
  for (let w = 0; w < NUM_WEEKS; w++) {
    const week: number[] = []
    for (let d = 0; d < 7; d++) {
      const date = new Date(startDate)
      date.setDate(startDate.getDate() + w * 7 + d)
      const month = date.getMonth()
      // Deterministic pseudo-random with sin
      const pseudo = Math.abs(Math.sin(w * 17 + d * 7 + 3))
      let value = 0
      if (month === 3)      value = pseudo < 0.38 ? Math.ceil(pseudo * 14) : 0
      else if (month === 4) value = pseudo < 0.45 ? Math.ceil(pseudo * 11) : 0
      else if (month === 5) value = pseudo < 0.14 ? Math.ceil(pseudo * 7)  : 0
      week.push(value)
    }
    weeks.push(week)
  }

  // Month label: first week of each new month
  const monthLabels: { label: string; col: number }[] = []
  let lastMonth = -1
  for (let w = 0; w < NUM_WEEKS; w++) {
    const d = new Date(startDate)
    d.setDate(startDate.getDate() + w * 7)
    const m = d.getMonth()
    if (m !== lastMonth) {
      monthLabels.push({ label: d.toLocaleDateString('en-US', { month: 'short' }), col: w })
      lastMonth = m
    }
  }

  return { weeks, monthLabels, startDate, NUM_WEEKS }
}

const DEMO = buildDemoData()
const CELL = 8   // px
const GAP  = 2   // px
const STEP = CELL + GAP

function cellColor(value: number, dark: boolean): string {
  if (value === 0) return dark ? '#2C2C2E' : '#EBEBEB'
  if (value < 3)  return '#BFDBFE'
  if (value < 6)  return '#93C5FD'
  if (value < 9)  return '#3B82F6'
  return '#1D4ED8'
}

// ── Component ────────────────────────────────────────────────────
export function UserProfileModal() {
  const { user, isProfileModalOpen, closeProfileModal, updateUserProfile, isLoading } = useAuthStore()
  const { isDark } = useThemeStore()

  const [fullName,  setFullName]  = useState('')
  const [username,  setUsername]  = useState('')
  const [email,     setEmail]     = useState('')
  const [avatarUrl, setAvatarUrl] = useState('')
  const [saveSuccess, setSaveSuccess] = useState(false)

  const [editingField, setEditingField] = useState<EditField>(null)
  const [draftValue,   setDraftValue]   = useState('')
  const [activityTab,  setActivityTab]  = useState<ActivityTab>('daily')
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (user && isProfileModalOpen) {
      setFullName(user.full_name  || '')
      setUsername(user.username   || '')
      setEmail(user.email         || '')
      setAvatarUrl(user.avatar_url || '')
      setSaveSuccess(false)
      setEditingField(null)
    }
  }, [user, isProfileModalOpen])

  useEffect(() => {
    if (editingField) setTimeout(() => inputRef.current?.focus(), 30)
  }, [editingField])

  useEffect(() => {
    if (!isProfileModalOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (editingField) { cancelEdit(); return }
        closeProfileModal()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isProfileModalOpen, editingField, closeProfileModal])

  if (!isProfileModalOpen || !user) return null

  const initialLetter = (user.full_name || user.username || 'U').charAt(0).toUpperCase()
  const daysSince = user.created_at
    ? Math.floor((Date.now() - new Date(user.created_at).getTime()) / 86400000)
    : 0
  const formattedDate = user.created_at
    ? new Date(user.created_at).toLocaleDateString('vi-VN', { year: 'numeric', month: 'short', day: 'numeric' })
    : '—'
  const role = user.metadata_?.role ? String(user.metadata_.role) : 'User'

  // ── Edit helpers ──────────────────────────────────────────────
  const startEdit = (field: EditField, value: string, e?: React.MouseEvent) => {
    e?.stopPropagation()
    setEditingField(field)
    setDraftValue(value)
  }

  const cancelEdit = () => { setEditingField(null); setDraftValue('') }

  const confirmEdit = async (e?: React.MouseEvent) => {
    e?.stopPropagation()
    if (!editingField) return
    const v = draftValue.trim()
    // Optimistic update
    if      (editingField === 'fullName')  setFullName(v)
    else if (editingField === 'username')  setUsername(v)
    else if (editingField === 'email')     setEmail(v)
    else if (editingField === 'avatarUrl') setAvatarUrl(v)
    setEditingField(null)

    const ok = await updateUserProfile({
      full_name:  editingField === 'fullName'  ? v || undefined : fullName  || undefined,
      username:   editingField === 'username'  ? v || undefined : username  || undefined,
      email:      editingField === 'email'     ? v || undefined : email     || undefined,
      avatar_url: editingField === 'avatarUrl' ? v || undefined : avatarUrl || undefined,
    })
    if (ok) { setSaveSuccess(true); setTimeout(() => setSaveSuccess(false), 3000) }
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter')  { e.preventDefault(); confirmEdit() }
    if (e.key === 'Escape') { e.preventDefault(); cancelEdit()  }
  }

  // Auto-save on blur (no buttons needed)
  const handleBlur = () => { confirmEdit() }

  // ── Render hero inline-editable text ─────────────────────────
  const renderEditable = (
    field: EditField,
    value: string,
    className: string,
    type = 'text',
    placeholder = '',
    emptyText = 'Chưa cập nhật',
  ) => {
    if (editingField === field) {
      return (
        <div className={css.heroInlineWrap} onClick={(e) => e.stopPropagation()}>
          <input
            ref={inputRef}
            type={type}
            className={css.heroInlineInput}
            value={draftValue}
            placeholder={placeholder}
            onChange={(e) => setDraftValue(e.target.value)}
            onKeyDown={handleKeyDown}
            onBlur={handleBlur}
          />
        </div>
      )
    }
    return (
      <div
        className={clsx(css.heroEditable, className)}
        onClick={(e) => startEdit(field, value, e)}
        title="Nhấn để chỉnh sửa"
      >
        <span className={css.heroEditableText}>
          {value || <em className={css.emptyHint}>{emptyText}</em>}
        </span>
        <span className={css.heroEditHint}><IconEditOutline16 size={12} /></span>
      </div>
    )
  }

  // ── Heatmap ───────────────────────────────────────────────────
  const { weeks, monthLabels, NUM_WEEKS } = DEMO
  const gridWidth = NUM_WEEKS * STEP - GAP

  return (
    <div className={css.overlay} role="presentation">
      <div className={css.mask} onClick={() => { cancelEdit(); closeProfileModal() }} aria-hidden="true" />

      <div className={css.dialog} role="dialog" aria-modal="true" aria-label="Hồ sơ cá nhân">

        {/* Close */}
        <button type="button" className={css.closeBtn} onClick={closeProfileModal} aria-label="Đóng">
          <IconCloseOutline16 size={14} />
        </button>

        {/* ── HERO ── */}
        <div className={css.hero}>

          {/* Avatar */}
          <div
            className={css.avatarWrap}
            onClick={(e) => editingField === 'avatarUrl' ? undefined : startEdit('avatarUrl', avatarUrl, e)}
            title="Nhấn để thay đổi ảnh"
          >
            <div className={css.avatarCircle}>
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={username}
                  className={css.avatarImg}
                  onError={(e) => { (e.currentTarget as HTMLElement).style.display = 'none' }}
                />
              ) : (
                <span>{initialLetter}</span>
              )}
            </div>
            <div className={css.avatarOverlay}>
              <IconEditOutline16 size={18} />
              <span>Thay đổi</span>
            </div>
          </div>

          {/* Avatar URL inline edit */}
          {editingField === 'avatarUrl' && (
            <div className={css.heroInlineWrap} onClick={(e) => e.stopPropagation()}>
              <input
                ref={inputRef}
                type="url"
                className={css.heroInlineInput}
                value={draftValue}
                placeholder="https://example.com/avatar.png"
                onChange={(e) => setDraftValue(e.target.value)}
                onKeyDown={handleKeyDown}
                onBlur={handleBlur}
              />
            </div>
          )}

          {/* Name */}
          {renderEditable('fullName', fullName, css.heroName, 'text', 'Họ và tên', 'Thêm tên hiển thị')}

          {/* Username */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            <span style={{ color: 'var(--dsw-alias-label-secondary,#888)', fontSize: 13 }}>@</span>
            {renderEditable('username', username, css.heroUsername, 'text', 'username', 'username')}
          </div>

          {/* Email */}
          {renderEditable('email', email, css.heroEmail, 'email', 'email@example.com', 'Thêm email')}

          {/* Status */}
          <span className={css.statusBadge}>
            <IconCheckOutline16 size={11} />
            {user.is_active ? 'Active' : 'Inactive'}
          </span>

          {/* Stats bar */}
          <div className={css.statsBar}>
            <div className={css.statItem}>
              <span className={css.statValue}>{daysSince}</span>
              <span className={css.statLabel}>Ngày hoạt động</span>
            </div>
            <div className={css.statItem}>
              <span className={css.statValue}>{role}</span>
              <span className={css.statLabel}>Vai trò</span>
            </div>
            <div className={css.statItem}>
              <span className={css.statValue}>{formattedDate}</span>
              <span className={css.statLabel}>Tham gia</span>
            </div>
          </div>
        </div>

        {/* ── TOKEN ACTIVITY ── */}
        <div className={css.activitySection}>
          <div className={css.activityHeader}>
            <span className={css.activityTitle}>Token activity</span>
            <div className={css.activityTabs}>
              {(['daily', 'weekly', 'cumulative'] as ActivityTab[]).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  className={clsx(css.activityTab, activityTab === tab && css.activityTabActive)}
                  onClick={() => setActivityTab(tab)}
                >
                  {tab.charAt(0).toUpperCase() + tab.slice(1)}
                </button>
              ))}
            </div>
          </div>

          {/* Heatmap grid */}
          <div className={css.heatmapWrap}>
            {/* Month labels */}
            <div className={css.monthRow} style={{ width: gridWidth }}>
              {monthLabels.map((ml) => (
                <div
                  key={ml.col}
                  className={css.monthLabel}
                  style={{ left: ml.col * STEP }}
                >
                  {ml.label}
                </div>
              ))}
            </div>

            {/* Cells */}
            <div className={css.heatmapGrid} style={{ width: gridWidth }}>
              {weeks.map((week, wi) => (
                <div key={wi} className={css.heatmapCol}>
                  {week.map((val, di) => (
                    <div
                      key={di}
                      className={css.heatCell}
                      style={{ width: CELL, height: CELL, background: cellColor(val, isDark) }}
                      title={val > 0 ? `${val * 1000} tokens` : undefined}
                    />
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* ── FOOTER ── */}
        <div className={css.footer}>
          {saveSuccess && (
            <span className={css.successMsg}>
              <IconCheckOutline16 size={13} />
              Đã lưu thành công!
            </span>
          )}
          <button type="button" className={css.closeFooterBtn} onClick={closeProfileModal}>
            Đóng
          </button>
        </div>
      </div>
    </div>
  )
}
