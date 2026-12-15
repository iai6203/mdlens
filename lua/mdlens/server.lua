-- 서버 프로세스와 줄 단위 JSON으로 대화한다. 메시지 형식은 app/shared/protocol.ts에 있다.
local M = {}

local plugin_root = vim.fn.fnamemodify(debug.getinfo(1, "S").source:sub(2), ":p:h:h:h")
local app_dir = vim.fs.joinpath(plugin_root, "app")
local server_file = vim.fs.joinpath(app_dir, "dist/server.js")

function M.is_built()
  return vim.uv.fs_stat(server_file) ~= nil
end

function M.not_built()
  return ('preview app is not built. Run "npm run setup" in %s'):format(app_dir)
end

---@param node string
function M.node_missing(node)
  return ('Node.js was not found: "%s". Install it or set the "node" option'):format(node)
end

---@class mdlens.Server
---@field send fun(message: table)
---@field stop fun()

---@param options { node: string, port: integer? }
---@param on { ready: fun(url: string), error: fun(message: string), exit: fun() }
---@return mdlens.Server? server
---@return string? err
function M.start(options, on)
  if vim.fn.executable(options.node) == 0 then
    return nil, M.node_missing(options.node)
  end
  if not M.is_built() then
    return nil, M.not_built()
  end

  local command = { options.node, server_file }
  if options.port then
    vim.list_extend(command, { "--port", tostring(options.port) })
  end

  local pending = ""
  local reported, stderr = false, ""
  local function receive(line)
    local ok, message = pcall(vim.json.decode, line)
    if not ok then
      return
    end
    if message.type == "ready" then
      on.ready(message.url)
    elseif message.type == "error" then
      reported = true
      on.error(message.message)
    end
  end

  local ok, process = pcall(vim.system, command, {
    stdin = true,
    stdout = vim.schedule_wrap(function(_, data)
      local lines = vim.split(pending .. (data or ""), "\n", { plain = true })
      pending = table.remove(lines)
      vim.iter(lines):each(receive)
    end),
    stderr = function(_, data)
      stderr = stderr .. (data or "")
    end,
  }, vim.schedule_wrap(function(result)
    -- 서버가 스스로 설명하지 못하고 끝난 경우(예: 너무 오래된 Node)에는 표준 오류를 보여 준다.
    if (result.code ~= 0 or result.signal ~= 0) and not reported then
      local reason = ("server exited with code %d, signal %d"):format(result.code, result.signal)
      on.error(vim.trim(stderr) ~= "" and vim.trim(stderr) or reason)
    end
    on.exit()
  end))
  if not ok then
    return nil, tostring(process)
  end

  return {
    send = function(message)
      if not process:is_closing() then
        process:write(vim.json.encode(message) .. "\n")
      end
    end,
    -- 입력을 닫으면 서버가 브라우저에 종료를 알리고 스스로 끝난다.
    stop = function()
      if not process:is_closing() then
        process:write(nil)
      end
    end,
  }
end

return M
