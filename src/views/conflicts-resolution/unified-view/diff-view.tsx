import * as React from "react";
import CodeMirror from "@uiw/react-codemirror";
import { EditorView } from "@codemirror/view";
import { Extension, StateField, Text } from "@codemirror/state";

import diff, { DiffChunk } from "../diff";
import {
  conflictBlockStarts,
  createRangesStateField,
  stepBlockIndex,
} from "./ranges-state-field";
import {
  createLineDecorations,
  createResolutionDecorations,
} from "./decorations";
import { createLineNumberGutters } from "./line-numbers";
import { createCollapseStateField } from "../collapse-state-field";
import { computeCollapsedRegions } from "../collapse";
import FileCard from "./file-card";
import { assignBlocks, SourceSpan } from "./block-reset";
import { toLf, withLineEndings } from "./line-endings";

interface DiffViewProps {
  filePath: string;
  initialRemoteText: string;
  initialLocalText: string;
  onConflictResolved: (content: string) => void;
  contextLines: number;
  // Set once the file is resolved: the editor is replaced by a read-only
  // preview of this content and every footer button is disabled
  resolvedContent?: string;
  // Told when the file starts or stops differing from its original conflict
  onChangedChange?: (changed: boolean) => void;
  // Reset on a resolved file takes its resolution back
  onUnresolve?: () => void;
}

interface EditorSetup {
  extensions: Extension[];
  rangesStateField: StateField<ConflictRange[]>;
}

/// Create a unique document that combines text from the remote
/// and the local document depending on the diff chunks.
/// This returns a single string of the combined documents and the
/// ranges that specify whether a certain document range comes from
/// remote, local or both documents, so we can highlight them.
const createUnifiedDocument = (
  remoteText: string,
  localText: string,
  diffChunks: DiffChunk[],
): { doc: string; lineRanges: SourceSpan[] } => {
  const sortedChunks = [...diffChunks].sort(
    (a, b) => a.startLeftLine - b.startLeftLine,
  );

  const remoteLines = remoteText.split(/\r?\n/);
  const localLines = localText.split(/\r?\n/);

  let result: string[] = [];
  let lineRanges: SourceSpan[] = [];
  let linePosition = 0;
  let currentRange: SourceSpan | null = null;

  let remoteTextLine = 1;
  let localTextLine = 1;

  const addLine = (line: string, source: "remote" | "local" | "both") => {
    result.push(line);

    const startPos = linePosition;
    const endPos = linePosition + line.length;

    if (currentRange && currentRange.source === source) {
      // Extend existing range
      currentRange.to = endPos;
    } else {
      // Create new range
      if (currentRange) {
        lineRanges.push(currentRange);
      }
      currentRange = { from: startPos, to: endPos, source };
    }

    // Move position to start of next line
    linePosition = endPos + 1; // +1 for newline
  };

  // Process each chunk
  for (const chunk of sortedChunks) {
    // Add common lines before the chunk
    while (
      remoteTextLine < chunk.startLeftLine &&
      localTextLine < chunk.startRightLine
    ) {
      addLine(remoteLines[remoteTextLine - 1], "both");
      remoteTextLine++;
      localTextLine++;
    }

    // Add removed lines (from old text)
    for (let i = remoteTextLine; i < chunk.endLeftLine; i++) {
      addLine(remoteLines[i - 1], "remote");
    }

    // Add added lines (from new text)
    for (let i = localTextLine; i < chunk.endRightLine; i++) {
      addLine(localLines[i - 1], "local");
    }

    // Update line pointers
    remoteTextLine = chunk.endLeftLine;
    localTextLine = chunk.endRightLine;
  }

  // Add remaining common lines after the last chunk
  while (
    remoteTextLine <= remoteLines.length &&
    localTextLine <= localLines.length
  ) {
    if (
      remoteTextLine > remoteLines.length ||
      localTextLine > localLines.length
    )
      break;
    addLine(remoteLines[remoteTextLine - 1], "both");
    remoteTextLine++;
    localTextLine++;
  }

  // Add the final range if there is one
  if (currentRange) {
    lineRanges.push(currentRange);
  }

  return { doc: result.join("\n"), lineRanges };
};

