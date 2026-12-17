-- 보고 있는 문서에서 마지막으로 보낸 뒤 달라진 것만 보낸다.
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

-- LSP 설명 창도 filetype이 markdown인 nofile 버퍼라서, 사용자가 편집하는 문서와는 buflisted로만 구분된다.
local function is_document(buffer)
  local options = vim.bo[buffer]
  return options.buftype == "" or (options.buftype == "nofile" and options.buflisted)
end

---@param filetypes string[]
---@param buffer integer? 지정하지 않으면 현재 버퍼
function M.is_supported(filetypes, buffer)
  buffer = buffer or vim.api.nvim_get_current_buf()
  return is_document(buffer) and vim.list_contains(filetypes, vim.bo[buffer].filetype)
end

---@param filetypes string[]
---@param send fun(message: table)
---@return fun() stop
function M.start(filetypes, send)
  local sent = {}
  local attached = {}
  local stopped, scheduled = false, false
  local schedule

  -- 자동 명령은 현재 버퍼의 변경만 알려 주므로, 다른 창에 있는 동안의 변경은 버퍼에 직접 붙어서 듣는다.
  local function watch(buffer)
    if attached[buffer] then
      return
    end
    local function on_change()
      if stopped then
        return true
      end
      if sent.buffer == buffer then
        schedule()
      end
    end
    attached[buffer] = vim.api.nvim_buf_attach(buffer, false, {
      on_lines = on_change,
      on_reload = on_change,
      on_detach = function()
        attached[buffer] = nil
      end,
    })
  end

  local function sync()
    scheduled = false
    if stopped then
      return
    end
    local buffer = vim.api.nvim_get_current_buf()
    local line
    if M.is_supported(filetypes, buffer) then
      line = vim.api.nvim_win_get_cursor(0)[1]
    else
      buffer, line = sent.buffer, sent.line
      if not buffer or not vim.api.nvim_buf_is_loaded(buffer) or not M.is_supported(filetypes, buffer) then
        return
      end
    end
    watch(buffer)

    local tick = vim.api.nvim_buf_get_changedtick(buffer)
    local name = vim.api.nvim_buf_get_name(buffer)

    if sent.buffer ~= buffer or sent.tick ~= tick or sent.name ~= name then
      send({
        type = "content",
        text = table.concat(vim.api.nvim_buf_get_lines(buffer, 0, -1, false), "\n"),
        name = name ~= "" and vim.fs.basename(name) or nil,
        dir = name ~= "" and vim.fs.dirname(name) or vim.fn.getcwd(),
      })
    end
    if sent.buffer ~= buffer or sent.line ~= line then
      send({ type = "cursor", line = line })
    end
    sent = { buffer = buffer, tick = tick, name = name, line = line }
  end

  -- 빠르게 입력하거나 커서를 움직일 때는 일정 간격으로 묶어 보낸다.
  function schedule()
    if not scheduled then
      scheduled = true
      vim.defer_fn(sync, INTERVAL_MS)
    end
  end

  local group = vim.api.nvim_create_augroup("mdlens", { clear = true })
  vim.api.nvim_create_autocmd(EVENTS, {
    group = group,
    callback = schedule,
  })
  sync()

  return function()
    stopped = true
    vim.api.nvim_clear_autocmds({ group = group })
  end
end

return M
