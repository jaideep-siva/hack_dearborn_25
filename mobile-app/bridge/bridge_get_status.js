const http = require('http');
http.get('http://127.0.0.1:8090/status', res => {
  let d=''; res.on('data', c=>d+=c); res.on('end', ()=>{ console.log('STATUS', res.statusCode); console.log(d||'<empty>'); });
}).on('error', e=>{ console.error('ERR', e.message); process.exit(1); });
