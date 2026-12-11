import * as React from "react";
import { Notice } from "obsidian";

const screenStyle: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  justifyContent: "center",
  width: "100%",
  height: "100%",
  textAlign: "center",
};

const titleStyle: React.CSSProperties = {
  margin: "20px 0",
  fontWeight: "var(--h2-weight)",
  fontSize: "var(--h2-size)",
  lineHeight: "var(--line-height-tight)",
};

const subtitleStyle: React.CSSProperties = {
  margin: "20px 0",
  fontSize: "var(--font-text-size)",
  color: "var(--text-muted)",
  lineHeight: "var(--line-height-tight)",
};

/// Shown when the conflicts view has nothing to resolve, for example when it
/// gets opened manually while there are no conflicts.
export const NoConflictsScreen = ({ onClose }: { onClose: () => void }) => (
  <div style={screenStyle}>
    <div style={titleStyle}>No conflicts to resolve</div>
    <div style={subtitleStyle}>That's good, keep going</div>
    <button type="button" onClick={onClose}>Close</button>
  </div>
);

/// Shown after the last conflict has been resolved. Counts down and then
/// confirms the resolutions automatically, unless the user undoes them.
/// With a delay of 0 it confirms right away.
export const ConflictsResolvedScreen = ({
  delaySeconds,
  onConfirm,
  onUndo,
}: {
  delaySeconds: number;
  onConfirm: () => void;
  onUndo: () => void;
}) => {
  const [remaining, setRemaining] = React.useState(delaySeconds);
  const confirmedRef = React.useRef(false);

  const confirm = React.useCallback(() => {
    if (confirmedRef.current) {
      return;
    }
    confirmedRef.current = true;
    onConfirm();
  }, [onConfirm]);

  React.useEffect(() => {
    if (remaining <= 0) {
      confirm();
      return;
    }
    const timeout = setTimeout(() => setRemaining((r) => r - 1), 1000);
    return () => clearTimeout(timeout);
  }, [remaining, confirm]);

  if (delaySeconds <= 0) {
    return null;
  }

  return (
    <div style={screenStyle}>
      <div style={titleStyle}>All conflicts resolved</div>
      <div style={subtitleStyle}>Closing in {remaining}s…</div>
      <div style={{ display: "flex", gap: "var(--size-4-4)" }}>
        <button
          style={{
            backgroundColor: "var(--interactive-accent)",
            color: "var(--text-on-accent)",
          }}
          onClick={confirm}
        >
          OK
        </button>
        <button onClick={onUndo}>Undo</button>
      </div>
    </div>
  );
};

/// The armed reset disarms after this long without a second tap
const RESET_CONFIRM_MS = 2000;
/// A second tap sooner than this after arming is ignored, so a double tap can't reset
const RESET_MIN_SECOND_TAP_MS = 300;

/// Bar with the action to restore every conflict, disabled until something
/// was changed. Resetting throws away every resolution, so the first tap only
/// arms the button and a second tap, after a short pause, resets.
export const ResetAllBar = ({
  onReset,
  disabled = false,
}: {
  onReset: () => void;
  disabled?: boolean;
}) => {
  const [armed, setArmed] = React.useState(false);
  const armedAtRef = React.useRef(0);

  React.useEffect(() => {
    if (!armed) {
      return;
    }
    const timeout = setTimeout(() => setArmed(false), RESET_CONFIRM_MS);
    return () => clearTimeout(timeout);
  }, [armed]);

  const onClick = () => {
    if (!armed) {
      armedAtRef.current = Date.now();
      setArmed(true);
      new Notice("Tap again to reset all files", RESET_CONFIRM_MS);
      return;
    }
    if (Date.now() - armedAtRef.current < RESET_MIN_SECOND_TAP_MS) {
      return;
    }
    setArmed(false);
    onReset();
  };

  // The live region announces the label change to screen readers
  return (
    <div className="gitless-reset-all-bar" aria-live="polite">
      <button
        type="button"
        className={armed ? "gitless-footer-button is-armed" : "gitless-footer-button"}
        disabled={disabled}
        onClick={onClick}
      >
        {armed ? "Tap again to reset all" : "Reset all files"}
      </button>
    </div>
  );
};
