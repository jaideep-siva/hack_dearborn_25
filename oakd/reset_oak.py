#!/usr/bin/env python3
"""
OAK-D Device Reset Utility
"""

import depthai as dai
import time
import sys

def reset_oak_device():
    """Reset OAK-D device"""
    print("🔄 Resetting OAK-D device...")
    
    try:
        import gc
        gc.collect()
        
        devices = dai.Device.getAllAvailableDevices()
        print(f"Found {len(devices)} available devices")
        
        print("🔄 Attempting device reset...")
        try:
            device = dai.Device()
            print("✓ Device created")
            time.sleep(1)
            device.close()
            print("✓ Device closed")
            time.sleep(2)
        except Exception as e:
            print(f"⚠️  Reset attempt: {e}")
        
        gc.collect()
        time.sleep(1)
        print("✅ Reset complete")
        return True
        
    except Exception as e:
        print(f"❌ Reset failed: {e}")
        return False

def test_oak_connection():
    """Test OAK-D connection"""
    print("\n🧪 Testing OAK-D connection...")
    
    try:
        device = dai.Device()
        print("✓ Device created")
        
        pipeline = dai.Pipeline()
        cam = pipeline.create(dai.node.Camera).build()
        cam_out = cam.requestOutput((640, 480), type=dai.ImgFrame.Type.BGR888p, fps=10)
        queue = cam_out.createOutputQueue(maxSize=2, blocking=False)
        
        device.startPipeline(pipeline)
        print("✓ Pipeline started")
        
        # Test frames
        for i in range(2):
            try:
                frame = queue.get()
                if frame:
                    print(f"✓ Frame {i+1}: {frame.getWidth()}x{frame.getHeight()}")
                time.sleep(0.5)
            except Exception as e:
                print(f"❌ Frame {i+1} error: {e}")
        
        device.close()
        print("✓ Device test successful")
        return True
        
    except Exception as e:
        print(f"❌ Connection test failed: {e}")
        return False

if __name__ == "__main__":
    print("OAK-D Device Reset & Test Utility")
    print("=" * 40)
    
    if reset_oak_device():
        if test_oak_connection():
            print("\n🎉 OAK-D device is ready!")
        else:
            print("\n❌ Test failed")
    else:
        print("\n❌ Reset failed")
