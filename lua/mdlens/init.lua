local config = require("mdlens.config")

local M = {}

---@class mdlens.Session
---@field url string? 서버가 준비되면 채워진다.
---@field close fun()

---@type mdlens.Session?
local session
-- 닫은 서버가 완전히 끝나기 전에는 새로 시작하지 않는다. 고정 포트에서 두 서버가 겹치기 때문이다.
local stopping = false
local reopen = false

local function notify(message)
  vim.notify("mdlens: " .. message, vim.log.levels.ERROR)
end

local function open_browser(url)
  local options = config.options
  local page = ("%s?theme=%s&color_theme=%s&width=%s"):format(
    url,
    vim.uri_encode(options.theme),
    vim.uri_encode(options.color_theme),
    vim.uri_encode(options.width)
  )
  if options.font then
    -- 기본 규칙(rfc3986)은 +와 &를 그대로 두어 브라우저가 글꼴 이름을 잘못 읽는다.
    page = page .. "&font=" .. vim.uri_encode(options.font, "rfc2396")
  end
  local _, err = vim.ui.open(page, options.browser and { cmd = options.browser } or nil)
  if err then
    notify(err)
  end
end

---@param options mdlens.Config?
function M.setup(options)
  vim.iter(config.setup(options)):each(notify)
end

function M.open()
  local sync = require("mdlens.sync")
  local options = config.options
  if not sync.is_supported(options.filetypes) then
    return notify("current buffer is not " .. table.concat(options.filetypes, ", "))
  end
  if session then
    -- 아직 시작하는 중이면 준비되었을 때 열린다.
    if session.url then
      open_browser(session.url)
    end
    return
  end
  if stopping then
    reopen = true
    return
  end

  ---@type mdlens.Session
  local current
  local stop_sync = function() end
  local function finish()
    stop_sync()
    if session == current then
      session = nil
    end
  end

  local server, err = require("mdlens.server").start(options, {
    ready = function(url)
      if session == current then
        current.url = url
        open_browser(url)
      end
    end,
    error = notify,
    exit = function()
      finish()
      stopping = false
      if reopen then
        reopen = false
        M.open()
      end
    end,
  })
  if not server then
    return notify(err)
  end

  current = {
    close = function()
      finish()
      stopping = true
      server.stop()
    end,
  }
  session = current
  stop_sync = sync.start(options.filetypes, server.send)
end

function M.close()
  reopen = false
  if session then
    session.close()
  end
end

function M.toggle()
  if session or reopen then
    M.close()
  else
    M.open()
  end
end

return M