const DiffView: React.FC<DiffViewProps> = ({
  filePath,
  initialRemoteText,
  initialLocalText,
  onConflictResolved,
  contextLines,
  resolvedContent,
  onChangedChange,
  onUnresolve,
}) => {
  const resolved = resolvedContent !== undefined;
  const editorViewRef = React.useRef<EditorView | null>(null);
  // Index into the conflict blocks of the block that Next or Before went to last
  const blockRef = React.useRef(-1);

  // Memoize so these are stable references across re-renders.
  // Without this, lineRanges would be a new array on every render (e.g. when
  // the conflict count updates), causing the editor setup below to be rebuilt
  // with original values, resetting all conflict resolution progress and
  // blanking the editor.
  const { doc, ranges, blocks } = React.useMemo(() => {
    // Compare with LF on both sides, so a line ending alone is not a conflict
    const remoteLf = toLf(initialRemoteText);
    const localLf = toLf(initialLocalText);
    const chunks = diff(remoteLf, localLf);
    const unified = createUnifiedDocument(remoteLf, localLf, chunks);
    const assigned = assignBlocks(unified.lineRanges, Text.of(unified.doc.split("\n")));
    return { doc: unified.doc, ranges: assigned.ranges, blocks: assigned.blocks };
  }, [initialRemoteText, initialLocalText]);

  const [blockCount, setBlockCount] = React.useState(
    () => conflictBlockStarts(ranges).length,
  );
  const [resetKey, setResetKey] = React.useState(0);
  const [changed, setChanged] = React.useState(false);
  React.useEffect(() => {
    onChangedChange?.(changed);
    // Only a new value matters, the callback is recreated on every render
  }, [changed]);

  const resetConflicts = () => {
    if (resolved) {
      onUnresolve?.();
    }
    setResetKey((prev) => prev + 1);
    setBlockCount(conflictBlockStarts(ranges).length);
    setChanged(false);
    blockRef.current = -1;
  };

  // Use a ref instead of useMemo to guarantee extensions stability.
  // React's useMemo is a performance hint, not a semantic guarantee — it may
  // discard and recompute the value even when deps haven't changed. If that
  // happens mid-session, react-codemirror calls view.reconfigure(), which
  // re-initialises the StateField with the original ranges (positions
  // based on the full original document) while the current doc is already
  // shorter due to user resolution actions. The decoration compute then calls
  // lineAt() with an out-of-bounds position and throws RangeError.
  // The component is keyed on resetKey, so a reset triggers a full remount
  // and this ref is naturally re-initialised to null.
  const editorSetupRef = React.useRef<EditorSetup | null>(null);
  if (editorSetupRef.current === null) {
    const conflictRangesField = createRangesStateField(ranges);
    // Line numbers of everything that differs between remote and local.
    const text = Text.of(doc.split("\n"));
    const changedRegions = ranges
      .filter((range) => range.source !== "both")
      .map((range) => ({
        start: text.lineAt(range.from).number,
        end: text.lineAt(range.to).number + 1,
      }));
    editorSetupRef.current = {
      rangesStateField: conflictRangesField,
      extensions: [
        createCollapseStateField(
          computeCollapsedRegions(changedRegions, text.lines, contextLines),
        ),
        conflictRangesField,
        createLineDecorations(conflictRangesField),
        createResolutionDecorations(
          conflictRangesField,
          () => editorViewRef.current!,
          blocks,
        ),
        createLineNumberGutters(conflictRangesField),
        EditorView.lineWrapping,
        EditorView.updateListener.of((update) => {
          const conflictRanges = update.state.field(conflictRangesField);
          const unresolved = conflictBlockStarts(conflictRanges).length;
          setBlockCount(unresolved);
          setChanged(
            unresolved !== conflictBlockStarts(ranges).length ||
              update.state.doc.toString() !== doc,
          );
        }),
        EditorView.editable.of(true),
        EditorView.theme({
          "&": {
            backgroundColor: "var(--background-primary)",
            color: "var(--text-normal)",
            borderTop: "1px solid var(--background-modifier-border)",
            borderBottom: "1px solid var(--background-modifier-border)",
          },
          ".cm-content": {
            padding: 0,
            caretColor: "var(--caret-color)",
            fontSize: "var(--font-text-size)",
            fontFamily: "var(--font-text)",
          },
          "&.cm-focused .cm-selectionBackground, .cm-selectionBackground": {
            background: "var(--text-selection)",
          },
          "&.cm-focused": {
            outline: 0,
          },
          "&.cm-focused .cm-cursor": {
            borderLeftColor: "var(--text-normal)",
          },
          // Remote is blue and local is teal, so no red or green
          ".cm-addedLine": {
            backgroundColor: "rgba(var(--color-cyan-rgb, 8, 185, 204), 0.2)",
          },
          ".cm-deletedLine": {
            backgroundColor: "rgba(var(--color-blue-rgb, 62, 99, 226), 0.15)",
          },
        }),
      ],
    };
  }
  const { extensions, rangesStateField } = editorSetupRef.current;

  // Scrolls to the next or previous unresolved block, wrapping around the ends
  const goToBlock = (step: 1 | -1) => {
    const view = editorViewRef.current;
    if (!view) {
      return;
    }
    const ranges = view.state.field(rangesStateField);
    const starts = conflictBlockStarts(ranges);
    if (starts.length === 0) {
      return;
    }
    blockRef.current = stepBlockIndex(blockRef.current, starts.length, step);
    const block = ranges[starts[blockRef.current]];
    view.dispatch({
      effects: EditorView.scrollIntoView(block.from, { y: "center" }),
    });
  };

  return (
    <FileCard
      filePath={filePath}
      conflictCount={resolved ? undefined : blockCount}
      resolved={resolved}
      onPrevious={() => goToBlock(-1)}
      onNext={() => goToBlock(1)}
      actions={
        <div className="gitless-file-actions">
          <button
            type="button"
            className="gitless-footer-button"
            aria-label="Accept all remote"
            disabled={resolved || blockCount === 0}
            onClick={() => onConflictResolved(initialRemoteText)}
          >
            All remote
          </button>
          <span className="gitless-action-divider" aria-hidden="true">|</span>
          <button
            type="button"
            className="gitless-footer-button"
            aria-label="Accept all local"
            disabled={resolved || blockCount === 0}
            onClick={() => onConflictResolved(initialLocalText)}
          >
            All local
          </button>
          <span className="gitless-action-divider" aria-hidden="true">|</span>
          <button
            type="button"
            className="gitless-footer-button"
            aria-label="Reset conflicts"
            disabled={!resolved && !changed}
            onClick={resetConflicts}
          >
            Reset all
          </button>
          <span className="gitless-action-divider" aria-hidden="true">|</span>
          <button
            type="button"
            className={
              !resolved && blockCount === 0
                ? "gitless-footer-button gitless-footer-button-primary"
                : "gitless-footer-button"
            }
            aria-label="Resolve conflict"
            disabled={resolved || blockCount > 0}
            onClick={() => {
              const content = editorViewRef.current!.state.doc.toString();
              onConflictResolved(
                withLineEndings(content, initialLocalText, initialRemoteText),
              );
            }}
          >
            Resolve
          </button>
        </div>
      }
    >
      {resolved ? (
        <pre className="gitless-resolved-preview">{resolvedContent}</pre>
      ) : (
        <CodeMirror
          key={resetKey}
          value={doc}
          theme="none"
          basicSetup={false}
          extensions={extensions}
          onCreateEditor={(view: EditorView) => {
            editorViewRef.current = view;
          }}
        />
      )}
    </FileCard>
  );
};

export default DiffView;
