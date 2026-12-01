import React from 'react';
import {
  ShieldAlert,
  ShieldCheck,
  CheckCircle2,
  Info,
  Sparkles,
  ArrowRight,
  Bookmark,
  ChevronRight,
  Hash
} from 'lucide-react';
import { sanitizeEnterpriseText } from '../utils/sanitize';

/**
 * Parses inline formatting: **bold**, `code`, and clean text
 */
function renderInlineContent(text) {
  if (!text) return null;

  // Split by inline code first: `code`
  const codeParts = text.split(/(`[^`]+`)/g);

  return codeParts.map((codePart, cIdx) => {
    if (codePart.startsWith('`') && codePart.endsWith('`') && codePart.length > 2) {
      const codeContent = codePart.slice(1, -1);
      return (
        <code
          key={`c-${cIdx}`}
          className="font-mono px-1.5 py-0.5 rounded bg-slate-100 text-indigo-700 text-[11px] font-bold border border-slate-200/80 mx-0.5"
        >
          {codeContent}
        </code>
      );
    }

    // Split by bold: **bold**
    const boldParts = codePart.split(/(\*\*[^*]+\*\*)/g);
    return boldParts.map((bPart, bIdx) => {
      if (bPart.startsWith('**') && bPart.endsWith('**') && bPart.length > 4) {
        return (
          <strong key={`b-${cIdx}-${bIdx}`} className="font-extrabold text-slate-900">
            {bPart.slice(2, -2)}
          </strong>
        );
      }
      return bPart;
    });
  });
}

/**
 * Structured Executive Markdown Renderer
 * Parses structured markdown without leaving raw syntax artifacts (###, **, ---, backticks).
 */
export default function StructuredResponse({ content, className = '' }) {
  if (!content) return null;

  const sanitized = sanitizeEnterpriseText(String(content));
  const rawLines = sanitized.split('\n');

  const elements = [];
  let inCodeBlock = false;
  let codeBlockLines = [];
  let tableRows = [];
  let inTable = false;

  const flushTable = (key) => {
    if (tableRows.length === 0) return;
    const headerRow = tableRows[0];
    const dataRows = tableRows.slice(1);

    elements.push(
      <div key={`tbl-${key}`} className="my-2 overflow-x-auto rounded-lg border border-slate-200 shadow-xs">
        <table className="w-full text-left border-collapse text-xs">
          {headerRow && (
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200">
                {headerRow.map((cell, cIdx) => (
                  <th key={cIdx} className="px-3 py-2 font-bold text-slate-700 uppercase tracking-wider text-[10px]">
                    {renderInlineContent(cell)}
                  </th>
                ))}
              </tr>
            </thead>
          )}
          <tbody className="divide-y divide-slate-100 bg-white">
            {dataRows.map((row, rIdx) => (
              <tr key={rIdx} className={rIdx % 2 === 0 ? 'bg-white' : 'bg-slate-50/50'}>
                {row.map((cell, cIdx) => (
                  <td key={cIdx} className="px-3 py-2 text-slate-700 font-medium">
                    {renderInlineContent(cell)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
    tableRows = [];
    inTable = false;
  };

  for (let i = 0; i < rawLines.length; i++) {
    const line = rawLines[i];
    const trimmed = line.trim();

    // Code block toggle
    if (trimmed.startsWith('```')) {
      if (inCodeBlock) {
        // End code block
        elements.push(
          <div
            key={`code-${i}`}
            className="my-2 p-3 rounded-lg bg-slate-900 text-slate-100 font-mono text-xs overflow-x-auto border border-slate-800 shadow-xs"
          >
            <pre className="whitespace-pre">{codeBlockLines.join('\n')}</pre>
          </div>
        );
        codeBlockLines = [];
        inCodeBlock = false;
      } else {
        if (inTable) flushTable(i);
        inCodeBlock = true;
      }
      continue;
    }

    if (inCodeBlock) {
      codeBlockLines.push(line);
      continue;
    }

    // Markdown Table row
    if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
      // Check if separator line (|---|---|)
      if (/^\|[\s\-:|]+\|$/.test(trimmed)) {
        continue;
      }
      const cells = trimmed
        .slice(1, -1)
        .split('|')
        .map((c) => c.trim());
      tableRows.push(cells);
      inTable = true;
      continue;
    } else if (inTable) {
      flushTable(i);
    }

    // Horizontal divider
    if (/^(\-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      elements.push(<div key={`hr-${i}`} className="my-3 border-t border-slate-200" />);
      continue;
    }

    // Blank line
    if (!trimmed) {
      elements.push(<div key={`sp-${i}`} className="h-1.5" />);
      continue;
    }

    // Callout: > Policy Note: or blockquote
    if (trimmed.startsWith('>')) {
      const calloutText = trimmed.replace(/^>\s*/, '').replace(/^Policy Note:\s*/i, '');
      const isPolicy = /policy/i.test(trimmed);
      elements.push(
        <div
          key={`callout-${i}`}
          className={`my-2 p-3 rounded-xl border flex items-start gap-2.5 shadow-xs ${
            isPolicy
              ? 'bg-amber-50/80 border-amber-200/90 text-amber-900'
              : 'bg-indigo-50/70 border-indigo-200/80 text-indigo-900'
          }`}
        >
          <div className="shrink-0 mt-0.5">
            {isPolicy ? (
              <ShieldCheck size={16} className="text-amber-600" />
            ) : (
              <Info size={16} className="text-indigo-600" />
            )}
          </div>
          <div className="flex-1 text-xs leading-relaxed">
            <span className="font-extrabold uppercase text-[10px] tracking-wider block mb-0.5 text-amber-800">
              Policy Note
            </span>
            <span>{renderInlineContent(calloutText)}</span>
          </div>
        </div>
      );
      continue;
    }

    // Section Headings: #, ##, ###, ####
    if (/^#{1,4}\s+/.test(trimmed)) {
      const headingText = trimmed.replace(/^#{1,4}\s+/, '').replace(/\*\*/g, '');
      elements.push(
        <div key={`h-${i}`} className="mt-3.5 mb-1.5 pb-1 border-b border-slate-200/80 flex items-center gap-2">
          <div className="w-1.5 h-3.5 rounded-full bg-indigo-600 shrink-0" />
          <h4 className="font-extrabold text-xs text-slate-900 tracking-tight">
            {headingText}
          </h4>
        </div>
      );
      continue;
    }

    // Direct Summary Lead Line
    if (/^Direct Summary:\s*/i.test(trimmed)) {
      const summaryText = trimmed.replace(/^Direct Summary:\s*/i, '');
      elements.push(
        <div
          key={`ds-${i}`}
          className="p-3 my-1.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs font-semibold text-slate-800 leading-relaxed shadow-xs flex items-start gap-2"
        >
          <Sparkles size={15} className="text-indigo-600 shrink-0 mt-0.5" />
          <div className="flex-1">
            <span className="font-extrabold text-indigo-700 block text-[10px] uppercase tracking-wider mb-0.5">
              Direct Executive Summary
            </span>
            <span>{renderInlineContent(summaryText)}</span>
          </div>
        </div>
      );
      continue;
    }

    // Next Step Guidance
    if (/^Next Step[s]?:\s*/i.test(trimmed)) {
      const nextStepText = trimmed.replace(/^Next Step[s]?:\s*/i, '');
      elements.push(
        <div
          key={`ns-${i}`}
          className="p-2.5 my-2 rounded-xl bg-emerald-50/70 border border-emerald-200/80 text-xs text-emerald-950 font-medium leading-relaxed flex items-start gap-2 shadow-xs"
        >
          <ArrowRight size={15} className="text-emerald-600 shrink-0 mt-0.5" />
          <div className="flex-1">
            <span className="font-extrabold text-emerald-800 uppercase text-[10px] tracking-wider block mb-0.5">
              Recommended Next Step
            </span>
            <span>{renderInlineContent(nextStepText)}</span>
          </div>
        </div>
      );
      continue;
    }

    // Numbered List: 1. 2. 3.
    const numMatch = trimmed.match(/^(\d+)[\.\)]\s+(.*)/);
    if (numMatch) {
      const stepNumber = numMatch[1];
      const stepText = numMatch[2];
      elements.push(
        <div key={`num-${i}`} className="flex items-start gap-2.5 my-1 pl-1">
          <span className="w-5 h-5 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-700 text-[10px] font-extrabold flex items-center justify-center shrink-0 mt-0.5 shadow-xs">
            {stepNumber}
          </span>
          <div className="flex-1 text-xs text-slate-700 leading-relaxed font-medium">
            {renderInlineContent(stepText)}
          </div>
        </div>
      );
      continue;
    }

    // Bullet List: -, *, •
    if (trimmed.startsWith('•') || trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
      const bulletText = trimmed.replace(/^[•\-\*]\s*/, '');
      elements.push(
        <div key={`b-${i}`} className="flex items-start gap-2 my-0.5 pl-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 shrink-0 mt-2" />
          <div className="flex-1 text-xs text-slate-700 leading-relaxed font-medium">
            {renderInlineContent(bulletText)}
          </div>
        </div>
      );
      continue;
    }

    // Regular paragraph line
    elements.push(
      <p key={`p-${i}`} className="text-xs text-slate-700 leading-relaxed font-medium my-0.5">
        {renderInlineContent(trimmed)}
      </p>
    );
  }

  if (inTable) {
    flushTable('end');
  }

  return (
    <div className={`structured-response-container flex flex-col gap-0.5 ${className}`}>
      {elements}
    </div>
  );
}
