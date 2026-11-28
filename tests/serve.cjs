// Mini serveur statique de test, monté sous /ibad/ pour reproduire un déploiement GitHub Pages (sous-chemin)
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
module.exports = function serve(port = 4173) {
  return new Promise((res) => {
    const s = http.createServer((req, rsp) => {
      let p = decodeURIComponent(req.url.split('?')[0]);
      if (!p.startsWith('/ibad/')) { rsp.writeHead(404); return rsp.end('not found'); }
      p = p.slice(6) || 'index.html'; if (p.endsWith('/')) p += 'index.html';
      const f = path.join(root, p);
      if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { rsp.writeHead(404); return rsp.end('nf'); }
      rsp.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(rsp);
    }).listen(port, () => res(s));
  });
};
if (require.main === module) module.exports(4173).then(() => console.log('http://localhost:4173/ibad/'));
