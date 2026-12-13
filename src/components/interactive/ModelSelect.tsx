import { useState, useRef, useEffect } from 'react'
import { IconSparkle16, IconChevronDownOutline14, IconCheckOutline16, ProviderIcon } from '@/components/ui'
import type { ModelOption } from '@/types/chat'
import { PLATFORM_MODEL_ID } from '@/types/chat'
import type { UserLLMKey } from '@/services/api'
import { useSettingsStore } from '@/store/useSettingsStore'
import { providerLabel } from '@/constants/providers'
import css from './ModelSelect.module.css'

export interface ModelSelectProps {
  models: ModelOption[]
  selectedModelId: string
  onSelect: (modelId: string) => void
  llmKeys?: UserLLMKey[]
  selectedLlmKeyId?: string | null
  onSelectLlmKey?: (keyId: string | null) => void
}

export function keyModelOptionId(keyId: string): string {
  return `key:${keyId}`
}

export function ModelSelect({
  models,
  selectedModelId,
  onSelect,
  llmKeys = [],
  selectedLlmKeyId = null,
  onSelectLlmKey,
}: ModelSelectProps) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  const activeKeys = llmKeys.filter((key) => key.is_active)
  const selectedKey = activeKeys.find((key) => key.id === selectedLlmKeyId) || null
  const platformModel = models.find((m) => m.id === PLATFORM_MODEL_ID) || models[0]
  const keyOptions: ModelOption[] = activeKeys.map((key) => ({
    id: keyModelOptionId(key.id),
    name: key.default_model || key.label,
    provider: key.provider,
    description: `${providerLabel(key.provider)} · ${key.label}`,
    reasoningEnabled: ['anthropic', 'deepseek'].includes(key.provider),
  }))
  const catalogModels = models.filter((m) => m.id !== PLATFORM_MODEL_ID)
  const selectableModels = [platformModel, ...keyOptions].filter(Boolean) as ModelOption[]

  const currentModel =
    selectableModels.find((m) => m.id === selectedModelId) ||
    (selectedKey ? keyOptions.find((m) => m.id === keyModelOptionId(selectedKey.id)) : undefined) ||
    platformModel
  const triggerLabel = selectedKey
    ? selectedKey.default_model || selectedKey.label
    : currentModel?.name || 'Mặc định của dự án'

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const chooseKey = (keyId: string | null) => {
    onSelectLlmKey?.(keyId)
    onSelect(keyId === null ? PLATFORM_MODEL_ID : keyModelOptionId(keyId))
    setOpen(false)
  }

  const openAddKeySettings = () => {
    setOpen(false)
    useSettingsStore.getState().openSettings('api-keys')
  }

  const renderOption = (model: ModelOption, isSelected: boolean, onClick: () => void, suffix?: string) => (
    <button
      key={model.id}
      type="button"
      className={css.option}
      data-active={isSelected}
      onClick={onClick}
    >
      <div className={css.optionHeader}>
        <span className={css.optionNameGroup}>
          <ProviderIcon provider={model.provider || model.id} />
          <span className={css.optionName}>{model.name}</span>
        </span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {model.reasoningEnabled && <span className={css.reasoningBadge}>CoT Thinking</span>}
          {suffix && <span className={css.optionDesc}>{suffix}</span>}
          {isSelected && <IconCheckOutline16 size={14} style={{ color: 'var(--dsw-alias-brand-primary)' }} />}
        </div>
      </div>
      {model.description && <span className={css.optionDesc}>{model.description}</span>}
    </button>
  )

  return (
    <div className={css.root} ref={ref}>
      <button
        type="button"
        className={css.trigger}
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
      >
        <IconSparkle16 size={14} style={{ color: 'var(--dsw-alias-brand-primary)' }} />
        <span>{triggerLabel}</span>
        <IconChevronDownOutline14 size={14} style={{ color: 'var(--dsw-alias-label-tertiary)' }} />
      </button>

      {open && (
        <div className={css.dropdown}>
          {platformModel &&
            renderOption(platformModel, selectedLlmKeyId === null, () => chooseKey(null))}
          {keyOptions.map((model) =>
            renderOption(
              model,
              selectedLlmKeyId !== null && model.id === keyModelOptionId(selectedLlmKeyId),
              () => chooseKey(model.id.slice(4)),
            ),
          )}
          {keyOptions.length === 0 && (
            <button type="button" className={css.option} onClick={openAddKeySettings}>
              <div className={css.optionHeader}>
                <span className={css.optionNameGroup}>
                  <span className={css.optionName}>Thêm API key của bạn</span>
                </span>
              </div>
              <span className={css.optionDesc}>
                Dùng model riêng và không bị tính vào hạn mức của dự án.
              </span>
            </button>
          )}
          {catalogModels.map((model) =>
            renderOption(model, false, openAddKeySettings, 'Thêm khóa'),
          )}
        </div>
      )}
    </div>
  )
}
