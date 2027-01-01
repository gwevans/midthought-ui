# Midthought UI

React components for AI agents and streaming text.

## Install a component

```bash
npx shadcn@latest add gwevans/midthought-ui/stream-text
```

| Component | What it does |
|---|---|
| `stream-text` | Turns uneven AI tokens into a steady flow of whole words |
| `flashlight` | A person lights up the text with a flashlight |
| `sled-dog` | A dog pulls a sled, and the letters fall off the back into place |
| `roadrunner` | A roadrunner runs along each line and leaves the text in its dust |

Your project needs React, Tailwind CSS and a `components.json` file. Run `npx shadcn@latest init` to create one.

## Use a component

Each component takes the text that you have so far and the status of the stream.

```tsx
<SledDog text={text} status={status} />
```

`status` is `waiting`, `streaming`, `done`, `stopped` or `error`.

Flashlight, Sled Dog and Roadrunner play inside the nearest parent that scrolls or clips. They show bullets and bold text, and they show plain text to people who turn off motion. Put Flashlight on a dark background.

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
