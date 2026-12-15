# mdlens.nvim

Neovim에서 편집 중인 마크다운을 브라우저에서 실시간으로 봅니다. 화면은 [Plannotator](https://github.com/backnotprop/plannotator)의 문서 UI(`@plannotator/ui`)로 그립니다.

- 저장하지 않은 변경도 입력하는 즉시 반영
- 커서 줄을 화면 가운데로 따라가는 스크롤
- 다른 마크다운 버퍼로 옮기면 미리보기도 따라감
- 수식(KaTeX), Mermaid, Graphviz, 코드 하이라이트, GitHub 알림, 로컬 이미지, 목차
- Neovim이 끝나면 서버도 함께 종료

## 설치

Neovim 0.11 이상과 Node 22.18 이상이 필요합니다.

```lua
{
  dir = "~/Projects/noname", -- 로컬 경로
  name = "mdlens.nvim",
  build = "cd app && npm ci && npm run build",
  cmd = { "MdlensOpen", "MdlensClose", "MdlensToggle" },
  keys = {
    { "<leader>cp", "<cmd>MdlensToggle<cr>", ft = "markdown", desc = "Markdown Preview (mdlens)" },
  },
  opts = {},
}
```

LazyVim의 `lang.markdown` extra를 쓰면 `<leader>cp`가 겹치므로 기존 플러그인을 끕니다.

```lua
{ "iamcco/markdown-preview.nvim", enabled = false }
```

## 명령

| 명령 | 동작 |
| --- | --- |
| `:MdlensToggle` | 열려 있으면 닫고, 닫혀 있으면 엽니다 |
| `:MdlensOpen` | 엽니다. 이미 열려 있으면 브라우저를 다시 띄웁니다 |
| `:MdlensClose` | 닫습니다 |

## 설정

아래는 기본값입니다.

```lua
require("mdlens").setup({
  port = nil, -- 고정 포트. 지정하지 않으면 빈 포트를 고릅니다
  theme = "system", -- "system" | "light" | "dark"
  color_theme = "plannotator", -- "tokyo-night", "github", "catppuccin" 등 Plannotator 테마 이름
  browser = nil, -- 예: { "open", "-a", "Firefox" }
  node = "node",
  filetypes = { "markdown" },
})
```

## 보안

서버는 `127.0.0.1`에만 열리고, 자신이 띄운 페이지가 아닌 곳에서 온 WebSocket 연결은 거절합니다. 문서의 로컬 이미지는 문서 폴더 밖에 있어도 보여 주며, 이미지 파일만 응답하고 다른 사이트의 페이지에는 넣을 수 없게 합니다.

## 개발

```sh
cd app
npm install
npm run check # 타입 검사
npm test      # 웹 앱을 빌드한 뒤 서버, 웹, 실제 Neovim 연동 테스트 실행
```

`@plannotator/ui`와 `@plannotator/core`는 Apache-2.0 라이선스입니다. 이 프로젝트는 Plannotator와 관련이 없습니다.
