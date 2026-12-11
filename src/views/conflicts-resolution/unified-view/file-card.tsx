import * as React from "react";

interface FileCardProps {
  filePath: string;
  // Omit to hide the conflict controls, for a file without conflict blocks
  conflictCount?: number;
  // A resolved file collapses by itself and reads RESOLVED
  resolved?: boolean;
  onPrevious?: () => void;
  onNext?: () => void;
  // File actions, kept in the sticky header under the conflict controls
  actions?: React.ReactNode;
  children: React.ReactNode;
}

/// One file of the unified view. The header stays visible while the body
/// scrolls. Collapsing only hides the body, so the editor stays mounted.
const FileCard = ({
  filePath,
  conflictCount,
  resolved = false,
  onPrevious,
  onNext,
  actions,
  children,
}: FileCardProps) => {
  const [collapsed, setCollapsed] = React.useState(false);

  // Resolving collapses the card; the chevron can open it again afterwards
  React.useEffect(() => {
    if (resolved) {
      setCollapsed(true);
    }
  }, [resolved]);

  const isResolved = resolved || conflictCount === 0;

  return (
    <section className="gitless-file-card">
      <header className="gitless-file-header">
        <button
          type="button"
          className="gitless-file-toggle"
          aria-expanded={!collapsed}
          aria-label={`${collapsed ? "Expand" : "Collapse"} ${filePath}`}
          onClick={() => setCollapsed((value) => !value)}
        >
          <svg
            className="gitless-chevron"
            viewBox="0 0 16 16"
            aria-hidden="true"
          >
            <path d={collapsed ? "M6 3l5 5-5 5" : "M3 6l5 5 5-5"} />
          </svg>
        </button>
        {/* A larger target for the pointer, the chevron is the keyboard control */}
        <span
          className="gitless-file-path"
          onClick={() => setCollapsed((value) => !value)}
        >
          {filePath}
        </span>
        {isResolved ? (
          <span className="gitless-conflict-badge gitless-resolved-badge">
            RESOLVED
          </span>
        ) : (
          <span className="gitless-conflict-badge">CONFLICT</span>
        )}
        {conflictCount !== undefined && !resolved && (
          <div className="gitless-file-controls">
            <span>
              {conflictCount === 1 ? "1 conflict" : `${conflictCount} conflicts`}
            </span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              className="gitless-text-button"
              disabled={conflictCount <= 1}
              onClick={onPrevious}
            >
              ↑ Before
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              className="gitless-text-button"
              disabled={conflictCount <= 1}
              onClick={onNext}
            >
              Next ↓
            </button>
          </div>
        )}
        {actions && (
          <div className="gitless-file-header-actions" hidden={collapsed}>
            {actions}
          </div>
        )}
      </header>
      <div className="gitless-file-body" hidden={collapsed}>
        {children}
      </div>
    </section>
  );
};

export default FileCard;
