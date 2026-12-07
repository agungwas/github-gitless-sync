import { EditorView } from "@codemirror/view";
import diff, { DiffChunk } from "../diff";
import EditorPane, { ForwardedReveal } from "./editor-pane";
import ActionsGutter from "./actions-gutter";
import * as React from "react";
import { computeCollapsedPairs } from "../collapse";
import {
  createCollapseStateField,
  RevealCollapsedEffect,
  RevealOperation,
} from "../collapse-state-field";

// Both fields get the regions in pair order, so a reveal id means the same
// unchanged run in both panes.
const createCollapseFields = (
  leftText: string,
  rightText: string,
  contextLines: number,
) => {
  const pairs = computeCollapsedPairs(
    diff(leftText, rightText),
    leftText.split("\n").length,
    rightText.split("\n").length,
    contextLines,
  );
  return {
    left: createCollapseStateField(pairs.map((pair) => pair.left)),
    right: createCollapseStateField(pairs.map((pair) => pair.right)),
  };
};

const revealIn = (view: EditorView | null, operation: RevealOperation) =>
  view?.dispatch({
    effects: RevealCollapsedEffect.of(operation),
    annotations: ForwardedReveal.of(true),
  });

interface DiffViewProps {
  remoteText: string;
  localText: string;
  onRemoteTextChange: (content: string) => void;
  onLocalTextChange: (content: string) => void;
  onConflictResolved: () => void;
  contextLines: number;
}

