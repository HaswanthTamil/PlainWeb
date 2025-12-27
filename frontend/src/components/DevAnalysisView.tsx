"use client";

import { useState, useEffect, useMemo } from "react";
import { Copy, Check, Terminal, FileText } from "lucide-react";
import { motion } from "framer-motion";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

/* -------------------- MAIN COMPONENT -------------------- */

export default function DevAnalysisView({ data }: { data: any }) {
  const [copied, setCopied] = useState(false);
  const [displayedText, setDisplayedText] = useState("");
  const [currentIndex, setCurrentIndex] = useState(0);

  const content: string =
    data?.assessment || "No technical analysis log available.";

  /* ---------- Detect Markdown vs Log ---------- */
  const isMarkdown = useMemo(() => {
    return (
      content.includes("## ") ||
      content.includes("| ---") ||
      content.includes("### ") ||
      content.includes("**")
    );
  }, [content]);

  /* ---------- Typewriter ONLY for logs ---------- */
  useEffect(() => {
    if (isMarkdown) return;

    if (currentIndex < content.length) {
      const timeout = setTimeout(() => {
        setDisplayedText((prev) => prev + content[currentIndex]);
        setCurrentIndex((prev) => prev + 1);
      }, 5);

      return () => clearTimeout(timeout);
    }
  }, [currentIndex, content, isMarkdown]);

  const handleCopy = () => {
    navigator.clipboard.writeText(content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const lines = displayedText.split("\n");
  const isComplete = currentIndex >= content.length;

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className="w-full bg-slate-950/85 backdrop-blur-xl rounded-xl border border-slate-800/50 overflow-hidden shadow-2xl flex flex-col text-sm leading-6 hover:border-slate-700/80 transition-colors"
    >
      {/* -------------------- HEADER -------------------- */}
      <div className="flex items-center justify-between px-4 py-3 bg-slate-900/50 border-b border-slate-800/50">
        <div className="flex items-center gap-2">
          <div className="flex gap-1.5 mr-2">
            <div className="w-3 h-3 rounded-full bg-red-500/80" />
            <div className="w-3 h-3 rounded-full bg-yellow-500/80" />
            <div className="w-3 h-3 rounded-full bg-green-500/80" />
          </div>

          <div className="flex items-center gap-2 text-slate-400 text-xs font-medium px-2 py-0.5 rounded bg-slate-800/50 border border-slate-700/50">
            {isMarkdown ? <FileText size={12} /> : <Terminal size={12} />}
            {isMarkdown ? "accessibility_report.md" : "analysis_log.txt"}
          </div>
        </div>

        <button
          onClick={handleCopy}
          className="flex items-center gap-1.5 px-2 py-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-md transition-colors text-xs font-medium"
        >
          {copied ? <Check size={14} /> : <Copy size={14} />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>

      {/* -------------------- CONTENT -------------------- */}
      <div className="p-4 overflow-auto min-h-[300px] max-h-[600px] scrollbar-thin scrollbar-thumb-slate-700 scrollbar-track-transparent">
        {isMarkdown ? (
          <MarkdownReport content={content} />
        ) : (
          <TerminalLog lines={lines} isComplete={isComplete} />
        )}
      </div>
    </motion.div>
  );
}

/* -------------------- MARKDOWN REPORT -------------------- */

function MarkdownReport({ content }: { content: string }) {
  return (
    <div className="prose prose-invert max-w-none prose-headings:scroll-mt-4">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h2: ({ children }) => (
            <h2 className="text-xl font-semibold text-slate-100 mt-6">
              {children}
            </h2>
          ),
          h3: ({ children }) => (
            <h3 className="text-lg font-semibold text-slate-200 mt-4">
              {children}
            </h3>
          ),
          table: ({ children }) => (
            <div className="overflow-x-auto my-4">
              <table className="border border-slate-700 w-full">
                {children}
              </table>
            </div>
          ),
          th: ({ children }) => (
            <th className="border border-slate-700 px-3 py-2 bg-slate-800 text-left">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="border border-slate-700 px-3 py-2">{children}</td>
          ),
          hr: () => <hr className="border-slate-700 my-6" />,
          code: ({ children }) => (
            <code className="bg-slate-800 px-1 py-0.5 rounded text-sm">
              {children}
            </code>
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}

/* -------------------- TERMINAL LOG -------------------- */

function TerminalLog({
  lines,
  isComplete,
}: {
  lines: string[];
  isComplete: boolean;
}) {
  return (
    <div className="relative font-mono">
      {lines.map((line, index) => (
        <div
          key={index}
          className="flex hover:bg-slate-800/30 rounded px-1 -mx-1 transition-colors"
        >
          <span className="w-8 shrink-0 text-right mr-4 select-none text-slate-600/50 text-xs py-0.5">
            {index + 1}
          </span>

          <div className="flex items-center">
            <span
              className="text-slate-300 tracking-tight"
              dangerouslySetInnerHTML={{ __html: highlightLogLine(line) }}
            />
            {index === lines.length - 1 && !isComplete && (
              <span className="w-2.5 h-4 bg-blue-500/80 animate-pulse block ml-1" />
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

/* -------------------- LOG HIGHLIGHTING -------------------- */

function highlightLogLine(line: string) {
  if (!line) return "&nbsp;";

  let styled = line.replace(/</g, "&lt;").replace(/>/g, "&gt;");

  styled = styled.replace(
    /(error|fail|missing|invalid)/gi,
    '<span class="text-red-400 font-semibold">$1</span>'
  );

  styled = styled.replace(
    /(success|passed|good|valid)/gi,
    '<span class="text-green-400 font-semibold">$1</span>'
  );

  styled = styled.replace(
    /(WCAG|ARIA|LCP|CLS|INP)/g,
    '<span class="text-orange-400 font-bold">$1</span>'
  );

  styled = styled.replace(
    /(\b\d+(\.\d+)?%?\b)/g,
    '<span class="text-cyan-400">$1</span>'
  );

  return styled;
}
