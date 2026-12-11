import { el } from "./dom";

/** A string (a key when a colon follows), a literal or a number, in JSON.stringify output. */
const TOKEN = /("(?:\\.|[^"\\])*")(?=(\s*:)?)|\b(true|false|null)\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g;

/** Pretty-printed JSON as text nodes and coloured spans. The joined text equals JSON.stringify. */
export function highlightedJson(value: unknown): Node[] {
  const json = JSON.stringify(value, null, 2) ?? String(value);
  const nodes: Node[] = [];
  let end = 0;
  for (const match of json.matchAll(TOKEN)) {
    const [token, text, colon, literal] = match;
    nodes.push(document.createTextNode(json.slice(end, match.index)));
    nodes.push(el("span", `gitless-json-${kindOf(text, colon, literal)}`, token));
    end = match.index + token.length;
  }
  nodes.push(document.createTextNode(json.slice(end)));
  return nodes;
}

function kindOf(text?: string, colon?: string, literal?: string): string {
  if (text) return colon ? "key" : "string";
  if (!literal) return "number";
  return literal === "null" ? "null" : "literal";
}
