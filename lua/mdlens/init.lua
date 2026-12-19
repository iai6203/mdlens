local config = require("mdlens.config")

local M = {}

---@class mdlens.Session
---@field url string? 서버가 준비되면 채워짐
---@field close fun()

---@type mdlens.Session?
local session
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
