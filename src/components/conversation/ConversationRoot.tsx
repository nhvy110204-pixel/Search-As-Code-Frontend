import { useState } from 'react'
import clsx from 'clsx'
import {
  Tooltip, BrandWordmark, FishLogo,
  IconFolderClose16, IconFolderOpen16, IconPanelLeftOutline16
} from '@/components/ui'
import { useChatStore } from '@/store/useChatStore'
import { useRightPanelStore } from '@/store/useRightPanelStore'
import { useProjectStore } from '@/store/useProjectStore'
import { useViewStore } from '@/store/useViewStore'
import { useAuthStore } from '@/store/useAuthStore'
import { EmptyHero } from './EmptyHero'
import { ChatView } from './ChatView'
import { InputBar } from './InputBar'
import { ModeLabel } from './ModeLabel'
import { QuestionComposer } from '@/components/questions/QuestionComposer'
import { PlanReviewPanel } from '@/components/questions/PlanReviewPanel'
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
  // Lát J: a turn paused for this user (plan review / ask_user). The
  // takeover replaces the composer until the answer is delivered.
  const pendingInteraction = useChatStore((state) => state.pendingInteraction)
  const interactionError = useChatStore((state) => state.interactionError)
  const answerInteraction = useChatStore((state) => state.answerInteraction)
  // Harness ``busy``: while an answer is in flight the takeover surface
  // freezes; a failed delivery re-enables it with the error in its footer.
  const [interactionBusy, setInteractionBusy] = useState(false)
  const settleQuestionCard = useChatStore((state) => state.settleQuestionCard)
  const submitInteraction = async (answer: string, decision?: 'approved' | 'rejected') => {
    setInteractionBusy(true)
    try {
      return await answerInteraction(answer, decision)
    } finally {
      setInteractionBusy(false)
    }
  }
  const { getActiveProject } = useProjectStore()
  const { navigateToProjectDetail } = useViewStore()

  const activeProject = getActiveProject()

  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null)
  const [isAddWsOpen, setIsAddWsOpen] = useState(false)

  const userPreferences = useChatStore((state) => state.userPreferences)
  const selectedModeId = useChatStore((state) => state.selectedModeId)
  const activeModeLabel =
    userPreferences?.modes.find((m) => m.id === selectedModeId)?.label ??
    userPreferences?.modes.find((m) => m.available)?.label ??
    userPreferences?.modes?.[0]?.label ??
    'Normal'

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
                    <ModeLabel label={activeModeLabel} />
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
              {/* The takeover floats ABOVE the composer (reference approval
                  card): the InputBar stays mounted below it - showing its
                  Stop affordance while the turn is paused - instead of
                  being replaced. Both cards share the composer measure
                  and clearance, so the stack has identical edges. */}
              {pendingInteraction && (
                pendingInteraction.kind === 'plan_review' ? (
                  <PlanReviewPanel
                    planContent={pendingInteraction.planContent}
                    busy={interactionBusy}
                    feedback={interactionError}
                    expiresAt={pendingInteraction.expiresAt ?? null}
                    onApprove={() => {
                      const target = pendingInteraction
                      void submitInteraction('', 'approved').then((ok) => {
                        if (ok) {
                          settleQuestionCard(
                            {
                              kind: 'plan_review',
                              items: [],
                              planContent: target.planContent,
                              decision: 'approved',
                            },
                            target.assistantMessageId,
                          )
                        }
                      })
                    }}
                    onReject={() => {
                      const target = pendingInteraction
                      void submitInteraction('', 'rejected').then((ok) => {
                        if (ok) {
                          settleQuestionCard(
                            {
                              kind: 'plan_review',
                              items: [],
                              planContent: target.planContent,
                              decision: 'rejected',
                            },
                            target.assistantMessageId,
                          )
                        }
                      })
                    }}
                  />
                ) : (
                  <QuestionComposer
                    busy={interactionBusy}
                    feedback={interactionError}
                    expiresAt={pendingInteraction.expiresAt ?? null}
                    questions={pendingInteraction.questions.map((q, idx) => ({
                      id: `${pendingInteraction.interactionId}-${idx}`,
                      question: q.question,
                      context: q.context,
                      options: q.options.length > 0 ? q.options : undefined,
                    }))}
                    onSubmit={(answers) => {
                      const batch = pendingInteraction.questions
                      const perQuestion = batch.map((q, idx) => {
                        const value = answers[`${pendingInteraction.interactionId}-${idx}`]
                        const text = Array.isArray(value) ? value.join(', ') : String(value || '')
                        return { question: q.question, answer: text.trim(), skipped: !text.trim() }
                      })
                      const text =
                        batch.length > 1
                          ? perQuestion.map((item) => `${item.question} -> ${item.answer || '(bỏ qua)'}`).join('\n')
                          : (perQuestion[0]?.answer ?? '')
                      const target = pendingInteraction
                      void submitInteraction(text).then((ok) => {
                        if (ok) {
                          settleQuestionCard(
                            { kind: 'question', items: perQuestion },
                            target.assistantMessageId,
                          )
                        }
                      })
                    }}
                    onSkip={() => {
                      const target = pendingInteraction
                      void submitInteraction('Bỏ qua câu hỏi này.').then((ok) => {
                        if (ok) {
                          settleQuestionCard(
                            {
                              kind: 'question',
                              items: target.questions.map((q) => ({
                                question: q.question,
                                answer: '',
                                skipped: true,
                              })),
                            },
                            target.assistantMessageId,
                          )
                        }
                      })
                    }}
                  />
                )
              )}
              <InputBar
                isStreaming={isStreaming}
                onSendMessage={sendMessage}
                onStopStreaming={stopStreaming}
              />
            </div>
          </>
        )}
      </div>

      <ImageLightbox url={lightboxUrl} onClose={() => setLightboxUrl(null)} />
      <AddWorkspaceModal open={isAddWsOpen} onClose={() => setIsAddWsOpen(false)} />
    </div>
  )
}
