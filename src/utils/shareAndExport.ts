import { AgentSpec } from '../types/agency';

export function buildAgentMarkdown(agent: AgentSpec): string {
  const deliverableList = agent.deliverables
    .map((d) => `- **${d.title}**: ${d.description}\n  Starter: \`${d.promptTemplate}\``)
    .join('\n');

  const processList = agent.processes.map((step, i) => `${i + 1}. ${step}`).join('\n');

  return `${agent.systemPrompt.trim()}

---

## Metadata
- **Division**: ${agent.division}
- **Tagline**: ${agent.tagline}
- **Mobile & Android Note**: ${agent.androidHighlight}

## Workflow Steps
${processList}

## Proven Deliverables
${deliverableList}
`;
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export async function shareContent(title: string, text: string): Promise<'shared' | 'copied' | 'failed'> {
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, text });
      return 'shared';
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return 'failed';
      }
    }
  }
  const copied = await copyText(text);
  return copied ? 'copied' : 'failed';
}

export function downloadMarkdownFile(filename: string, content: string): void {
  const safeName = filename.toLowerCase().replace(/[^a-z0-9._-]+/g, '-');
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = safeName.endsWith('.md') ? safeName : `${safeName}.md`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
