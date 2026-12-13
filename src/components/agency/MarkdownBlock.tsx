import React from 'react';

interface MarkdownBlockProps {
  content: string;
}

function renderInline(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-900 dark:text-slate-100">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 font-mono text-[12px] text-slate-800 dark:text-slate-200 break-words"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export const MarkdownBlock: React.FC<MarkdownBlockProps> = ({ content }) => {
  const blocks = content.split(/(```[\s\S]*?```)/g);

  return (
    <div className="space-y-3 text-sm leading-relaxed text-slate-700 dark:text-slate-300 break-words">
      {blocks.map((block, bIdx) => {
        if (block.startsWith('```') && block.endsWith('```')) {
          const lines = block.slice(3, -3).split('\n');
          const firstLine = lines[0]?.trim() || '';
          const codeBody = /^[a-zA-Z0-9_-]+$/.test(firstLine)
            ? lines.slice(1).join('\n')
            : lines.join('\n');
          return (
            <pre
              key={bIdx}
              className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 text-slate-100 p-3.5 font-mono text-xs leading-relaxed"
            >
              <code>{codeBody.trim()}</code>
            </pre>
          );
        }

        const lines = block.split('\n');
        const elements: React.ReactNode[] = [];
        let listBuffer: Array<{ ordered: boolean; text: string }> = [];

        const flushList = (keySuffix: number) => {
          if (listBuffer.length === 0) return;
          const isOrdered = listBuffer[0].ordered;
          const Tag = isOrdered ? 'ol' : 'ul';
          elements.push(
            <Tag
              key={`list-${bIdx}-${keySuffix}`}
              className={`space-y-1.5 pl-5 ${isOrdered ? 'list-decimal' : 'list-disc'}`}
            >
              {listBuffer.map((item, idx) => (
                <li key={idx} className="leading-relaxed">
                  {renderInline(item.text)}
                </li>
              ))}
            </Tag>
          );
          listBuffer = [];
        };

        lines.forEach((rawLine, lIdx) => {
          const line = rawLine.trim();
          if (!line) {
            flushList(lIdx);
            return;
          }

          if (line.startsWith('### ')) {
            flushList(lIdx);
            elements.push(
              <h4
                key={`h4-${bIdx}-${lIdx}`}
                className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 pt-1"
              >
                {renderInline(line.slice(4))}
              </h4>
            );
            return;
          }

          if (line.startsWith('## ')) {
            flushList(lIdx);
            elements.push(
              <h3
                key={`h3-${bIdx}-${lIdx}`}
                className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 pt-2 border-t border-slate-100 dark:border-slate-800/80 first:border-t-0 first:pt-0"
              >
                {renderInline(line.slice(3))}
              </h3>
            );
            return;
          }

          if (line.startsWith('# ')) {
            flushList(lIdx);
            elements.push(
              <h2
                key={`h2-${bIdx}-${lIdx}`}
                className="font-display text-lg font-bold text-slate-900 dark:text-slate-100"
              >
                {renderInline(line.slice(2))}
              </h2>
            );
            return;
          }

          if (line === '---') {
            flushList(lIdx);
            elements.push(<hr key={`hr-${bIdx}-${lIdx}`} className="border-slate-200 dark:border-slate-800" />);
            return;
          }

          const ulMatch = line.match(/^[-*]\s+(.+)$/);
          if (ulMatch) {
            if (listBuffer.length > 0 && listBuffer[0].ordered) {
              flushList(lIdx);
            }
            listBuffer.push({ ordered: false, text: ulMatch[1] });
            return;
          }

          const olMatch = line.match(/^\d+\.\s+(.+)$/);
          if (olMatch) {
            if (listBuffer.length > 0 && !listBuffer[0].ordered) {
              flushList(lIdx);
            }
            listBuffer.push({ ordered: true, text: olMatch[1] });
            return;
          }

          flushList(lIdx);
          elements.push(
            <p key={`p-${bIdx}-${lIdx}`} className="leading-relaxed">
              {renderInline(line)}
            </p>
          );
        });

        flushList(lines.length);
        return <React.Fragment key={bIdx}>{elements}</React.Fragment>;
      })}
    </div>
  );
};
