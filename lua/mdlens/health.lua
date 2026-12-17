local M = {}

local MINIMUM_NODE = "22.12"

function M.check()
  local health = vim.health
  local server = require("mdlens.server")
  local node = require("mdlens.config").options.node

  health.start("mdlens")

  if vim.fn.has("nvim-0.11") == 1 then
    health.ok("Neovim " .. tostring(vim.version()))
  else
    health.error("Neovim 0.11 or later is required")
  end

  if vim.fn.executable(node) == 1 then
    local found = vim.trim(vim.fn.system({ node, "--version" }))
    local version = vim.version.parse(found)
    if version and vim.version.ge(version, MINIMUM_NODE) then
      health.ok("Node.js " .. found)
    else
      health.error(("Node.js %s or later is required (found %s)"):format(MINIMUM_NODE, found))
    end
  else
    health.error(server.node_missing(node))
  end

  if server.is_built() then
    health.ok("preview app is built")
  else
    health.error(server.not_built())
  end
end

return M
