const SerialPortPackage = require('serialport');

(async () => {
  try {
    const ports = await SerialPortPackage.list();
    if (!ports || ports.length === 0) {
      console.log('No serial ports found.');
      return;
    }
    console.log('Available serial ports:');
    ports.forEach(p => {
      console.log(`${p.path} - ${p.manufacturer || ''} ${p.vendorId || ''}:${p.productId || ''}`);
    });
  } catch (e) {
    console.error('Error listing serial ports:', e);
  }
})();
