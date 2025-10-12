Camera serial bridge

How it works
- The bridge listens on a configured serial COM port and expects lines containing base64 JPEG frames (optionally with the data:... prefix).
- It writes the latest frame to frames/latest.jpg and serves it via HTTP at /latest.jpg.

Quick start
1. Install dependencies in the bridge folder:
   cd bridge; npm install
2. Start the bridge (adjust COM port):
   SERIAL_PORT=COM3 BAUD_RATE=115200 npm start
3. In the app, go to Scene -> enable bridge and set the bridge URL to http://<PC_IP>:8090
4. Open the app's Scene screen and enable bridge to see frames.

Testing locally
- To simulate a camera, run:
   npm run simulate -- sample.jpg COM3
- This will write sample.jpg base64 to the serial port specified.

Notes
- If your camera speaks a different protocol (e.g., raw MJPEG), adapt server.js accordingly.
- For cross-machine usage, ensure your PC firewall allows incoming connections on the chosen port.

New endpoints (added):
- GET /status  — returns a small JSON health object: { ok, serialPort, baudRate, hasFrame }
- GET /ports   — returns JSON { ports: [...] } listing available serial ports on the host

You can query them like:

   curl http://localhost:8090/status
   curl http://localhost:8090/ports
