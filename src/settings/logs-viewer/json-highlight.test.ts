// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { highlightedJson } from "./json-highlight";

const tokens = (value: unknown) => {
  const host = document.createElement("pre");
  host.append(...highlightedJson(value));
  return {
    text: host.textContent,
    spans: Array.from(host.querySelectorAll("span"), (span) => [span.className.replace("gitless-json-", ""), span.textContent]),
    host,
  };
};

describe("highlightedJson", () => {
  it("colours keys, strings, numbers, booleans and null, and keeps the exact text", () => {
    const value = { status: 502, path: "a \"b\": 1 true", ok: false, error: null, ratio: -1.5e-7 };
    const { text, spans } = tokens(value);

    expect(text).toBe(JSON.stringify(value, null, 2));
    expect(spans).toEqual([
      ["key", "\"status\""], ["number", "502"],
      ["key", "\"path\""], ["string", JSON.stringify(value.path)],
      ["key", "\"ok\""], ["literal", "false"],
      ["key", "\"error\""], ["null", "null"],
      ["key", "\"ratio\""], ["number", "-1.5e-7"],
    ]);
  });

  it("never turns log text into elements", () => {
    const { host } = tokens({ note: "<img src=x onerror=alert(1)>" });

    expect(host.querySelector("img")).toBeNull();
  });
});
