const express = require('express');
const SerialPortPackage = require('serialport');
const SerialPort = SerialPortPackage.SerialPort;
const fs = require('fs');
const path = require('path');

// Configuration - change these to match your setup
const PORT = process.env.PORT || 8090;
const SERIAL_PORT = process.env.SERIAL_PORT || 'COM3';
const BAUD_RATE = parseInt(process.env.BAUD_RATE || '115200');
const OUT_DIR = path.join(__dirname, 'frames');

if (!fs.existsSync(OUT_DIR)) fs.mkdirSync(OUT_DIR);

const app = express();
let latestPath = null;
let port = null;
let portOpen = false;

// Allow CORS so Expo/web and other clients can fetch frames from this bridge
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.sendStatus(200);
  next();
});

// Simple request logger to help debugging
app.use((req, res, next) => {
  console.log('req:', req.method, req.url);
  next();
});

// Simple manual newline-splitting parser: accumulate data and split on '\n'
let serialBuffer = '';
function attachSerialHandlers(p) {
  if (!p) return;
  p.on('data', (chunk) => {
  try {
    serialBuffer += chunk.toString('utf8');
    let idx;
    while ((idx = serialBuffer.indexOf('\n')) >= 0) {
      const line = serialBuffer.slice(0, idx).trim();
      serialBuffer = serialBuffer.slice(idx + 1);
      if (!line) continue;
      const matches = line.match(/^data:image\/jpeg;base64,(.*)$/);
      const b64 = matches ? matches[1] : line;
      const buffer = Buffer.from(b64, 'base64');
      const filename = path.join(OUT_DIR, 'latest.jpg');
      fs.writeFile(filename, buffer, (err) => {
        if (err) console.error('Failed to write frame', err);
        else latestPath = filename;
      });
    }
  } catch (e) {
    console.error('Error parsing serial chunk', e);
  }
  });
  p.on('error', (err) => {
    console.error('Serial port error', err && err.message ? err.message : err);
    portOpen = false;
  });
  p.on('open', () => {
    console.log('Serial port opened');
    portOpen = true;
  });
}

// Do not auto-open the serial port at startup. Use POST /open to open a port on demand.
console.log('Serial port auto-open disabled. Use POST /open to open a serial port when ready.');

// global guards so the server doesn't exit on unexpected errors
process.on('uncaughtException', (err) => {
  console.error('Uncaught exception in bridge server:', err && err.stack ? err.stack : err);
});
process.on('unhandledRejection', (reason) => {
  console.error('Unhandled rejection in bridge server:', reason);
});

app.get('/latest.jpg', (req, res) => {
  if (!latestPath) return res.status(404).send('No frames yet');
  res.sendFile(latestPath);
});

// Health check / status
app.get('/status', (req, res) => {
  res.json({ ok: true, serialPort: SERIAL_PORT, baudRate: BAUD_RATE, hasFrame: !!latestPath, portOpen });
});

// List available serial ports on the host
app.get('/ports', async (req, res) => {
  try {
    // The serialport package API has changed across versions. Try a few strategies:
    // 1) SerialPortPackage.list() (promise)
    if (typeof SerialPortPackage.list === 'function') {
      console.log('ports: using SerialPortPackage.list()');
      const list = await SerialPortPackage.list();
      console.log('ports: got list length=', Array.isArray(list) ? list.length : typeof list);
      return res.json({ ports: list });
    }

    // 2) SerialPortPackage.SerialPort.list()
    if (SerialPortPackage.SerialPort && typeof SerialPortPackage.SerialPort.list === 'function') {
      console.log('ports: using SerialPortPackage.SerialPort.list()');
      const list = await SerialPortPackage.SerialPort.list();
      console.log('ports: got list length=', Array.isArray(list) ? list.length : typeof list);
      return res.json({ ports: list });
    }

    // 3) Try the separate @serialport/list package if available
    try {
      console.log('ports: trying @serialport/list package');
      const serialList = require('@serialport/list');
      // the module may export a function or an object with .list
      if (typeof serialList === 'function') {
        const list = await serialList();
        console.log('ports: @serialport/list returned length=', Array.isArray(list) ? list.length : typeof list);
        return res.json({ ports: list });
      }
      if (serialList && typeof serialList.list === 'function') {
        const list = await serialList.list();
        console.log('ports: @serialport/list.list returned length=', Array.isArray(list) ? list.length : typeof list);
        return res.json({ ports: list });
      }
    } catch (inner) {
      console.log('ports: @serialport/list not available or error', inner && inner.message ? inner.message : inner);
      // ignore and continue to next fallback
    }

    // 4) Older callback style: SerialPortPackage.list(callback)
    if (typeof SerialPortPackage.list === 'function') {
      console.log('ports: using callback-style SerialPortPackage.list(callback)');
      SerialPortPackage.list((err, ports) => {
        if (err) {
          console.log('ports: callback-style list error', err && err.message ? err.message : err);
          return res.status(500).json({ error: String(err) });
        }
        console.log('ports: callback-style got', Array.isArray(ports) ? ports.length : typeof ports);
        return res.json({ ports });
      });
      return; // callback will send response
    }

    // If nothing worked, return an empty list with a helpful message
    return res.status(200).json({ ports: [], message: 'serialport list API not available in this installation' });
  } catch (e) {
    return res.status(500).json({ error: String(e) });
  }
});

// Open/close serial port via HTTP for convenience
app.post('/open', express.json(), async (req, res) => {
  const requested = (req.body && req.body.port) || SERIAL_PORT;
  const baud = parseInt((req.body && req.body.baudRate) || BAUD_RATE);
  try {
    if (port && port.isOpen) {
      return res.json({ ok: true, message: 'Port already open', port: requested });
    }
    port = new SerialPort({ path: requested, baudRate: baud, autoOpen: true });
    attachSerialHandlers(port);
    return res.json({ ok: true, message: 'Opening', port: requested });
  } catch (e) {
    return res.status(500).json({ error: String(e) });
  }
});

app.post('/close', express.json(), async (req, res) => {
  try {
    if (!port) return res.json({ ok: true, message: 'No port open' });
    port.close((err) => {
      if (err) return res.status(500).json({ error: String(err) });
      port = null;
      portOpen = false;
      return res.json({ ok: true, message: 'Closed' });
    });
  } catch (e) {
    return res.status(500).json({ error: String(e) });
  }
});

app.get('/', (req, res) => {
  res.send('<html><body><h3>Camera serial bridge</h3><p>GET /latest.jpg to fetch the latest frame.</p></body></html>');
});

app.listen(PORT, () => {
  console.log(`Bridge listening on http://0.0.0.0:${PORT}, reading from ${SERIAL_PORT} at ${BAUD_RATE}`);
});
