// Small, safe Markdown renderer for Ask Shafy answers (no HTML injection):
// headings, bullet/numbered lists, paragraphs, **bold**, *italic*, `code`, [links](https://…)
// and source citations like [1] that link to the answer's sources.
import * as React from 'react';
import { Box, Tooltip } from '@mui/material';

const INLINE = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\(https?:\/\/[^\s)]+\)|\[\d{1,2}\](?:\s*\[\d{1,2}\])*|\*[^*\s][^*]*\*)/g;

function Citation({ n, source }) {
  const chip = (
    <Box
      component={source?.url ? 'a' : 'span'}
      href={source?.url}
      target="_blank"
      rel="noopener noreferrer"
      sx={{
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
        minWidth: 18, height: 18, px: 0.5, mx: 0.25, borderRadius: '6px',
        fontSize: '0.68rem', fontWeight: 800, lineHeight: 1, verticalAlign: 'text-top',
        bgcolor: 'rgba(37, 99, 235, 0.1)', color: '#1d4ed8', textDecoration: 'none',
        border: '1px solid rgba(37, 99, 235, 0.25)',
        '&:hover': { bgcolor: '#1d4ed8', color: '#fff' },
      }}
    >
      {n}
    </Box>
  );
  return source ? <Tooltip title={`${source.title} — ${source.source}`} arrow>{chip}</Tooltip> : chip;
}

function inline(text, sources, keyBase) {
  const out = [];
  let last = 0;
  let i = 0;
  for (const m of text.matchAll(INLINE)) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const tok = m[0];
    const key = `${keyBase}-${i++}`;
    if (tok.startsWith('**')) out.push(<strong key={key}>{inline(tok.slice(2, -2), sources, key)}</strong>);
    else if (tok.startsWith('`')) out.push(<Box key={key} component="code" sx={{ bgcolor: 'action.hover', px: 0.5, borderRadius: 0.5, fontSize: '0.85em' }}>{tok.slice(1, -1)}</Box>);
    else if (/^\[\d/.test(tok)) {
      for (const [, num] of tok.matchAll(/\[(\d{1,2})\]/g)) {
        const n = Number(num);
        out.push(<Citation key={`${key}-${n}`} n={n} source={sources?.find((s) => s.n === n)} />);
      }
    } else if (tok.startsWith('[')) {
      const [, label, url] = tok.match(/^\[([^\]]+)\]\((.+)\)$/);
      out.push(<Box key={key} component="a" href={url} target="_blank" rel="noopener noreferrer" sx={{ color: 'primary.main', fontWeight: 600 }}>{label}</Box>);
    } else out.push(<em key={key}>{tok.slice(1, -1)}</em>);
    last = m.index + tok.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

// A line with any Arabic reads right-to-left, even when it starts with a test or drug name.
export const dirOf = (text) => (/[؀-ۿ]/.test(String(text)) ? 'rtl' : 'ltr');

export default function ChatMarkdown({ text = '', sources = [] }) {
  const lines = String(text).replace(/\r/g, '').split('\n');
  const blocks = [];
  let listItems = null;
  let ordered = false;
  const flush = () => {
    if (listItems) {
      const Tag = ordered ? 'ol' : 'ul';
      const rtl = listItems.filter((li) => li.props.dir === 'rtl').length * 2 >= listItems.length;
      blocks.push(<Box key={`l${blocks.length}`} component={Tag} dir={rtl ? 'rtl' : 'ltr'} sx={{ my: 0.75, paddingInlineStart: 3 }}>{listItems}</Box>);
      listItems = null;
    }
  };
  lines.forEach((raw, idx) => {
    const line = raw.trimEnd();
    const heading = line.match(/^#{1,6}\s+(.*)$/);
    const bullet = line.match(/^\s*[-*•]\s+(.*)$/);
    const number = line.match(/^\s*\d+[.)]\s+(.*)$/);
    if (heading) {
      flush();
      blocks.push(<Box key={idx} dir={dirOf(heading[1])} sx={{ fontWeight: 800, fontSize: '1rem', mt: blocks.length ? 1.5 : 0, mb: 0.5, color: 'text.primary' }}>{inline(heading[1].replace(/\*\*/g, ''), sources, idx)}</Box>);
    } else if (bullet || number) {
      const isOrdered = Boolean(number);
      if (listItems && ordered !== isOrdered) flush();
      if (!listItems) { listItems = []; ordered = isOrdered; }
      listItems.push(<Box key={idx} component="li" dir={dirOf(line)} sx={{ my: 0.35 }}>{inline((bullet || number)[1], sources, idx)}</Box>);
    } else if (!line.trim()) {
      flush();
    } else {
      flush();
      blocks.push(<Box key={idx} component="p" dir={dirOf(line)} sx={{ my: 0.6 }}>{inline(line, sources, idx)}</Box>);
    }
  });
  flush();
  return <Box sx={{ wordBreak: 'break-word', lineHeight: 1.75, fontSize: '0.95rem', '& > :first-of-type': { mt: 0 }, '& > :last-child': { mb: 0 } }}>{blocks}</Box>;
}
