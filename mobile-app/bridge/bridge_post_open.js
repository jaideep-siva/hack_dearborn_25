const http = require('http');
const data = JSON.stringify({ baudRate: 9600 });
const opts = {
  host: '127.0.0.1', port: 8090, path: '/open', method: 'POST',
  headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) }
};
const req = http.request(opts, res => {
  let d = '';
  res.on('data', c => d += c);
  res.on('end', () => { console.log('STATUS', res.statusCode); console.log(d || '<empty>'); });
});
req.on('error', e => console.error('ERR', e.message));
req.write(data);
req.end();