const DiffView: React.FC<DiffViewProps> = ({
  remoteText,
  localText,
  onRemoteTextChange,
  onLocalTextChange,
  onConflictResolved,
  contextLines,
}) => {
  // We need to know the line height to correctly draw the ribbon between the left
  // and right editor in the actions gutter
  const [lineHeight, setLineHeight] = React.useState<number>(0);
  const handleEditorReady = (editor: EditorView) => {
    setLineHeight(editor.defaultLineHeight);
  };

  const [leftEditor, setLeftEditor] = React.useState<EditorView | null>(null);
  const [rightEditor, setRightEditor] = React.useState<EditorView | null>(null);
  // Only stored to redraw the gutter when lines move in either editor
  const [, setLeftGeometry] = React.useState("");
  const [, setRightGeometry] = React.useState("");

  const [collapseFields, setCollapseFields] = React.useState(() =>
    createCollapseFields(remoteText, localText, contextLines),
  );
  // Bumped by the gutter and reset buttons, which replace a whole document
  // and so drop its collapsed runs. Both panes are collapsed again from the
  // new diff; runs revealed before are not remembered. A changed
  // `contextLines` rebuilds them the same way.
  const [revision, setRevision] = React.useState(0);
  const builtForRef = React.useRef({ revision, contextLines });
  // This must be an effect: it runs after the editors received the new text.
  React.useEffect(() => {
    const built = builtForRef.current;
    if (built.revision === revision && built.contextLines === contextLines) {
      return;
    }
    builtForRef.current = { revision, contextLines };
    setCollapseFields(
      createCollapseFields(remoteText, localText, contextLines),
    );
  }, [revision, contextLines]);

  const initialRemoteRef = React.useRef(remoteText);
  const initialLocalRef = React.useRef(localText);
  const diffs = diff(remoteText, localText);
  const resetConflicts = () => {
    setRevision((value) => value + 1);
    onRemoteTextChange(initialRemoteRef.current);
    onLocalTextChange(initialLocalRef.current);
  };

  return (
    <div
      style={{
        height: "100%",
        display: "flex",
      }}
    >
      <div style={{ flex: 1 }}>
        <EditorPane
          content={remoteText}
          highlightPluginSpec={{
            diff: diffs,
            isOriginal: true,
          }}
          onEditorUpdate={handleEditorReady}
          onContentChange={onRemoteTextChange}
          collapseField={collapseFields.left}
          onCreateEditor={setLeftEditor}
          onReveal={(operation) => revealIn(rightEditor, operation)}
          onGeometryChange={setLeftGeometry}
        />
      </div>
      <div style={{ minWidth: "160px", width: "auto" }}>
        {diffs.length === 0 && (
          <>
            <button
              style={{
                position: "absolute",
                left: "50%",
                top: "50%",
                transform: "translate(-50%, -50%)",
                zIndex: 1,
                backgroundColor: "var(--interactive-accent)",
                color: "var(--text-on-accent)",
                marginRight: "var(--size-2-2)",
              }}
              onClick={onConflictResolved}
            >
              Resolve conflict
            </button>
            <button
              style={{
                position: "absolute",
                left: "calc(50% + 120px)",
                top: "50%",
                transform: "translate(-50%, -50%)",
                zIndex: 1,
                backgroundColor: "var(--background-modifier-hover)",
                color: "var(--text-normal)",
              }}
              onClick={resetConflicts}
            >
              Reset conflicts
            </button>
          </>
        )}

        <ActionsGutter
          diffChunks={diffs}
          lineHeight={lineHeight}
          leftEditor={leftEditor}
          rightEditor={rightEditor}
          onAcceptLeft={(chunk: DiffChunk) => {
            setRevision((value) => value + 1);
            if (chunk.type === "add") {
              const remoteLines = remoteText.split("\n");
              remoteLines.splice(
                chunk.startLeftLine - 1,
                0,
                ...localText
                  .split("\n")
                  .slice(chunk.startRightLine - 1, chunk.endRightLine - 1),
              );
              onRemoteTextChange(remoteLines.join("\n"));
            } else if (chunk.type === "modify") {
              const remoteLines = remoteText.split("\n");
              remoteLines.splice(
                chunk.startLeftLine - 1,
                chunk.endLeftLine - chunk.startLeftLine,
                ...localText
                  .split("\n")
                  .slice(chunk.startRightLine - 1, chunk.endRightLine - 1),
              );
              onRemoteTextChange(remoteLines.join("\n"));
            }
          }}
          onAcceptRight={(chunk: DiffChunk) => {
            setRevision((value) => value + 1);
            if (chunk.type === "remove") {
              const localLines = localText.split("\n");
              localLines.splice(
                chunk.startRightLine - 1,
                0,
                ...remoteText
                  .split("\n")
                  .slice(chunk.startLeftLine - 1, chunk.endLeftLine - 1),
              );
              onLocalTextChange(localLines.join("\n"));
            } else if (chunk.type === "modify") {
              const localLines = localText.split("\n");
              localLines.splice(
                chunk.startRightLine - 1,
                chunk.endRightLine - chunk.startRightLine,
                ...remoteText
                  .split("\n")
                  .slice(chunk.startLeftLine - 1, chunk.endLeftLine - 1),
              );
              onLocalTextChange(localLines.join("\n"));
            }
          }}
          onReject={(chunk: DiffChunk) => {
            setRevision((value) => value + 1);
            if (chunk.type === "add") {
              const localLines = localText.split("\n");
              localLines.splice(
                chunk.startRightLine - 1,
                chunk.endRightLine - chunk.startRightLine,
              );
              onLocalTextChange(localLines.join("\n"));
            } else if (chunk.type === "remove") {
              const remoteLines = remoteText.split("\n");
              remoteLines.splice(
                chunk.startLeftLine - 1,
                chunk.endLeftLine - chunk.startLeftLine,
              );
              onRemoteTextChange(remoteLines.join("\n"));
            }
          }}
        />
      </div>
      <div style={{ flex: 1 }}>
        <EditorPane
          content={localText}
          highlightPluginSpec={{
            diff: diffs,
            isOriginal: false,
          }}
          onContentChange={onLocalTextChange}
          collapseField={collapseFields.right}
          onCreateEditor={setRightEditor}
          onReveal={(operation) => revealIn(leftEditor, operation)}
          onGeometryChange={setRightGeometry}
        />
      </div>
    </div>
  );
};

export default DiffView;
