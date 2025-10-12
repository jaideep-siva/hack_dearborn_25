// This script simulates a camera by writing base64 JPEG frames to the serial port.
// It reads a JPEG file from disk and writes its base64 data followed by a newline.

const fs = require('fs');
const SerialPort = require('serialport');

const FILE = process.argv[2] || 'sample.jpg';
const PORT = process.argv[3] || 'COM3';
const BAUD = parseInt(process.argv[4] || '115200');

if (!fs.existsSync(FILE)) {
  console.error('Please provide a JPG file path as first arg (or place sample.jpg in bridge folder).');
  process.exit(1);
}

const data = fs.readFileSync(FILE);
const b64 = 'data:image/jpeg;base64,' + data.toString('base64');

const port = new SerialPort(PORT, { baudRate: BAUD });
port.on('open', () => {
  console.log('Serial port open. Writing frame...');
  port.write(b64 + '\n', (err) => {
    if (err) console.error('Write error', err);
    else console.log('Frame written.');
    process.exit(0);
  });
});
