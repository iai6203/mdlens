# mdlens

[![test](https://github.com/iai6203/mdlens/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/iai6203/mdlens/actions/workflows/test.yml)
[![Neovim 0.11+](https://img.shields.io/badge/Neovim-0.11%2B-57A143?logo=neovim&logoColor=white)](https://neovim.io)
[![License](https://img.shields.io/github/license/iai6203/mdlens)](LICENSE)

Live Markdown preview for Neovim, rendered in your browser with the document UI from [Plannotator](https://github.com/backnotprop/plannotator).

![A Markdown document with a callout, a Mermaid diagram and highlighted code, shown in the mdlens preview](assets/screenshot.png)

- Updates as you type, before you save
- Keeps the cursor line centered in the browser
- Follows you when you switch to another Markdown buffer
- Renders KaTeX math, Mermaid and Graphviz diagrams, highlighted code, GitHub alerts, local images and a table of contents
- Light and dark modes with Plannotator's color themes
- Adjustable page width for wide tables and code
- Leaves no server behind when Neovim exits, even after a crash

## Requirements

- Neovim 0.11 or later
- Node.js 22.12 or later, with npm

Tested on macOS and Linux.

## Installation

The build step downloads the dependencies, builds the preview app and removes `node_modules`, leaving about 25 MB.

### lazy.nvim

```lua
{
  "iai6203/mdlens",
  version = "*",
  build = "cd app && npm run setup",
  cmd = { "MdlensOpen", "MdlensClose", "MdlensToggle" },
  keys = {
    { "<leader>cp", "<cmd>MdlensToggle<cr>", ft = "markdown", desc = "Markdown Preview" },
  },
  opts = {},
}
```

LazyVim's `lang.markdown` extra maps `<leader>cp` to markdown-preview.nvim. Disable that plugin to use the same key:

```lua
{ "iamcco/markdown-preview.nvim", enabled = false }
```

### vim-plug

```vim
Plug 'iai6203/mdlens', { 'do': 'cd app && npm run setup' }
```

Calling `setup()` is optional. If something does not work, run `:checkhealth mdlens`.

## Commands

| Command | Action |
| --- | --- |
| `:MdlensToggle` | Open the preview, or close it if it is open |
| `:MdlensOpen` | Open the preview. If it is already running, open the browser page again |
| `:MdlensClose` | Close the preview and its browser tab |

The browser tab also closes when Neovim exits. If the browser does not let the page close itself, the tab stays open and shows "Preview ended".

## Configuration

These are the defaults:

```lua
require("mdlens").setup({
  port = nil, -- fixed port; a free port is picked when unset
  theme = "system", -- "system", "light" or "dark"
  color_theme = "plannotator", -- a Plannotator theme, such as "tokyo-night", "github" or "catppuccin"
  font = nil, -- CSS font-family for text and code, such as "JetBrainsMono Nerd Font" (bundled) or any installed font; the theme's fonts are used when unset
  width = "compact", -- initial page width: "compact" (832px), "medium" (1040px) or "wide" (fills the window)
  browser = nil, -- command that opens the page, such as { "open", "-a", "Firefox" }
  node = "node", -- Node.js executable
  filetypes = { "markdown" }, -- filetypes to preview
})
```

The button in the bottom-right corner of the preview changes the page width. The choice survives a page reload; opening the preview again starts from `width`. The button is hidden when the window is too narrow for the width to matter.

## Security

The server listens on `127.0.0.1` only and rejects WebSocket connections from any page it did not serve. It serves local images that a document refers to, including images outside the document's folder, but no other file types, and other sites cannot embed them.

## Development

```sh
cd app
npm ci
npm run check # type check and comment rules
npm test      # build, then test the server, the web app and the plugin in a real Neovim
```

## License

[MIT](LICENSE)

The preview uses `@plannotator/ui` and `@plannotator/core`, which are licensed under Apache-2.0. mdlens is not affiliated with Plannotator.

The bundled fonts [Inter](https://github.com/rsms/inter), [Geist Mono](https://github.com/vercel/geist-font) and [JetBrains Mono](https://github.com/JetBrains/JetBrainsMono) are licensed under OFL-1.1. The bundled icons from [Nerd Fonts](https://github.com/ryanoasis/nerd-fonts) are covered by their original licenses.
