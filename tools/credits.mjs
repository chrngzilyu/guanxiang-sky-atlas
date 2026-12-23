import fs from 'node:fs'
const read = (p) => fs.readFileSync(p, 'utf8')
const pieces = [read('public/CREDITS.txt').split('运行时代码及许可')[0] + '运行时代码及许可']
for (const pkg of ['vue', 'pinia', 'three', '@vue/devtools-api', 'astronomy-engine']) {
  const root = 'node_modules/' + pkg + '/'
  const version = JSON.parse(read(root + 'package.json')).version
  const license =
    pkg === 'astronomy-engine'
      ? read(root + 'astronomy.js')
          .split('*/')[0]
          .slice(3)
      : read(root + 'LICENSE')
  pieces.push(pkg + ' ' + version + '\n' + license.trim())
}
fs.writeFileSync('public/CREDITS.txt', pieces.join('\n\n') + '\n')
