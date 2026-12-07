import { markdown } from "@codemirror/lang-markdown";
import { EditorView, ViewUpdate } from "@codemirror/view";
import { StateField } from "@uiw/react-codemirror";
import * as React from "react";
import {
  DiffHighlightPluginSpec,
  createDiffHighlightPlugin,
} from "./diff-highlight-plugin";
import CodeMirror from "@uiw/react-codemirror";
import {
  CollapsedRange,
  RevealCollapsedEffect,
  RevealOperation,
} from "../collapse-state-field";
import { Annotation } from "@codemirror/state";

// Marks a reveal copied from the other pane, so it isn't sent back.
export const ForwardedReveal = Annotation.define<boolean>();

interface EditorPaneProps {
  content: string;
  highlightPluginSpec: DiffHighlightPluginSpec;
  onEditorUpdate?: (editor: EditorView) => void;
  onContentChange: (content: string) => void;
  collapseField: StateField<CollapsedRange[]>;
  onCreateEditor: (editor: EditorView) => void;
  // Called for reveals clicked in this pane
  onReveal: (operation: RevealOperation) => void;
  // Called when lines may have moved on screen. The value only changes
  // when they did, so it can be stored in React state without looping.
  onGeometryChange: (geometry: string) => void;
}

const EditorPane: React.FC<EditorPaneProps> = (props) => {
  const {
    content,
    highlightPluginSpec,
    onEditorUpdate,
    onContentChange,
    collapseField,
    onCreateEditor,
    onReveal,
    onGeometryChange,
  } = props;
  // The listener below lives in memoized extensions, so it reads the
  // latest callback through a ref instead of capturing a stale one.
  const onRevealRef = React.useRef(onReveal);
  onRevealRef.current = onReveal;
  const reportGeometry = (view: EditorView) =>
    onGeometryChange(
      `${view.state.doc.length}:${view.contentHeight}:${view.scrollDOM.scrollTop}`,
    );
  const extensions = React.useMemo(() => {
    return [
      // basicSetup minus line numbers
      // EditorView.lineWrapping,
      EditorView.editable.of(true),
      createDiffHighlightPlugin(highlightPluginSpec),
      EditorView.theme({
        "&": {
          backgroundColor: "var(--background-primary)",
          color: "var(--text-normal)",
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
        ".diff-modify-background": {
          backgroundColor: "rgba(var(--color-yellow-rgb, 255, 197, 51), 0.15)",
        },
        ".diff-add-background": {
          backgroundColor: "rgba(var(--color-green-rgb, 71, 167, 71), 0.15)",
        },
        ".diff-remove-background": {
          backgroundColor: "rgba(var(--color-red-rgb, 251, 70, 76), 0.15)",
        },
      }),
      markdown(),
      collapseField,
      EditorView.domEventObservers({
        scroll(_event, view) {
          reportGeometry(view);
        },
      }),
      EditorView.updateListener.of((update) => {
        for (const transaction of update.transactions) {
          if (transaction.annotation(ForwardedReveal)) continue;
          for (const effect of transaction.effects) {
            if (effect.is(RevealCollapsedEffect)) {
              onRevealRef.current(effect.value);
            }
          }
        }
        reportGeometry(update.view);
      }),
    ];
  }, [highlightPluginSpec, collapseField]);

  return (
    <CodeMirror
      value={content}
      style={{
        height: "100%",
      }}
      theme={"none"}
      width={"100%"}
      height={"100%"}
      basicSetup={false}
      extensions={extensions}
      onChange={(value: string) => {
        onContentChange(value);
      }}
      onCreateEditor={onCreateEditor}
      onUpdate={(viewUpdate: ViewUpdate) => {
        // We want to know when it updates in case the line height changes
        onEditorUpdate?.(viewUpdate.view);
      }}
    />
  );
};

export default EditorPane;
