local M = {}

---@class mdlens.Config
local defaults = {
  ---@type integer? 고정 포트. 지정하지 않으면 빈 포트를 고른다.
  port = nil,
  ---@type "system"|"light"|"dark"
  theme = "system",
  ---@type string Plannotator 색 테마 이름 (예: "plannotator", "tokyo-night", "github")
  color_theme = "plannotator",
  ---@type string[]? 브라우저를 여는 명령 (예: { "open", "-a", "Firefox" }). 지정하지 않으면 시스템 기본 브라우저를 쓴다.
  browser = nil,
  ---@type string Node 실행 파일 (22.18 이상)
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
