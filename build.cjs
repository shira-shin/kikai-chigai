// node build.cjs  → KIKAI.html（ダブルクリックで遊べる単体ファイル）と dist/ を作る
const esbuild = require('esbuild'), fs = require('fs'), path = require('path');
const root = __dirname;
if (process.argv[2] !== 'view') { esbuild.buildSync({ entryPoints: [path.join(root, 'src/main.js')], bundle: true, format: 'iife', minify: true, target: 'es2020', outfile: path.join(root, 'dist/game.js'), legalComments: 'none' });
var js = fs.readFileSync(path.join(root, 'dist/game.js'), 'utf8').replace(/<\/script/gi, '<\\/script');
var html = fs.readFileSync(path.join(root, 'src/index.html'), 'utf8');
fs.writeFileSync(path.join(root, 'dist/index.html'), html.replace('<!--SCRIPT-->', '<script src="game.js"></script>'));
fs.writeFileSync(path.join(root, 'KIKAI.html'), html.replace('<!--SCRIPT-->', () => '<script>' + js + '</script>'));
fs.mkdirSync(path.join(root, 'docs'), { recursive: true }); fs.copyFileSync(path.join(root, 'KIKAI.html'), path.join(root, 'docs/index.html')); // GitHub Pages 用
console.log('KIKAI.html', (fs.statSync(path.join(root, 'KIKAI.html')).size / 1048576).toFixed(2) + 'MB'); }
if (process.argv[2] === 'view') { esbuild.buildSync({ entryPoints: [path.join(root, 'src/view.js')], bundle: true, format: 'iife', target: 'es2020', outfile: path.join(root, 'dist/view.js') }); fs.writeFileSync(path.join(root, 'dist/view.html'), '<!doctype html><meta charset=utf-8><style>body{margin:0;background:#222}</style><canvas></canvas><script src=view.js></script>'); console.log('view') }
