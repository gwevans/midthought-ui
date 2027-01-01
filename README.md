# Midthought UI

React components for AI agents and streaming text.

## Install a component

```bash
npx shadcn@latest add gwevans/midthought-ui/stream-text
```

Your project needs React, Tailwind CSS and a `components.json` file. Run `npx shadcn@latest init` to create one.

## Develop

```bash
pnpm install
pnpm dev
```

| Path | Contents |
|---|---|
| `registry/` | Component source |
| `registry.json` | The list of installable items |
| `components/demos/` | One demo for each item |
| `app/components/[name]` | Docs and playground |
| `app/record/[name]` | A clean looping page for video |

To add a component:

1. Add the source to `registry/`.
2. Add an item to `registry.json`.
3. Add a demo to `components/demos/index.tsx`.

## License

MIT
