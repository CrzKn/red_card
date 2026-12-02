# assets

此目录存放随插件一起分发的静态资源，例如内置背景图、字体文件、图标等。

- `package.json` 的 `files` 已登记 `assets`，打包或发布插件时该目录会一并分发。
- 运行时用包根目录拼接绝对路径读取，例如
  `path.join(PACKAGE_DIR, 'assets', 'xxx.png')`，`PACKAGE_DIR` 见 `lib/templates.js`。
- 用户上传的模板不放在这里，它们保存在 `DSH_HOME/redbook-card/templates`。
