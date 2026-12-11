import * as React from "react";
import { ConflictFile, ConflictResolution } from "src/sync-manager";
import DiffView from "./diff-view";
import {
  ConflictsResolvedScreen,
  NoConflictsScreen,
  ResetAllBar,
} from "../resolution-screens";
import PluginUninstallConflict from "../plugin-uninstall-conflict";
import FileCard from "./file-card";

const UnifiedView = ({
  initialFiles,
  totalCount,
  autoCloseDelay,
  contextLines,
  onFileResolved,
  onFileUnresolved,
  onConfirm,
  onReset,
  onClose,
}: {
  // Conflicts that still need to be resolved
  initialFiles: ConflictFile[];
  // All the conflicts found by the sync, including the already resolved ones
  totalCount: number;
  autoCloseDelay: number;
  contextLines: number;
  onFileResolved: (resolution: ConflictResolution) => void;
  onFileUnresolved?: (filePath: string) => void;
  onConfirm: () => void;
  onReset: () => void;
  onClose: () => void;
}) => {
  // Files stay in the list, in order, once resolved
  const [files] = React.useState(initialFiles);
  const [resolutions, setResolutions] = React.useState<Record<string, ConflictResolution>>({});
  // Files with block actions or edits that are not resolved yet
  const [changedFiles, setChangedFiles] = React.useState<ReadonlySet<string>>(new Set());
  const onChangedChange = (filePath: string, changed: boolean) => {
    setChangedFiles((previous) => {
      if (previous.has(filePath) === changed) {
        return previous;
      }
      const next = new Set(previous);
      if (changed) {
        next.add(filePath);
      } else {
        next.delete(filePath);
      }
      return next;
    });
  };
  // Guards onFileResolved against a second call before the state updates
  const resolvedPaths = React.useRef(new Set<string>());

  const onConflictResolved = (fileIndex: number, content: string, pluginUninstallChoice?: "keep-local" | "accept-uninstall") => {
    const filePath = files[fileIndex].filePath;
    if (resolvedPaths.current.has(filePath)) {
      return;
    }
    resolvedPaths.current.add(filePath);
    const resolution: ConflictResolution = {
      filePath,
      content,
      ...(pluginUninstallChoice ? { pluginUninstallChoice } : {}),
    };
    setResolutions((previous) => ({ ...previous, [filePath]: resolution }));
    onFileResolved(resolution);
  };

  const unresolve = (filePath: string) => {
    resolvedPaths.current.delete(filePath);
    setResolutions(({ [filePath]: _removed, ...rest }) => rest);
    onFileUnresolved?.(filePath);
  };

  const renderConflict = (file: ConflictFile, index: number) => {
    const resolution = resolutions[file.filePath];
    if (file.pluginUninstall) {
      return (
        <FileCard key={file.filePath} filePath={file.filePath} resolved={!!resolution}>
          {resolution ? (
            <p className="gitless-plugin-resolved">
              {resolution.pluginUninstallChoice === "keep-local"
                ? "Kept local files"
                : "Accepted uninstall"}
            </p>
          ) : (
            <PluginUninstallConflict
              pluginId={file.pluginUninstall.pluginId}
              localPaths={file.pluginUninstall.changedPaths}
              onResolve={(choice) => onConflictResolved(index, file.localContent, choice)}
            />
          )}
        </FileCard>
      );
    }
    return (
      <DiffView
        key={file.filePath}
        filePath={file.filePath}
        contextLines={contextLines}
        initialRemoteText={file.remoteContent || ""}
        initialLocalText={file.localContent || ""}
        resolvedContent={resolution?.content}
        onChangedChange={(changed) => onChangedChange(file.filePath, changed)}
        onUnresolve={() => unresolve(file.filePath)}
        onConflictResolved={(content: string) => {
          onConflictResolved(index, content);
        }}
      />
    );
  };

  const allResolved = files.length > 0 && files.every((file) => resolutions[file.filePath]);

  if (files.length === 0 || allResolved) {
    return (
      <React.StrictMode>
        {totalCount === 0 ? (
          <NoConflictsScreen onClose={onClose} />
        ) : (
          // We solved all conflicts, once confirmed we can resume syncing
          <ConflictsResolvedScreen
            delaySeconds={autoCloseDelay}
            onConfirm={onConfirm}
            onUndo={onReset}
          />
        )}
      </React.StrictMode>
    );
  }

  // Includes files resolved before the view was reopened
  const anyResolved = Object.keys(resolutions).length > 0 || totalCount > initialFiles.length;

  return (
    <React.StrictMode>
      <div className="gitless-conflict-view">
        <div className="gitless-conflict-scroll">
          {files.map(renderConflict)}
        </div>
        <ResetAllBar
          onReset={onReset}
          disabled={!anyResolved && changedFiles.size === 0}
        />
      </div>
    </React.StrictMode>
  );
};

export default UnifiedView;
