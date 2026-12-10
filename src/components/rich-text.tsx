"use client";

import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Bold, Heading2, Italic, Link2, List, ListOrdered, Quote, Strikethrough, Underline as UnderlineIcon } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/format";

/** Rich-text editor that writes its HTML into a hidden input (sanitised server-side). */
export function RichText({ name, defaultValue = "", placeholder = "Enter details…" }: { name: string; defaultValue?: string; placeholder?: string }) {
  const [html, setHtml] = useState(defaultValue);
  const editor = useEditor({
    extensions: [StarterKit.configure({ heading: { levels: [2] }, link: { openOnClick: false } })],
    content: defaultValue,
    immediatelyRender: false,
    editorProps: { attributes: { class: "tiptap prose-notice min-h-[140px] px-4 py-3 text-sm", "data-placeholder": placeholder } },
    onUpdate: ({ editor }) => setHtml(editor.getHTML()),
  });
  const btn = (active: boolean, onClick: () => void, Icon: typeof Bold, label: string) => (
    <button type="button" title={label} onClick={onClick} className={cn("rounded-md p-1.5 hover:bg-slate-100", active && "bg-brand-50 text-brand-700")}>
      <Icon className="h-4 w-4" />
    </button>
  );
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-white focus-within:border-brand-500 focus-within:ring-4 focus-within:ring-brand-100">
      <div className="flex flex-wrap gap-0.5 border-b border-line bg-slate-50/70 px-2 py-1.5 text-ink">
        {editor && (
          <>
            {btn(editor.isActive("bold"), () => editor.chain().focus().toggleBold().run(), Bold, "Bold")}
            {btn(editor.isActive("italic"), () => editor.chain().focus().toggleItalic().run(), Italic, "Italic")}
            {btn(editor.isActive("underline"), () => editor.chain().focus().toggleUnderline().run(), UnderlineIcon, "Underline")}
            {btn(editor.isActive("strike"), () => editor.chain().focus().toggleStrike().run(), Strikethrough, "Strikethrough")}
            <span className="mx-1 w-px bg-line" />
            {btn(editor.isActive("heading"), () => editor.chain().focus().toggleHeading({ level: 2 }).run(), Heading2, "Heading")}
            {btn(editor.isActive("bulletList"), () => editor.chain().focus().toggleBulletList().run(), List, "Bullet list")}
            {btn(editor.isActive("orderedList"), () => editor.chain().focus().toggleOrderedList().run(), ListOrdered, "Numbered list")}
            {btn(editor.isActive("blockquote"), () => editor.chain().focus().toggleBlockquote().run(), Quote, "Quote")}
            {btn(editor.isActive("link"), () => {
              const url = window.prompt("Link URL (https://…)", editor.getAttributes("link").href ?? "https://");
              if (url === null) return;
              if (!url) editor.chain().focus().unsetLink().run();
              else editor.chain().focus().extendMarkRange("link").setLink({ href: url }).run();
            }, Link2, "Link")}
          </>
        )}
      </div>
      <EditorContent editor={editor} />
      <input type="hidden" name={name} value={html} />
    </div>
  );
}
