import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { mailToMarkdown } from "@/lib/mail-markdown";

const short = (s: string) => {
  const t = s.replace(/^https?:\/\/(www\.)?/, "");
  return t.length > 44 ? `${t.slice(0, 43)}…` : t;
};

const Line: Components["p"] = ({ children }) => <p className="font-semibold text-ink">{children}</p>;

const parts: Components = {
  a: ({ href, children }) => (
    <a href={href} title={href} target="_blank" rel="noopener noreferrer nofollow" className="font-medium text-brand underline-offset-4 hover:underline">
      {typeof children === "string" && /^(https?:\/\/|www\.)/.test(children) ? short(children) : children}
    </a>
  ),
  // In plain-text mail, *one star* means bold.
  em: ({ children }) => <strong className="font-semibold text-ink">{children}</strong>,
  strong: ({ children }) => <strong className="font-semibold text-ink">{children}</strong>,
  h1: Line,
  h2: Line,
  h3: Line,
  h4: Line,
  h5: Line,
  h6: Line,
  ul: ({ children }) => <ul className="list-disc space-y-1.5 pl-5">{children}</ul>,
  ol: ({ children, start }) => <ol start={start} className="list-decimal space-y-1.5 pl-5">{children}</ol>,
  blockquote: ({ children }) => <blockquote className="space-y-3 border-l-2 border-line-strong pl-4 text-[15px] text-muted">{children}</blockquote>,
  hr: () => <hr className="border-line" />,
  code: ({ children }) => <span>{children}</span>,
  pre: ({ children }) => <div className="whitespace-pre-wrap">{children}</div>,
  table: ({ children }) => <div className="overflow-x-auto"><table className="text-left [&_td]:py-1 [&_td]:pr-4 [&_th]:py-1 [&_th]:pr-4">{children}</table></div>,
};

/** Remote images are never loaded: they tell the sender that the mail was opened. */
export default function MailBody({ text }: { text: string }) {
  return (
    <div className="max-w-[68ch] space-y-4">
      <Markdown remarkPlugins={[[remarkGfm, { singleTilde: false }]]} disallowedElements={["img"]} components={parts}>
        {mailToMarkdown(text)}
      </Markdown>
    </div>
  );
}
