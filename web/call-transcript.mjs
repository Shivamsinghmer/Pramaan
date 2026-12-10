// The configured opener can arrive as audio alone, as text, or as both text and transcription.
export function appendCallLine(lines, line) {
  const first = lines[0];
  if (!first) return [line];
  if (line.source === 'audio') return lines;
  if (first.role !== 'user' && line.role !== 'user') {
    const normalize = content => content.normalize('NFC').toLowerCase().replace(/[\p{P}\s]+/gu, '');
    const sameOpening = normalize(first.content) === normalize(line.content);
    const beforeReply = lines.length === 1;
    if (beforeReply && (first.source === 'audio' || sameOpening)) {
      return first.source === 'transcript' && line.source === 'text' ? lines : [line];
    }
    // A transcription echo may arrive just after the caller's first answer.
    if (lines.length === 2 && lines[1].role === 'user' && sameOpening && first.source !== 'transcript') {
      return [line, lines[1]];
    }
  }
  return [...lines, line];
}
