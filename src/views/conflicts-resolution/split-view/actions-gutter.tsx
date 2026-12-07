import * as React from "react";
import { EditorView } from "@codemirror/view";
import { DiffChunk } from "../diff";
import {
  ButtonCross,
  ButtonLeftArrow,
  ButtonRightArrow,
} from "./action-button";

interface ActionsGutterProps {
  diffChunks: DiffChunk[];
  // This is essential to correctly draw the lines between
  // the left and right editor
  lineHeight: number;
  // The ribbons are positioned from the real layout of these editors
  leftEditor: EditorView | null;
  rightEditor: EditorView | null;
  onAcceptLeft: (chunk: DiffChunk) => void;
  onAcceptRight: (chunk: DiffChunk) => void;
  onReject: (chunk: DiffChunk) => void;
}

// Vertical position of the top of a line, relative to the editor viewport.
// The line after the last one is the bottom of the document. Accounts for
// scrolling and for collapsed placeholders, which have their own height.
const lineTop = (view: EditorView | null, line: number): number => {
  if (!view) return 0;
  const { doc } = view.state;
  const block = view.lineBlockAt(doc.line(Math.min(line, doc.lines)).from);
  return (
    view.documentTop -
    view.scrollDOM.getBoundingClientRect().top +
    (line > doc.lines ? block.bottom : block.top)
  );
};

const ActionsGutter: React.FC<ActionsGutterProps> = ({
  diffChunks,
  lineHeight,
  leftEditor,
  rightEditor,
  onAcceptLeft,
  onAcceptRight,
  onReject,
}) => {
  const [actualWidth, setActualWidth] = React.useState(0);
  const containerRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const resizeObserver = new ResizeObserver((entries) => {
      setActualWidth(entries[0].contentRect.width);
    });

    if (containerRef.current) {
      resizeObserver.observe(containerRef.current);
    }

    return () => resizeObserver.disconnect();
  }, []);

  const drawChunk = (chunk: DiffChunk, index: number) => {
    const topLeft = lineTop(leftEditor, chunk.startLeftLine);
    const bottomLeft = lineTop(leftEditor, chunk.endLeftLine);
    const topRight = lineTop(rightEditor, chunk.startRightLine);
    const bottomRight = lineTop(rightEditor, chunk.endRightLine);
    const color =
      chunk.type == "add"
        ? "var(--color-green)"
        : chunk.type == "remove"
          ? "var(--color-red)"
          : "var(--color-yellow)";
    let buttons: React.JSX.Element;
    if (chunk.type === "add") {
      buttons = (
        <foreignObject
          x={actualWidth - 48}
          y={topRight + lineHeight / 2 - 12}
          width="48"
          height="24"
        >
          <div style={{ display: "flex", flexDirection: "row" }}>
            <ButtonCross
              tooltipText="Delete lines"
              onClick={() => onReject(chunk)}
            />
            <ButtonLeftArrow
              tooltipText="Add lines"
              onClick={() => onAcceptLeft(chunk)}
            />
          </div>
        </foreignObject>
      );
    } else if (chunk.type === "remove") {
      buttons = (
        <foreignObject
          x={0}
          y={topLeft + lineHeight / 2 - 12}
          width="48"
          height="24"
        >
          <div style={{ display: "flex", flexDirection: "row" }}>
            <ButtonRightArrow
              tooltipText="Add lines"
              onClick={() => onAcceptRight(chunk)}
            />
            <ButtonCross
              tooltipText="Delete lines"
              onClick={() => onReject(chunk)}
            />
          </div>
        </foreignObject>
      );
    } else if (chunk.type === "modify") {
      buttons = (
        <foreignObject
          x={0}
          y={Math.min(topLeft, topRight)}
          width={actualWidth}
          height={
            Math.max(bottomRight, bottomLeft) - Math.min(topLeft, topRight) + 24
          }
        >
          <div style={{ position: "relative", height: "100%" }}>
            <div
              style={{
                position: "absolute",
                left: 0,
                top:
                  topLeft - Math.min(topLeft, topRight) + lineHeight / 2 - 12,
              }}
            >
              <ButtonRightArrow
                tooltipText="Overwrite right lines"
                onClick={() => onAcceptRight(chunk)}
              />
            </div>
            <div
              style={{
                position: "absolute",
                right: 0,
                top:
                  topRight - Math.min(topLeft, topRight) + lineHeight / 2 - 12,
              }}
            >
              <ButtonLeftArrow
                tooltipText="Overwrite left lines"
                onClick={() => onAcceptLeft(chunk)}
              />
            </div>
          </div>
        </foreignObject>
      );
    } else {
      // Just in case we add other types in the future
      throw Error("Unknown chunk type");
    }

    return (
      <g key={index}>
        <path
          d={`
          M 0 ${topLeft}
          L 48 ${topLeft}
          C ${actualWidth * 0.4} ${topLeft}, ${actualWidth * 0.6} ${topRight}, ${actualWidth - 48} ${topRight}
          L ${actualWidth} ${topRight}
          L ${actualWidth} ${bottomRight}
          L ${actualWidth - 48} ${bottomRight}
          C ${actualWidth * 0.6} ${bottomRight}, ${actualWidth * 0.4} ${bottomLeft}, 48 ${bottomLeft}
          L 0 ${bottomLeft}
          Z
          `}
          fill={color}
          fillOpacity="0.1"
          stroke={color}
          strokeWidth="1"
        />
        {buttons}
      </g>
    );
  };

  return (
    <div
      ref={containerRef}
      style={{
        width: "100%",
        height: "100%",
        position: "relative",
        backgroundColor: "var(--background-secondary)",
      }}
    >
      <svg
        style={{
          width: "100%",
          height: "100%",
          position: "absolute",
        }}
      >
        <defs>
          <clipPath id="gutter-clip">
            <rect x="0" y="0" width="100%" height="100%" />
          </clipPath>
        </defs>
        <g clipPath="url(#gutter-clip)">{diffChunks.map(drawChunk)}</g>
      </svg>
    </div>
  );
};

export default ActionsGutter;
