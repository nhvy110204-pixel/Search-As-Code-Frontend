import { useMemo, useState } from 'react'
import clsx from 'clsx'
import type { SessionStats } from '@/types/chat'
import {
  Tooltip, BrandWordmark, FishLogo,
  IconFolderClose16, IconFolderOpen16, IconPanelLeftOutline16
} from '@/components/ui'
import { useChatStore } from '@/store/useChatStore'
import { useRightPanelStore } from '@/store/useRightPanelStore'
import { useProjectStore } from '@/store/useProjectStore'
import { useViewStore } from '@/store/useViewStore'
import { useSettingsStore } from '@/store/useSettingsStore'
import { useAuthStore } from '@/store/useAuthStore'
import { EmptyHero } from './EmptyHero'
import { ChatView } from './ChatView'
import { InputBar } from './InputBar'
import { StatsLine } from './StatsLine'
import { AgentPresetLabel } from '@/components/agent-preset/AgentPresetLabel'
import { QuestionComposer } from '@/components/questions/QuestionComposer'
import { PlanReviewPanel } from '@/components/questions/PlanReviewPanel'
import { ApprovalPanel } from './ApprovalPanel'
import { ImageLightbox } from '@/components/attachment/ImageLightbox'
import { AddWorkspaceModal } from '@/components/layout/AddWorkspaceModal'
import { HeaderSettingsPopover } from '@/components/layout/HeaderSettingsPopover'
import css from './ConversationRoot.module.css'

export interface ConversationRootProps {
  onOpenMobileSidebar?: () => void
  isMobile?: boolean
}

