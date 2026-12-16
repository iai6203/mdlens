local M = {}

---@class mdlens.Config
local defaults = {
  ---@type integer? 고정 포트. 지정하지 않으면 빈 포트를 고른다.
  port = nil,
  ---@type "system"|"light"|"dark"
  theme = "system",
  ---@type string Plannotator 색 테마 이름 (예: "plannotator", "tokyo-night", "github")
  color_theme = "plannotator",
  ---@type string? 본문과 코드에 함께 쓸 글꼴. CSS font-family 값이다. "JetBrainsMono Nerd Font"는 앱에 들어 있어 설치하지 않아도 된다. 지정하지 않으면 색 테마의 글꼴을 쓴다.
  font = nil,
  ---@type "compact"|"medium"|"wide" 미리보기를 열 때의 본문 폭. 미리보기 화면에서 바꿀 수 있다.
  width = "compact",
  ---@type string[]? 브라우저를 여는 명령 (예: { "open", "-a", "Firefox" }). 지정하지 않으면 시스템 기본 브라우저를 쓴다.
  browser = nil,
  ---@type string Node 실행 파일
  node = "node",
  ---@type string[] 미리보기가 따라갈 파일 형식
  filetypes = { "markdown" },
}

---@type mdlens.Config
M.options = vim.deepcopy(defaults)

---@param options mdlens.Config?
function M.setup(options)
  M.options = vim.tbl_extend("force", vim.deepcopy(defaults), options or {})
end

return M
