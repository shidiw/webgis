# 部署到 GitHub Pages

> 本地仓库已初始化并提交完毕，远程地址已配置为 `https://github.com/shidiw/dunhuang-atlas.git`，分支为 `main`。
> 你只需要：**① 创建仓库 → ② 推送 → ③ 开启 Pages**，共三步。

---

## 第 1 步：创建 GitHub 仓库

用网页创建（最简单，推荐）：

1. 打开 https://github.com/new
2. Repository name 填：`dunhuang-atlas`
3. Description 可填：`数字敦煌 · 千年石窟的空间重生 —— WebGIS 空间叙事作品`
4. 选择 **Public**（公开，别人才能看到）
5. **不要**勾选 "Add a README file"、".gitignore"、"license"（保持空仓库，避免推送冲突）
6. 点击 **Create repository**

> 如果你装了 GitHub CLI（`gh`），也可以一行命令创建并推送：
> ```bash
> gh repo create dunhuang-atlas --public --source=. --remote=origin --push
> ```
> 用 gh 的话，第 2 步可跳过，直接做第 3 步。

---

## 第 2 步：推送代码

在本项目目录打开终端（Git Bash / PowerShell 均可），执行：

```bash
cd "C:/Users/zzf先生/WorkBuddy/2026-12-14-09-42-07/geo-insight-portfolio"
git push -u origin main
```

首次推送会弹出 GitHub 登录窗口（或要求输入凭据）：
- 若弹出浏览器登录窗口，直接登录 `shidiw` 账号即可；
- 若要求输入密码，需填 **Personal Access Token**（不是账号密码）。生成地址：
  https://github.com/settings/tokens → Generate new token (classic) → 勾选 `repo` 和 `workflow` 权限。

推送成功后，代码就上 GitHub 了。

---

## 第 3 步：开启 GitHub Pages

推送后，进入仓库页面 https://github.com/shidiw/dunhuang-atlas ，点顶部 **Settings** → 左侧 **Pages**：

1. Build and deployment → Source 选择 **GitHub Actions**
2. 选中后，仓库会自动触发 `.github/workflows/deploy.yml` 工作流（**不需要**再手动点什么）
3. 等 1-3 分钟，点顶部 **Actions** 标签，看到绿色的对勾 ✅ 表示部署成功

---

## 第 4 步：访问你的网站

部署成功后，网站地址是：

```
https://shidiw.github.io/dunhuang-atlas/
```

把这个链接发给任何人，都能看到完整作品。

---

## 自动更新

以后本地改了代码，只要：

```bash
git add -A
git commit -m "更新说明"
git push
```

GitHub Actions 会自动重新构建并部署，几分钟后网站自动更新，无需手动操作。

---

## 常见问题

**Q：Actions 显示红色 ❌ 怎么办？**
点进那个失败的 workflow，看 Log。最常见是 npm ci 依赖问题，本项目 `package-lock.json` 已提交，通常不会出问题。

**Q：打开网站是 404？**
确认第 3 步 Source 选的是 **GitHub Actions**，且 Actions 里最后一次部署是成功的绿色对勾。刚推送后需要等 1-3 分钟。

**Q：图片不显示？**
本项目已做资源路径相对化处理（构建后脚本），在 `dunhuang-atlas` 子路径下能正确加载，无需额外配置。

**Q：导航/登录功能？**
GitHub Pages 只能托管静态文件，没有后端。本项目内置了静态数据适配器：所有数据展示、月份/年份筛选、空间分析、路线规划、登录演示都能正常用；只有「真实天地图导航」会降级为路网示意路线（没有后端代理天地图 Key）。这是静态站点的固有限制。
