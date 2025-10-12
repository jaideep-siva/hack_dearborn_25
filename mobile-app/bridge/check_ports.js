const http = require('http');

http.get('http://127.0.0.1:8090/ports', (res) => {
  let body = '';
  res.on('data', (chunk) => body += chunk);
  res.on('end', () => {
    console.log('status', res.statusCode);
    console.log('body', body);
  });
}).on('error', (err) => {
  console.error('error', err.message);
});
