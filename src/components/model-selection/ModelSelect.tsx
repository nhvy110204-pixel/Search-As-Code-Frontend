import { useState, useRef, useEffect, type KeyboardEvent, type FocusEvent } from 'react'
import clsx from 'clsx'
import {
  IconApiOutline14,
  IconCheckOutline16,
  IconChevronDownOutline14,
  IconChevronRightOutline14,
  ProviderIcon,
  Tooltip,
} from '@/components/ui'
import type { ModelOption } from '@/types/chat'
import type { UserLLMKey } from '@/services/api'
import { providerLabel } from '@/constants/providers'
import css from './ModelSelect.module.css'

type Pane = 'model' | 'key'

export interface EffortLevel {
  id: string
  name: string
  description?: string
}

export const EFFORT_LEVELS: EffortLevel[] = [
  { id: 'low', name: 'Low', description: 'Optimized speed for simple questions' },
  { id: 'medium', name: 'Medium', description: 'Balanced response speed and reasoning depth' },
  { id: 'high', name: 'High', description: 'Maximum reasoning and comprehensive logical analysis' },
]

export interface ModelSelectProps {
  models: ModelOption[]
  selectedModelId: string
  selectedEffort?: string
  locked?: boolean
  llmKeys?: UserLLMKey[]
  selectedLlmKeyId?: string | null
  onSelectLlmKey?: (keyId: string | null) => void
  onSelect: (modelId: string, effort?: string) => void
}

