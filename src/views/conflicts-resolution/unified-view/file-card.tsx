import * as React from "react";

interface FileCardProps {
  filePath: string;
  // Omit to hide the conflict controls, for a file without conflict blocks
  conflictCount?: number;
  // A resolved file collapses by itself and reads RESOLVED
  resolved?: boolean;
  onPrevious?: () => void;
  onNext?: () => void;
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
          {collapsed ? "▸" : "▾"}
        </button>
        <span className="gitless-file-path">{filePath}</span>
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
              disabled={conflictCount === 0}
              onClick={onPrevious}
            >
              ↑ Before
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              className="gitless-text-button"
              disabled={conflictCount === 0}
              onClick={onNext}
            >
              Next ↓
            </button>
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
