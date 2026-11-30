import Markdown, { type Components } from "react-markdown";

import { cn } from "@/lib/utils";

/**
 * Product descriptions are Markdown written by admins. react-markdown renders it to React
 * elements without ever using raw HTML (HTML in the source is shown as text), so there is no
 * injection path. Images are dropped: product images have their own gallery.
 */
const components: Components = {
  h1: ({ node: _node, ...props }) => <h2 className="mt-6 text-xl font-semibold first:mt-0" {...props} />,
  h2: ({ node: _node, ...props }) => <h2 className="mt-6 text-lg font-semibold first:mt-0" {...props} />,
  h3: ({ node: _node, ...props }) => <h3 className="mt-5 font-semibold first:mt-0" {...props} />,
  h4: ({ node: _node, ...props }) => <h4 className="mt-4 font-semibold first:mt-0" {...props} />,
  p: ({ node: _node, ...props }) => <p className="leading-relaxed" {...props} />,
  ul: ({ node: _node, ...props }) => <ul className="list-disc space-y-1 pl-5" {...props} />,
  ol: ({ node: _node, ...props }) => <ol className="list-decimal space-y-1 pl-5" {...props} />,
  a: ({ node: _node, href, ...props }) => (
    <a href={href} className="font-medium text-primary underline underline-offset-4" rel="nofollow noopener noreferrer" target="_blank" {...props} />
  ),
  code: ({ node: _node, ...props }) => <code className="rounded bg-muted px-1 py-0.5 font-mono text-[0.9em]" {...props} />,
  pre: ({ node: _node, ...props }) => <pre className="overflow-x-auto rounded-lg bg-muted p-3 text-sm [&_code]:bg-transparent [&_code]:p-0" {...props} />,
  blockquote: ({ node: _node, ...props }) => <blockquote className="border-l-2 pl-4 text-muted-foreground" {...props} />,
  hr: () => <hr className="my-6 border-border" />,
  img: () => null,
};

export function ProductDescription({ markdown, className }: { markdown: string; className?: string }) {
  return (
    <div className={cn("flex flex-col gap-3 text-sm text-foreground/90 sm:text-base", className)}>
      <Markdown components={components} skipHtml>
        {markdown}
      </Markdown>
    </div>
  );
}