export function ModelSelect({
  models,
  selectedModelId,
  selectedEffort,
  locked = false,
  llmKeys = [],
  selectedLlmKeyId = null,
  onSelectLlmKey,
  onSelect,
}: ModelSelectProps) {
  const [open, setOpen] = useState(false)
  const [pane, setPane] = useState<Pane>('model')
  const [hoveredModelId, setHoveredModelId] = useState<string | null>(null)
  const [submenuTop, setSubmenuTop] = useState<number>(0)

  const rootRef = useRef<HTMLDivElement | null>(null)
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const menuRef = useRef<HTMLDivElement | null>(null)
  const hoverTimerRef = useRef<number | null>(null)

  const currentModel = models.find((m) => m.id === selectedModelId) || models[0]
  const hoveredModel = models.find((m) => m.id === hoveredModelId && m.reasoningEnabled !== false) || null
  const modelLabel = currentModel?.name || 'DeepSeek-V3'

  const activeKeys = llmKeys.filter((key) => key.is_active)
  const selectedKey = activeKeys.find((key) => key.id === selectedLlmKeyId) || null
  const keyLabel = selectedKey ? selectedKey.label : 'Khóa nền tảng'

  const cancelClearHover = () => {
    if (hoverTimerRef.current !== null) {
      window.clearTimeout(hoverTimerRef.current)
      hoverTimerRef.current = null
    }
  }

  const scheduleClearHover = () => {
    cancelClearHover()
    hoverTimerRef.current = window.setTimeout(() => {
      setHoveredModelId(null)
    }, 120)
  }

  useEffect(() => {
    if (!open) {
      cancelClearHover()
      setHoveredModelId(null)
      return
    }
    const closeOutside = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false)
        setPane('model')
      }
    }
    document.addEventListener('mousedown', closeOutside)
    return () => {
      document.removeEventListener('mousedown', closeOutside)
      cancelClearHover()
    }
  }, [open])

  const onRootKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape' && open) {
      event.preventDefault()
      if (pane !== 'model') setPane('model')
      else {
        setOpen(false)
        setPane('model')
      }
    }
  }

  const onBlur = (event: FocusEvent<HTMLDivElement>) => {
    if (event.relatedTarget instanceof Node && rootRef.current?.contains(event.relatedTarget)) return
    setOpen(false)
    setPane('model')
  }

  const chooseModel = (id: string, effortOverride?: string) => {
    onSelect(id, effortOverride ?? selectedEffort)
    setOpen(false)
    setPane('model')
    setHoveredModelId(null)
  }

  const chooseKey = (keyId: string | null) => {
    onSelectLlmKey?.(keyId)
    setOpen(false)
    setPane('model')
  }

  // Model provider groupings
  const deepseekModels = models.filter((m) => m.provider === 'deepseek' || m.id.includes('deepseek'))
  const otherModels = models.filter((m) => m.provider !== 'deepseek' && !m.id.includes('deepseek'))

  const handleModelHover = (m: ModelOption, el: HTMLElement) => {
    cancelClearHover()
    if (m.reasoningEnabled === false) {
      setHoveredModelId(null)
      return
    }
    if (menuRef.current) {
      const menuRect = menuRef.current.getBoundingClientRect()
      const rowRect = el.getBoundingClientRect()
      setSubmenuTop(Math.max(0, rowRect.top - menuRect.top))
    }
    setHoveredModelId(m.id)
  }

  const renderModelItem = (m: ModelOption) => {
    const isSelected = m.id === selectedModelId
    const supportsReasoning = m.reasoningEnabled !== false
    const isHovered = m.id === hoveredModel?.id
    return (
      <button
        key={m.id}
        type="button"
        role="menuitemradio"
        aria-checked={isSelected}
        className={clsx(css.option, isSelected && css.selected, isHovered && css.optionHovered)}
        onMouseEnter={(e) => handleModelHover(m, e.currentTarget)}
        onMouseLeave={scheduleClearHover}
        onFocus={(e) => handleModelHover(m, e.currentTarget)}
        onClick={() => chooseModel(m.id)}
      >
        <ProviderIcon provider={m.provider || m.id} />
        <span className={css.optionCopy}>
          <span className={css.modelName}>{m.name}</span>
          {m.description && <span className={css.description}>{m.description}</span>}
        </span>
        <span className={css.check}>
          {isSelected ? <IconCheckOutline16 /> : supportsReasoning ? <IconChevronRightOutline14 className={css.cellChevron} /> : null}
        </span>
      </button>
    )
  }

  return (
    <div ref={rootRef} className={css.root} onKeyDown={onRootKeyDown} onBlur={onBlur}>
      {/* Trigger Button (Figma 313:14108) */}
      <Tooltip label={modelLabel} delayMs={300}>
        <button
          ref={triggerRef}
          type="button"
          className={css.trigger}
          aria-haspopup="menu"
          aria-expanded={open}
          disabled={locked}
          onClick={() => {
            if (open) {
              setOpen(false)
              setPane('model')
            } else {
              setPane('model')
              setOpen(true)
            }
          }}
        >
          <ProviderIcon provider={currentModel?.provider || currentModel?.id || ''} size={16} />
          <span className={css.triggerLabel}>{modelLabel}</span>
          <IconChevronDownOutline14 className={clsx(css.chevron, open && css.chevronOpen)} />
        </button>
      </Tooltip>

      {/* Model Dropdown Menu */}
      {open && (
        <div ref={menuRef} className={css.menu} role="menu">
          {/* Model Selection Pane */}
          {pane === 'model' && (
            <>
              <div className={css.groups} onScroll={() => setHoveredModelId(null)}>
                {deepseekModels.length > 0 && (
                  <section className={css.group}>
                    <div className={css.groupTitle}>DeepSeek AI Models</div>
                    {deepseekModels.map(renderModelItem)}
                  </section>
                )}

                {otherModels.length > 0 && (
                  <section className={css.group}>
                    <div className={css.groupTitle}>Other Models</div>
                    {otherModels.map(renderModelItem)}
                  </section>
                )}
              </div>

              {hoveredModel && (
                <div
                  className={css.effortSubmenu}
                  style={{ top: submenuTop }}
                  role="menu"
                  aria-label={`Reasoning Effort cho ${hoveredModel.name}`}
                  onMouseEnter={cancelClearHover}
                  onMouseLeave={scheduleClearHover}
                >
                  <div className={css.groupTitle}>{hoveredModel.name} · Effort</div>
                  {EFFORT_LEVELS.map((lvl) => {
                    const isEffortSelected = hoveredModel.id === selectedModelId && lvl.id === (selectedEffort || 'high')
                    return (
                      <button
                        key={lvl.id}
                        type="button"
                        role="menuitemradio"
                        aria-checked={isEffortSelected}
                        className={clsx(css.option, isEffortSelected && css.selected)}
                        onClick={() => chooseModel(hoveredModel.id, lvl.id)}
                      >
                        <span className={css.optionCopy}>
                          <span className={css.modelName}>{lvl.name}</span>
                          {lvl.description && <span className={css.description}>{lvl.description}</span>}
                        </span>
                        <span className={css.check}>
                          {isEffortSelected && <IconCheckOutline16 />}
                        </span>
                      </button>
                    )
                  })}
                </div>
              )}

              {onSelectLlmKey && (
                <>
                  <div className={css.divider} />
                  <button
                    type="button"
                    role="menuitem"
                    className={css.cell}
                    onClick={() => setPane('key')}
                  >
                    <span className={css.cellLabel}>Khóa API</span>
                    <span className={css.cellValue}>{keyLabel}</span>
                    <IconChevronRightOutline14 className={css.cellChevron} />
                  </button>
                </>
              )}
            </>
          )}

          {/* API Key Selection Pane */}
          {pane === 'key' && (
            <div className={css.groups}>
              <button
                type="button"
                className={css.backBtn}
                onClick={() => setPane('model')}
              >
                ← Quay lại chọn Model
              </button>
              <section className={css.group}>
                <div className={css.groupTitle}>Nguồn xử lý</div>
                <button
                  type="button"
                  role="menuitemradio"
                  aria-checked={selectedLlmKeyId === null}
                  className={clsx(css.option, selectedLlmKeyId === null && css.selected)}
                  onClick={() => chooseKey(null)}
                >
                  <IconApiOutline14 size={16} />
                  <span className={css.optionCopy}>
                    <span className={css.modelName}>Khóa nền tảng</span>
                    <span className={css.description}>
                      Dùng hạn mức của gói miễn phí, không cần khóa riêng.
                    </span>
                  </span>
                  <span className={css.check}>
                    {selectedLlmKeyId === null && <IconCheckOutline16 />}
                  </span>
                </button>

                {activeKeys.map((key) => {
                  const isSelected = key.id === selectedLlmKeyId
                  return (
                    <button
                      key={key.id}
                      type="button"
                      role="menuitemradio"
                      aria-checked={isSelected}
                      className={clsx(css.option, isSelected && css.selected)}
                      onClick={() => chooseKey(key.id)}
                    >
                      <ProviderIcon provider={key.provider} size={16} />
                      <span className={css.optionCopy}>
                        <span className={css.modelName}>
                          {key.label}
                          {key.is_default && ' · Mặc định'}
                        </span>
                        <span className={css.description}>
                          {providerLabel(key.provider)}
                          {key.default_model ? ` · ${key.default_model}` : ''}
                        </span>
                      </span>
                      <span className={css.check}>
                        {isSelected && <IconCheckOutline16 />}
                      </span>
                    </button>
                  )
                })}
              </section>

              {activeKeys.length === 0 && (
                <section className={css.group}>
                  <div className={css.groupTitle}>Khóa của bạn</div>
                  <p className={css.description}>Chưa có khóa nào. Thêm khóa API trong Cài đặt → Khóa LLM.</p>
                </section>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
