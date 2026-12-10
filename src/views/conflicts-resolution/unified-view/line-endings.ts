/// Text with every CRLF turned into LF, so that a line ending alone is not a
/// difference between the two sides.
export const toLf = (text: string): string => text.replace(/\r\n/g, "\n");

/// Gives resolved content (LF) the line ending of the file. CRLF when the local
/// text has CRLF. LF when it has other line breaks. When the local text has no
/// line break at all, the style of the remote text is used.
export const withLineEndings = (
  content: string,
  local: string,
  remote: string,
): string => {
  const crlf =
    local.includes("\r\n") ||
    (!local.includes("\n") && remote.includes("\r\n"));
  return crlf ? content.replace(/\n/g, "\r\n") : content;
};
