import { useEffect, useState, type ReactNode } from 'react'
import clsx from 'clsx'
import {
  IconChevronDownOutline14,
  IconKeyOutline16,
  FishLogo,
  ProviderIcon,
  Menu,
  Tooltip,
  type MenuEntry,
} from '@/components/ui'
import type { ModelOption } from '@/types/chat'
import { PLATFORM_MODEL_ID } from '@/types/chat'
import type { LlmProviderCatalog, UserLLMKey } from '@/services/api'
import { useSettingsStore } from '@/store/useSettingsStore'
import { useLlmCatalogStore } from '@/store/useLlmCatalogStore'
import { providerLabel } from '@/constants/providers'
import { resolveEffortForModel } from './effort'
import css from './ModelSelect.module.css'

export { EFFORT_LEVELS, EFFORT_LABELS, effortIdsForModel, effortOptionsForModel, resolveEffortForModel } from './effort'
export type { EffortLevel } from './effort'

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

export function keyModelOptionId(keyId: string): string {
  return `key:${keyId}`
}

const ADD_KEY_ID = '__add_key__'

/** Display name for a BYOK key: its model, never the memo label alone. */
export function displayModelForKey(
  key: Pick<UserLLMKey, 'default_model' | 'provider' | 'label'>,
  providers?: readonly LlmProviderCatalog[],
): string {
  return key.default_model
    || providers?.find((p) => p.id === key.provider)?.default_model
    || key.label
}

export function ModelSelect({
  models,
  selectedEffort,
  locked = false,
  llmKeys = [],
  selectedLlmKeyId = null,
  onSelectLlmKey,
  onSelect,
}: ModelSelectProps) {
  const [open, setOpen] = useState(false)
  const catalogProviders = useLlmCatalogStore((state) => state.providers)
  const fetchCatalog = useLlmCatalogStore((state) => state.fetchProviders)

  useEffect(() => { void fetchCatalog() }, [fetchCatalog])

  const activeKeys = llmKeys.filter((key) => key.is_active)
  const selectedKey = activeKeys.find((key) => key.id === selectedLlmKeyId) || null

  // The dropdown lists only selectable sources and renders through the
  // shared sidebar Menu (small variant): the project-default model first,
  // then the user's own keys grouped by provider. Catalog models that need
  // a key are deliberately not listed here (they looked identical to
  // selectable rows and forced the menu to scroll); the footer
  // "Thêm API key" row leads to Settings where keys are managed.
  // Selecting a key always also attaches it to the session, so the label
  // can never drift from the credential actually used. Reasoning effort is
  // adjusted from the composer's effort pill, not a hover submenu here.
  const platformModel: ModelOption = models.find((m) => m.id === PLATFORM_MODEL_ID) || {
    id: PLATFORM_MODEL_ID,
    name: 'Free',
    provider: 'openai',
  }
  // The platform tier is presented as the short "Free" tag in this selector.
  const platformDisplayName = 'Free'
  const providerGroups: { provider: string; keys: UserLLMKey[] }[] = []
  for (const key of activeKeys) {
    const group = providerGroups.find((g) => g.provider === key.provider)
    if (group) group.keys.push(key)
    else providerGroups.push({ provider: key.provider, keys: [key] })
  }

  const modelLabel = selectedKey
    ? displayModelForKey(selectedKey, catalogProviders)
    : platformDisplayName
  const triggerProvider = selectedKey?.provider || platformModel.provider

  const openAddKeySettings = () => {
    setOpen(false)
    useSettingsStore.getState().openSettings('api-keys')
  }

  const chooseKey = (keyId: string | null) => {
    onSelectLlmKey?.(keyId)
    const key = keyId === null ? null : activeKeys.find((k) => k.id === keyId) || null
    const effort = key
      ? resolveEffortForModel(catalogProviders, key.provider, displayModelForKey(key, catalogProviders), selectedEffort)
      : selectedEffort
    onSelect(keyId === null ? PLATFORM_MODEL_ID : keyModelOptionId(keyId), effort)
    setOpen(false)
  }

  const handleSelect = (id: string) => {
    if (id === ADD_KEY_ID) {
      openAddKeySettings()
    } else if (id === platformModel.id) {
      chooseKey(null)
    } else {
      chooseKey(id)
    }
  }

  const twoLineLabel = (name: string, subtitle: string): ReactNode => (
    <span className={css.optionCopy}>
      <span className={css.modelName}>{name}</span>
      <span className={css.description}>{subtitle}</span>
    </span>
  )

  const menuItems: MenuEntry[] = [
    {
      id: platformModel.id,
      label: platformDisplayName,
      icon: <FishLogo size={22} className={css.projectLogoIcon} />,
      disabled: locked,
    },
  ]
  for (const group of providerGroups) {
    menuItems.push({ type: 'separator', id: `sep-${group.provider}` })
    menuItems.push({ type: 'label', id: `group-${group.provider}`, text: providerLabel(group.provider) })
    for (const key of group.keys) {
      const modelName = displayModelForKey(key, catalogProviders)
      menuItems.push({
        id: key.id,
        // Name only: the model itself. Provider context stays in the group
        // label and icon; no memo subtitle or default tag.
        label: modelName,
        icon: <ProviderIcon provider={key.provider} size={14} />,
        disabled: locked,
      })
    }
  }
  if (activeKeys.length === 0) {
    menuItems.push({ type: 'separator', id: 'sep-add-key' })
    menuItems.push({
      id: ADD_KEY_ID,
      label: twoLineLabel('Thêm API key của bạn', 'Dùng model riêng và không bị tính vào hạn mức của dự án.'),
      icon: <IconKeyOutline16 size={14} />,
      disabled: locked,
    })
  }

  const footer: MenuEntry[] | undefined = activeKeys.length > 0
    ? [{
        id: ADD_KEY_ID,
        label: 'Thêm API key',
        icon: <IconKeyOutline16 size={14} />,
        disabled: locked,
      }]
    : undefined

  const trigger = (
    <Tooltip label={modelLabel} delayMs={300}>
      <button
        type="button"
        className={css.trigger}
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={locked}
        onClick={() => setOpen((prev) => !prev)}
      >
        {selectedKey ? (
          <ProviderIcon provider={triggerProvider} size={16} />
        ) : (
          <span className={css.projectLogo} aria-hidden="true">
            <FishLogo size={22} className={css.projectLogoIcon} />
          </span>
        )}
        <span className={css.triggerLabel}>{modelLabel}</span>
        <IconChevronDownOutline14 className={clsx(css.chevron, open && css.chevronOpen)} />
      </button>
    </Tooltip>
  )

  return (
    <div className={css.root}>
      <Menu
        open={open}
        anchor={trigger}
        items={menuItems}
        footer={footer}
        selectedId={selectedKey?.id ?? platformModel.id}
        onSelect={handleSelect}
        onClose={() => setOpen(false)}
        side="top"
        align="end"
        portal
        small
      />
    </div>
  )
}
