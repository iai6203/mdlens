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

---@class mdlens.Rule
---@field accepts fun(value: any): boolean
---@field expected string

local function is_string(value)
  return type(value) == "string"
end

---@type mdlens.Rule
local STRING = { accepts = is_string, expected = "a string" }

---@type mdlens.Rule
local STRING_LIST = {
  accepts = function(value)
    return vim.islist(value) and vim.iter(value):all(is_string)
  end,
  expected = "a list of strings",
}

---@return mdlens.Rule
local function one_of(first, second, last)
  return {
    accepts = function(value)
      return vim.list_contains({ first, second, last }, value)
    end,
    expected = ('"%s", "%s" or "%s"'):format(first, second, last),
  }
end

---@type table<string, mdlens.Rule>
local RULES = {
  port = {
    accepts = function(value)
      return type(value) == "number" and value % 1 == 0 and value >= 0 and value <= 65535
    end,
    expected = "an integer from 0 to 65535",
  },
  theme = one_of("system", "light", "dark"),
  color_theme = STRING,
  font = STRING,
  width = one_of("compact", "medium", "wide"),
  browser = STRING_LIST,
  node = STRING,
  filetypes = STRING_LIST,
}

---@param options mdlens.Config?
---@return string[] problems 잘못되어 기본값으로 대신한 항목의 설명
function M.setup(options)
  local accepted, problems = {}, {}
  for name, value in pairs(options or {}) do
    local rule = RULES[name]
    if not rule then
      table.insert(problems, ('unknown option "%s"'):format(name))
    elseif not rule.accepts(value) then
      table.insert(problems, ("%s must be %s"):format(name, rule.expected))
    else
      accepted[name] = value
    end
  end
  table.sort(problems)
  M.options = vim.tbl_extend("force", vim.deepcopy(defaults), accepted)
  return problems
end

return M
