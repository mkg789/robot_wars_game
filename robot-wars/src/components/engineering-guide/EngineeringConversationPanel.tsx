import { useState, type FormEvent } from "react";
import type { EngineeringConversationState } from "../../features/engineering-actions/engineeringActionsApi";
import type { EngineeringFinding } from "../../features/engineering-guide/engineeringGuideApi";

export interface EngineeringConversationPanelProps {
  readonly finding: EngineeringFinding;
  readonly conversation: EngineeringConversationState;
  readonly onSendMessage: (finding: EngineeringFinding, question: string) => void;
  readonly onRefreshContext?: (finding: EngineeringFinding) => void;
  readonly onRequestActionPreview?: (
    finding: EngineeringFinding,
    actionId: string
  ) => void;
  readonly onClose: () => void;
}

const QUICK_PROMPTS: readonly {
  readonly label: string;
  readonly question: string;
}[] = [
  { label: "Why did this happen?", question: "Why did this issue occur?" },
  { label: "Impact on robot", question: "What impact does this have on the robot?" },
  { label: "Alternatives", question: "What are the alternative solutions?" },
  { label: "How to fix manually", question: "How do I fix this manually?" },
  { label: "Fix this issue", question: "Fix this issue" },
];

export function EngineeringConversationPanel({
  finding,
  conversation,
  onSendMessage,
  onRefreshContext,
  onRequestActionPreview,
  onClose,
}: EngineeringConversationPanelProps) {
  const [draft, setDraft] = useState("");

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) return;
    onSendMessage(finding, trimmed);
    setDraft("");
  };

  return (
    <div
      className="eng-chat-panel"
      data-testid="engineering-conversation-panel"
      data-finding-id={finding.id}
      data-stale={String(conversation.isStale)}
    >
      <div className="eng-quickfix-header">
        <span className="eng-action-state-badge preview">Assistant</span>
        <span className="eng-quickfix-workspace">
          {conversation.isStale ? "Context Outdated" : "Deterministic"}
        </span>
        {conversation.isStale && onRefreshContext && (
          <button
            type="button"
            className="sim-clear-selection-btn"
            onClick={() => onRefreshContext(finding)}
          >
            Refresh Context
          </button>
        )}
        <button
          type="button"
          className="sim-clear-selection-btn"
          onClick={onClose}
          aria-label="Close conversation"
        >
          Close
        </button>
      </div>

      {conversation.isStale && (
        <div
          className="eng-action-stale-banner"
          role="alert"
          data-testid="engineering-conversation-stale"
        >
          Robot configuration changed since earlier replies. Earlier recommendations are outdated — send a follow-up or refresh context.
        </div>
      )}

      <div className="eng-chat-thread">
        {conversation.messages.map((message) => (
          <div
            key={message.id}
            className={`eng-chat-msg ${message.role}`}
            data-testid="engineering-conversation-message"
            data-role={message.role}
            data-intent={message.intent}
          >
            <div className="eng-chat-msg-header">
              <span className="eng-quickfix-label">
                {message.role === "user" ? "You" : "Engineering Assistant"}
              </span>
            </div>
            <p className="eng-quickfix-text">{message.text}</p>

            {message.clarificationPrompt && (
              <p className="eng-chat-clarification">
                {message.clarificationPrompt}
              </p>
            )}

            {message.sections && (
              <div className="eng-chat-epistemic">
                {message.sections.verifiedData &&
                  message.sections.verifiedData.length > 0 && (
                    <div className="eng-chat-epistemic-group verified">
                      <span className="eng-chat-epistemic-tag">Verified Data</span>
                      <ul className="eng-quickfix-steps">
                        {message.sections.verifiedData.map((fact, idx) => (
                          <li key={`${message.id}-ver-${idx}`}>{fact}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                {message.sections.assumptions &&
                  message.sections.assumptions.length > 0 && (
                    <div className="eng-chat-epistemic-group assumption">
                      <span className="eng-chat-epistemic-tag">Assumptions</span>
                      <ul className="eng-quickfix-steps">
                        {message.sections.assumptions.map((item, idx) => (
                          <li key={`${message.id}-asm-${idx}`}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                {message.sections.unavailableInfo &&
                  message.sections.unavailableInfo.length > 0 && (
                    <div className="eng-chat-epistemic-group unavailable">
                      <span className="eng-chat-epistemic-tag">
                        Unavailable / Missing
                      </span>
                      <ul className="eng-quickfix-steps">
                        {message.sections.unavailableInfo.map((item, idx) => (
                          <li key={`${message.id}-unavail-${idx}`}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}
              </div>
            )}

            {message.alternatives && message.alternatives.length > 0 && (
              <div
                className="eng-chat-alternatives"
                data-testid="engineering-conversation-alternatives"
              >
                {message.alternatives.map((alt) => (
                  <div key={alt.id} className="eng-chat-alt-card">
                    <div className="eng-chat-alt-header">
                      <span
                        className={`eng-action-state-badge ${
                          alt.kind === "automatic-action" ? "available" : "manual"
                        }`}
                      >
                        {alt.kind === "automatic-action" ? "Auto-Fix" : "Manual"}
                      </span>
                      <strong className="eng-chat-alt-title">{alt.title}</strong>
                    </div>
                    <p className="eng-quickfix-text">{alt.description}</p>
                    {alt.advantages.length > 0 && (
                      <small className="eng-chat-alt-meta">
                        <strong>Pros:</strong> {alt.advantages.join(" ")}
                      </small>
                    )}
                    {alt.tradeOffs.length > 0 && (
                      <small className="eng-chat-alt-meta">
                        <strong>Trade-offs:</strong> {alt.tradeOffs.join(" ")}
                      </small>
                    )}
                    {alt.affectedTargets.length > 0 && (
                      <small className="eng-chat-alt-meta">
                        <strong>Affected:</strong> {alt.affectedTargets.join(", ")}
                      </small>
                    )}
                    {alt.kind === "automatic-action" &&
                      alt.actionId &&
                      onRequestActionPreview && (
                        <div className="eng-action-approval-bar">
                          <button
                            type="button"
                            className="sim-clear-selection-btn eng-action-preview-btn"
                            onClick={() =>
                              onRequestActionPreview(finding, alt.actionId!)
                            }
                          >
                            Preview Fix
                          </button>
                        </div>
                      )}
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="eng-chat-prompts" role="group" aria-label="Suggested engineering questions">
        {QUICK_PROMPTS.map((item) => (
          <button
            key={item.label}
            type="button"
            className="workshop-chip eng-chat-prompt-chip"
            onClick={() => onSendMessage(finding, item.question)}
          >
            {item.label}
          </button>
        ))}
      </div>

      <form className="eng-chat-form" onSubmit={handleSubmit}>
        <input
          type="text"
          className="eng-chat-input"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Ask about cause, impact, alternatives, or fix..."
          aria-label="Ask engineering assistant"
        />
        <button
          type="submit"
          className="sim-clear-selection-btn eng-chat-send-btn"
          disabled={!draft.trim()}
        >
          Ask
        </button>
      </form>
    </div>
  );
}
