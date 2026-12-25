# Openbook

A monorepo for an open book / reference web application, built with [Turborepo](https://turbo.build/repo) and [pnpm](https://pnpm.io/).

## Getting started

### Prerequisites

- [Node.js](https://nodejs.org/)
- [pnpm](https://pnpm.io/installation) `12.23.0` (or higher)

### Install dependencies

```sh
pnpm install
```

### Run in development

```sh
pnpm dev
```

## Available scripts

All scripts run across every workspace via Turborepo. Run them from the repo root.

| Script          | Description                        |
| --------------- | ---------------------------------- |
| `pnpm dev`      | Start the API and web dev servers  |
| `pnpm build`    | Build all packages and apps        |

## AI agent

The editor can hand the model a set of document tools (read the outline, insert
or replace blocks, toggle marks) and apply the calls it makes. Tiles can be
addressed directly in the prompt ("Change tile 2 to …"), so no tile needs to be
selected first; there is also an explicit target picker in the panel. Agent
text streams into the chat panel as it is generated, and each tool call is
reported in the transcript as it completes. The toolkit lives
in `packages/tiptap-ai`; the browser talks to `/api/ai`, a dev-only Vite
middleware in `apps/web` that forwards requests to any OpenAI-compatible
chat-completions endpoint.

Reference materials can be attached to the chat with the paperclip button.
Plain text, Markdown, CSV/TSV, JSON, YAML, XML, HTML, PDF, and DOCX files are
extracted in the browser and included with each turn while they stay attached
to the page's chat. Large files are truncated to fit the model context; remove a
material from its chip when it is no longer needed.

Agent settings in the agent header apply to future AI edits.
"Auto-shrink text to fit tile" finds the largest font size that keeps an
AI-edited tile's text inside its box, shrinking only as much as needed,
"Wording conciseness" tells the model how terse its output should be,
"Keyword style" configures the bold/italic/underline/highlight styling applied
to key terms when the model summarizes or identifies important words,
"Line breaks in AI edits" controls whether future AI edits may insert line
breaks; when off, newline characters in AI-written text are collapsed to spaces,
and "Step limit" caps the number of model round-trips per request (default 8).
Changing these settings leaves existing content untouched. Settings are
remembered in browser storage.

The web app resolves `@openbook/tiptap-ai` from its build output; `pnpm dev`
builds workspace packages first. When iterating on the package itself, run its
watcher alongside the app:

```sh
pnpm --filter @openbook/tiptap-ai dev
```

Configure the model by copying `apps/web/.env.example` to `apps/web/.env`:

```sh
AI_API_KEY=sk-...
AI_BASE_URL=https://api.openai.com/v1
AI_MODEL=gpt-4o-mini
```

`AI_API_KEY` must stay server-side — do not rename it to `VITE_AI_API_KEY`.

Any OpenAI-compatible endpoint works. For DeepSeek:

```sh
AI_API_KEY=sk-...
AI_BASE_URL=https://api.deepseek.com
AI_MODEL=deepseek-flash
# Optional. DeepSeek enables thinking by default; "disabled" is faster and
# avoids sending reasoning tokens back and forth.
AI_THINKING=disabled
```

With thinking left enabled, the middleware echoes DeepSeek's `reasoning_content`
back on later requests, which the API requires whenever `tools` are present.