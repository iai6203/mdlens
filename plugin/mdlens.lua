if vim.g.loaded_mdlens then
  return
end
vim.g.loaded_mdlens = true

for name, action in pairs({ MdlensOpen = "open", MdlensClose = "close", MdlensToggle = "toggle" }) do
  vim.api.nvim_create_user_command(name, function()
    require("mdlens")[action]()
  end, { desc = "mdlens: " .. action .. " markdown preview" })
end
