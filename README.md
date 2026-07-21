# Threadpress

Threadpress is a small Astro app that turns Unsloth JSONL exports into readable, printable chat threads. Everything runs locally in the browser; uploaded files are never sent to a server.

## Features

- Drag-and-drop `.jsonl` and `.json` imports
- Supports OpenAI/Unsloth `messages`, ShareGPT `conversations`, prompt/response pairs, message-per-line logs, and `<|im_start|>` chat templates
- Switch between multiple conversations in one export
- Render message Markdown, including emphasis, lists, links, tables, and code blocks
- Light and dark themes with saved preferences
- Show tool calls, hide them silently, or hide them with a transcript remark
- Edit titles and control exported dates, fonts, text size, and theme independently from the app theme
- Rename participants and optionally include model names, estimated token counts, and absolute or relative timestamps
- Export the current thread as PDF, high-resolution PNG, Markdown, or a standalone HTML page
- Responsive layout and print-specific A4 styling

## Development

```sh
bun install
bun run dev
```

Open `http://localhost:4321`.

## Checks

```sh
bun test
bun run build
```