export function ConversationRoot({ onOpenMobileSidebar, isMobile = false }: ConversationRootProps) {
  const {
    sessions,
    activeSessionId,
    isStreaming,
    sendMessage,
    stopStreaming,
    setMessageFeedback,
  } = useChatStore()
  const { getActiveProject } = useProjectStore()
  const { navigateToProjectDetail } = useViewStore()

  const activeProject = getActiveProject()

  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null)
  const [isAddWsOpen, setIsAddWsOpen] = useState(false)

  // Interactive takeover mock states
  const [pendingQuestions, setPendingQuestions] = useState<any[] | null>(null)
  const [pendingPlan, setPendingPlan] = useState<string | null>(null)
  const [pendingApproval, setPendingApproval] = useState<{ reason: string; command?: string } | null>(null)

  const { getActivePreset } = useSettingsStore()
  const activePreset = getActivePreset()

  const activeSession = sessions.find((s) => s.id === activeSessionId) || sessions[0]
  const messages = activeSession?.messages || []
  const isHero = messages.length === 0
  const isRightPanelOpen = useRightPanelStore((state) =>
    activeSession ? state.bySession[activeSession.id]?.isOpen ?? false : false,
  )
  const toggleRightPanel = useRightPanelStore((state) => state.togglePanel)
  const renderRightPanelToggle = (hero = false) => activeSession && (
    <Tooltip label="Mở khung nguồn" delayMs={300}>
      <button
        type="button"
        className={clsx(
          css.panelToggleButton,
          hero && css.heroPanelToggle,
          isRightPanelOpen && css.panelToggleHidden,
        )}
        onClick={() => toggleRightPanel(activeSession.id)}
        aria-label="Mở khung nguồn"
        aria-expanded={isRightPanelOpen}
        disabled={isRightPanelOpen}
      >
        <IconPanelLeftOutline16 size={16} className={css.panelToggleIcon} />
      </button>
    </Tooltip>
  )

  const computedSessionStats = useMemo<SessionStats | undefined>(() => {
    const userTurns = messages.filter((m) => m.role === 'user').length
    const assistantMsgs = messages.filter((m) => m.role === 'assistant' && m.stats)
    const totalSteps = messages.reduce((acc, m) => acc + (m.steps?.length || 0), 0)
    if (userTurns === 0 && totalSteps === 0 && assistantMsgs.length === 0) return undefined

    const llmMs = assistantMsgs.reduce((acc, m) => acc + (m.stats?.durationMs || 0), 0)
    const outputTokens = assistantMsgs.reduce((acc, m) => acc + (m.stats?.tokens || 0), 0)
    return {
      turns: userTurns,
      steps: totalSteps,
      llmMs,
      toolMs: 0,
      ttftMs: 0,
      ttftSteps: 0,
      decodeMs: llmMs,
      decodeTokens: outputTokens,
      outputTokens,
    }
  }, [messages])

  const handleDownloadSessionLog = () => {
    if (!activeSession) return
    const blob = new Blob([JSON.stringify(activeSession, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `session-${activeSession.id}-${Date.now()}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  const handleQuestionSubmit = (answers: Record<string, string | string[]>) => {
    const formatted = Object.entries(answers)
      .map(([k, v]) => `- ${k}: ${Array.isArray(v) ? v.join(', ') : v}`)
      .join('\n')
    sendMessage(`Câu trả lời của tôi:\n${formatted}`)
    setPendingQuestions(null)
  }

  const { isAuthenticated, openLoginModal } = useAuthStore()

  return (
    <div className={css.root} data-phase={isHero ? 'hero' : 'active'}>
      {/* 1. Top Header */}
      <header className={clsx(css.header, !isAuthenticated ? undefined : (isHero && !isMobile && css.headerHidden))}>
        {!isAuthenticated ? (
          /* Guest Top Header */
          <div className={css.titleRow}>
            <div className={css.guestBrand}>
              <BrandWordmark />
            </div>
            <div className={css.guestAuthCluster}>
              <HeaderSettingsPopover />
              <button
                type="button"
                className={css.guestLoginButton}
                onClick={() => openLoginModal('login')}
              >
                Đăng nhập
              </button>
              <button
                type="button"
                className={css.guestRegisterButton}
                onClick={() => openLoginModal('register')}
              >
                Đăng ký
              </button>
            </div>
          </div>
        ) : (
          /* Authenticated Header */
          (!isHero || isMobile) && (
            <div className={css.titleRow}>
              <div className={css.titleCluster}>
                {isMobile && onOpenMobileSidebar && (
                  <button
                    type="button"
                    className={css.mobileMenuButton}
                    onClick={onOpenMobileSidebar}
                    aria-label="Mở danh sách phiên"
                  >
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <line x1="3" y1="12" x2="21" y2="12" />
                      <line x1="3" y1="6" x2="21" y2="6" />
                      <line x1="3" y1="18" x2="21" y2="18" />
                    </svg>
                  </button>
                )}
                <nav className={css.crumbs} aria-label="Session title">
                  {activeProject && (
                    <Tooltip label="Quản lý tài liệu dự án" delayMs={400}>
                      <button
                        type="button"
                        onClick={() => navigateToProjectDetail(activeProject.id, 'documents')}
                        className={css.projectCrumbBtn}
                        aria-label={`Dự án: ${activeProject.name}`}
                      >
                        <span className={css.folderSwap}>
                          <IconFolderClose16 size={16} className={css.iconClosed} />
                          <IconFolderOpen16 size={16} className={css.iconOpen} />
                        </span>
                        <span className={css.projectCrumbName}>{activeProject.name}</span>
                        <span className={css.projectCrumbDivider}>/</span>
                      </button>
                    </Tooltip>
                  )}
                  <span className={css.crumbCurrent}>
                    {activeSession && !isHero ? activeSession.title : 'Cuộc trò chuyện mới'}
                  </span>
                </nav>

                {!isHero && (
                  <div className={css.headerActions}>
                    <AgentPresetLabel presetName={activePreset?.name || 'Standard mode'} />
                  </div>
                )}
              </div>
              {isHero && renderRightPanelToggle()}

              {!isHero && (
                <div className={css.headerUtilities}>
                  <HeaderSettingsPopover onDownloadSessionLog={handleDownloadSessionLog} />
                  {activeSession && (isMobile || !isRightPanelOpen) && renderRightPanelToggle()}
                </div>
              )}
            </div>
          )
        )}
      </header>
      {isHero && !isMobile && renderRightPanelToggle(true)}

      {/* 2. Scroll Body & Views */}
      <div className={css.scrollBody}>
        {isHero ? (
          isMobile ? (
            /* Mobile Hero Layout: EmptyHero centered in middle, InputBar fixed at bottom */
            <>
              <div className={css.heroView}>
                <EmptyHero onOpenWorkspacePicker={() => setIsAddWsOpen(true)} />
              </div>
              <div className={css.composerSeat}>
                <InputBar
                  hero
                  isStreaming={isStreaming}
                  onSendMessage={sendMessage}
                  onStopStreaming={stopStreaming}
                />
              </div>
            </>
          ) : (
            /* Desktop Hero Layout: Original stacked hero (Headline + Chips + InputBar together) */
            <div className={css.composerHero}>
              <EmptyHero onOpenWorkspacePicker={() => setIsAddWsOpen(true)} />
              <InputBar
                hero
                isStreaming={isStreaming}
                onSendMessage={sendMessage}
                onStopStreaming={stopStreaming}
              />
            </div>
          )
        ) : (
          /* Active Chat Layout (Desktop & Mobile): ChatView on top, InputBar at bottom */
          <>
            <div className={css.viewArea}>
              <ChatView
                messages={messages}
                sessionId={activeSession?.id}
                isStreaming={isStreaming}
                onFeedback={setMessageFeedback}
                onOpenImage={(url) => setLightboxUrl(url)}
              />
            </div>

            <div className={css.composerSeat}>
              {pendingQuestions ? (
                <QuestionComposer
                  questions={pendingQuestions}
                  onSubmit={handleQuestionSubmit}
                  onSkip={() => setPendingQuestions(null)}
                />
              ) : pendingPlan ? (
                <PlanReviewPanel
                  planContent={pendingPlan}
                  onApprove={() => {
                    sendMessage('Tôi đồng ý phê duyệt kế hoạch này. Hãy tiến hành thực hiện.')
                    setPendingPlan(null)
                  }}
                  onReject={() => {
                    sendMessage('Tôi từ chối kế hoạch này. Hãy điều chỉnh lại.')
                    setPendingPlan(null)
                  }}
                />
              ) : pendingApproval ? (
                <ApprovalPanel
                  reason={pendingApproval.reason}
                  command={pendingApproval.command}
                  onAllow={() => {
                    sendMessage('Đã cho phép thực thi lệnh.')
                    setPendingApproval(null)
                  }}
                  onReject={() => {
                    sendMessage('Đã từ chối thực thi lệnh.')
                    setPendingApproval(null)
                  }}
                />
              ) : (
                <>
                  <InputBar
                    isStreaming={isStreaming}
                    onSendMessage={sendMessage}
                    onStopStreaming={stopStreaming}
                  />
                  <StatsLine stats={activeSession?.stats ?? computedSessionStats} />
                </>
              )}
            </div>
          </>
        )}
      </div>

      <ImageLightbox url={lightboxUrl} onClose={() => setLightboxUrl(null)} />
      <AddWorkspaceModal open={isAddWsOpen} onClose={() => setIsAddWsOpen(false)} />
    </div>
  )
}
