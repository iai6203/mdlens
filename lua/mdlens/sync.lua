-- 현재 버퍼에서 마지막으로 보낸 뒤 달라진 것만 보낸다.
local M = {}

local INTERVAL_MS = 50
local EVENTS = {
  "BufEnter",
  "BufFilePost",
  "BufReadPost",
  "FileType",
  "TextChanged",
  "TextChangedI",
  "TextChangedP",
  "CursorMoved",
  "CursorMovedI",
}

-- LSP 설명 창처럼 파일이 아닌 버퍼(buftype)는 filetype이 markdown이어도 문서가 아니다.
---@param filetypes string[]
function M.is_supported(filetypes)
  return vim.bo.buftype == "" and vim.list_contains(filetypes, vim.bo.filetype)
end

---@param filetypes string[]
---@param send fun(message: table)
---@return fun() stop
function M.start(filetypes, send)
  local sent = {}
  local stopped, scheduled = false, false

  local function sync()
    scheduled = false
    if stopped or not M.is_supported(filetypes) then
      return
    end
    local buffer = vim.api.nvim_get_current_buf()
    local tick = vim.api.nvim_buf_get_changedtick(buffer)
    local line = vim.api.nvim_win_get_cursor(0)[1]

    local name = vim.api.nvim_buf_get_name(buffer)

    if sent.buffer ~= buffer or sent.tick ~= tick or sent.name ~= name then
      send({
        type = "content",
        text = table.concat(vim.api.nvim_buf_get_lines(buffer, 0, -1, false), "\n"),
        dir = name ~= "" and vim.fs.dirname(name) or vim.fn.getcwd(),
      })
    end
    if sent.buffer ~= buffer or sent.line ~= line then
      send({ type = "cursor", line = line })
    end
    sent = { buffer = buffer, tick = tick, name = name, line = line }
  end

  local group = vim.api.nvim_create_augroup("mdlens", { clear = true })
  vim.api.nvim_create_autocmd(EVENTS, {
    group = group,
    callback = function()
      -- 빠르게 입력하거나 커서를 움직일 때는 일정 간격으로 묶어 보낸다.
      if not scheduled then
        scheduled = true
        vim.defer_fn(sync, INTERVAL_MS)
      end
    end,
  })
  sync()

  return function()
    stopped = true
    vim.api.nvim_clear_autocmds({ group = group })
  end
end

return M
