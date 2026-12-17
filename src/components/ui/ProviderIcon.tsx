import openAIIcon from '@/assets/provider-icons/openai.svg'
import anthropicIcon from '@/assets/provider-icons/anthropic.svg'
import geminiIcon from '@/assets/provider-icons/google-gemini.svg'
import deepSeekIcon from '@/assets/provider-icons/deepseek.svg'
import nvidiaIcon from '@/assets/provider-icons/nvidia.svg'
import qwenIcon from '@/assets/provider-icons/qwen.svg'
import xaiIcon from '@/assets/provider-icons/xai.svg'
import css from './ProviderIcon.module.css'

interface ProviderIconProps {
  provider: string
  size?: number
}

const PROVIDER_ICONS: Array<{ aliases: string[]; src: string; wide?: boolean; monochrome?: boolean }> = [
  { aliases: ['anthropic', 'claude'], src: anthropicIcon },
  { aliases: ['google', 'gemini'], src: geminiIcon, wide: true },
  { aliases: ['deepseek'], src: deepSeekIcon },
  { aliases: ['nvidia'], src: nvidiaIcon },
  { aliases: ['qwen'], src: qwenIcon },
  { aliases: ['xai', 'grok'], src: xaiIcon, monochrome: true },
  { aliases: ['openai', 'gpt'], src: openAIIcon, monochrome: true },
]

function findProviderIcon(provider: string) {
  const normalized = provider.toLowerCase().replace(/[_-]+/g, ' ')
  return PROVIDER_ICONS.find(({ aliases }) => aliases.some((alias) => normalized.includes(alias)))
}

export function ProviderIcon({ provider, size = 18 }: ProviderIconProps) {
  const icon = findProviderIcon(provider)
  if (!icon) return null

  return (
    <span
      aria-hidden="true"
      className={`${css.root}${icon.wide ? ` ${css.wide}` : ''}${icon.monochrome ? ` ${css.monochrome}` : ''}`}
      style={{ width: size, height: size }}
    >
      <img src={icon.src} alt="" />
    </span>
  )
}
