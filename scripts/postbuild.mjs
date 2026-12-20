/**
 * 构建后处理：让静态资源在 GitHub Pages 子路径下也能正确加载。
 *
 * Vite 的 base:'./' 已把 index.html 的脚本/样式引用改为相对路径，
 * 但源码里写死的 '/images/xxx' 绝对路径不会被 Vite 改写（public 目录资源）。
 * 部署到 https://<user>.github.io/<repo>/ 时，'/images/' 会指向站点根而 404。
 *
 * 本脚本把它们改成相对路径：
 *   - JS 里（运行时相对文档）： '/images/' → './images/'
 *   - CSS 里（相对 assets/ 子目录）： '/images/' → '../images/'
 * 只处理图片路径，绝不触碰 '/api/' 接口路径。
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const dist = path.join(__dirname, '..', 'dist')
const assets = path.join(dist, 'assets')

function walk(dir, ext) {
  if (!fs.existsSync(dir)) return []
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name)
    if (e.isDirectory()) return walk(full, ext)
    return e.name.endsWith(ext) ? [full] : []
  })
}

let fixed = 0
for (const file of walk(assets, '.js')) {
  let s = fs.readFileSync(file, 'utf8')
  const before = s
  // 覆盖 "、'、` 三种字符串引号包裹的绝对路径
  s = s.replace(/(["'`])\/images\//g, '$1./images/')
  if (s !== before) { fs.writeFileSync(file, s); fixed++ }
}
for (const file of walk(assets, '.css')) {
  let s = fs.readFileSync(file, 'utf8')
  const before = s
  s = s.replace(/url\((['"]?)\/images\//g, 'url($1../images/')
  if (s !== before) { fs.writeFileSync(file, s); fixed++ }
}

console.log(`[postbuild] 已修正 ${fixed} 个资源文件中的图片路径（相对化）`)
