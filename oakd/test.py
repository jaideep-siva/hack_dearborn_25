#!/usr/bin/env python3
"""
YOLO Object Detection and Tracking with OAK-D LR Camera
Uses ultralytics YOLO v99.99 for object detection and tracking
"""

import cv2
import numpy as np
import time
import colorsys
import threading
import queue as _queue

# Optional TTS dependency (pyttsx3). If unavailable TTS is disabled but program continues.
try:
    import pyttsx3
except Exception:
    pyttsx3 = None

from pathlib import Path
import argparse
import sys

try:
    from ultralytics import YOLO
    print("✓ Ultralytics YOLO imported successfully")
except ImportError:
    print("❌ Error: ultralytics not found. Please install with: pip install ultralytics")
    sys.exit(1)

try:
    import depthai as dai
    print("✓ DepthAI imported successfully")
    USE_DEPTHAI = True
except ImportError:
    print("⚠️  Warning: depthai not found. Falling back to OpenCV camera access")
    USE_DEPTHAI = False


class YOLOTracker:
    def __init__(self, model_path="yolov8n.pt", conf_threshold=0.25, iou_threshold=0.5):
        """
        Initialize YOLO tracker with enhanced stability
        
        Args:
            model_path (str): Path to YOLO model file
            conf_threshold (float): Confidence threshold for detections (lowered for better tracking)
            iou_threshold (float): IoU threshold for NMS (lowered for better overlap handling)
        """
        self.conf_threshold = conf_threshold
        self.iou_threshold = iou_threshold
        
        # Load YOLO model
        print(f"Loading YOLO model: {model_path}")
        self.model = YOLO(model_path)
        print("✓ YOLO model loaded successfully")
        
        # Enhanced tracking variables
        self.track_history = {}
        self.track_colors = {}
        self.track_confidence_history = {}
        self.track_last_seen = {}
        self.track_age = {}  # Track how long each ID has been active
        self.next_color_id = 0

        # Store last known class and bbox size per track (for TTS / decisions)
        self.track_class = {}
        self.track_bbox = {}
        
        # Generate more distinct colors for tracking
        self.colors = self._generate_distinct_colors(200)
        
        # Tracking stability parameters
        self.min_track_length = 3  # Reduced minimum track length for faster display
        self.max_track_length = 30  # Reduced for better performance
        self.confidence_smoothing = 0.5  # Increased smoothing factor
        self.track_timeout = 1.5  # Seconds before removing lost tracks
        self.min_confidence = 0.3  # Minimum confidence to start tracking
        
    def _generate_distinct_colors(self, num_colors):
        """Generate visually distinct colors for tracking"""
        colors = []
        for i in range(num_colors):
            hue = (i * 137.508) % 360  # Golden angle for better distribution
            sat = 90 + (i % 3) * 10    # Vary saturation slightly
            val = 90 + (i % 2) * 10    # Vary value slightly
            
            # Convert HSV to RGB
            r, g, b = colorsys.hsv_to_rgb(hue/360, sat/100, val/100)
            # Ensure values are within valid range
            b_val = max(0, min(255, int(b*255)))
            g_val = max(0, min(255, int(g*255)))
            r_val = max(0, min(255, int(r*255)))
            colors.append([b_val, g_val, r_val])  # BGR format for OpenCV
        return np.array(colors, dtype=np.uint8)
    
    def _smooth_confidence(self, track_id, current_conf):
        """Apply exponential smoothing to confidence values"""
        if track_id not in self.track_confidence_history:
            self.track_confidence_history[track_id] = current_conf
        else:
            prev_conf = self.track_confidence_history[track_id]
            smoothed = (1 - self.confidence_smoothing) * prev_conf + self.confidence_smoothing * current_conf
            self.track_confidence_history[track_id] = smoothed
        return self.track_confidence_history[track_id]
    
    def _is_stable_track(self, track_id):
        """Check if a track is stable enough to display"""
        if track_id not in self.track_history:
            return False
        
        # Check track age and length
        track_length = len(self.track_history[track_id])
        if track_length < self.min_track_length:
            return False
        
        # Check confidence stability
        if track_id in self.track_confidence_history:
            return self.track_confidence_history[track_id] >= self.min_confidence
        
        return True
        
    def process_frame(self, frame):
        """
        Process a single frame for object detection and tracking
        
        Args:
            frame: Input frame from camera
            
        Returns:
            Annotated frame with detections and tracks
        """
        # Flip frame 180 degrees for upside-down mounted camera
        frame = cv2.flip(frame, -1)  # -1 flips both horizontally and vertically (180 degrees)
        
        # Run YOLO inference with tracking using enhanced settings
        results = self.model.track(
            frame,
            conf=self.conf_threshold,
            iou=self.iou_threshold,
            persist=True,
            tracker="bytetrack.yaml",  # Use standard ByteTrack config
            max_det=100,  # Maximum detections per image
            agnostic_nms=False,  # Class-agnostic NMS
            classes=None,  # Filter by class (None = all classes)
            show_conf=True,
            show_labels=True,
            show_boxes=True
        )
        
        # Annotate frame
        annotated_frame = results[0].plot()
        
        # Add custom tracking visualization with enhanced stability
        if results[0].boxes is not None and results[0].boxes.id is not None:
            boxes = results[0].boxes.xywh.cpu()
            track_ids = results[0].boxes.id.int().cpu().tolist()
            confidences = results[0].boxes.conf.float().cpu().tolist()
            classes = results[0].boxes.cls.int().cpu().tolist()
            
            # Update tracking information
            current_frame_time = time.time()
            
            # Draw tracking trails with enhanced visualization
            for box, track_id, conf, cls in zip(boxes, track_ids, confidences, classes):
                x, y, w, h = box
                center = (int(x), int(y))
                
                # Update last seen time for this track
                self.track_last_seen[track_id] = current_frame_time
                
                # Apply confidence smoothing
                smoothed_conf = self._smooth_confidence(track_id, conf)
                
                # Store track history
                if track_id not in self.track_history:
                    self.track_history[track_id] = []
                    # Assign consistent color for this track
                    self.track_colors[track_id] = self.colors[track_id % len(self.colors)]
                    
                self.track_history[track_id].append(center)

                # store last-seen class and bbox for decision making / TTS
                try:
                    self.track_class[track_id] = int(cls)
                except Exception:
                    self.track_class[track_id] = int(cls) if cls is not None else -1
                try:
                    self.track_bbox[track_id] = (int(w), int(h))
                except Exception:
                    self.track_bbox[track_id] = (0, 0)
                
                # Keep only recent history based on max_track_length
                if len(self.track_history[track_id]) > self.max_track_length:
                    self.track_history[track_id].pop(0)
                
                # Only draw trails for established tracks
                if self._is_stable_track(track_id):
                    # Get consistent color for this track
                    color = self.track_colors[track_id].tolist()
                    
                    # Draw track trail with varying thickness based on confidence
                    points = np.array(self.track_history[track_id], dtype=np.int32)
                    if len(points) > 1:
                        # Draw trail with gradient effect (newer points thicker)
                        for i in range(1, len(points)):
                            thickness = max(1, int(3 * (i / len(points))))
                            alpha = 0.3 + 0.7 * (i / len(points))  # Fade effect
                            
                            # Create faded color
                            fade_color = [int(c * alpha) for c in color]
                            cv2.line(annotated_frame, tuple(points[i-1]), tuple(points[i]), 
                                   fade_color, thickness)
                    
                    # Draw center point with confidence-based size
                    radius = max(2, int(5 * smoothed_conf))
                    cv2.circle(annotated_frame, center, radius, color, -1)
                    
                    # Add track ID label near the detection
                    label_pos = (center[0] + 10, center[1] - 10)
                    cv2.putText(annotated_frame, f"ID:{track_id}", label_pos,
                               cv2.FONT_HERSHEY_SIMPLEX, 0.5, color, 2)
                    
                    # Add confidence indicator
                    conf_text = f"{smoothed_conf:.2f}"
                    conf_pos = (center[0] + 10, center[1] + 10)
                    cv2.putText(annotated_frame, conf_text, conf_pos,
                               cv2.FONT_HERSHEY_SIMPLEX, 0.4, color, 1)
            
            # Clean up old tracks that haven't been seen recently
            tracks_to_remove = []
            for track_id, last_seen in self.track_last_seen.items():
                if current_frame_time - last_seen > 2.0:  # Remove tracks not seen for 2 seconds
                    tracks_to_remove.append(track_id)
            
            for track_id in tracks_to_remove:
                if track_id in self.track_history:
                    del self.track_history[track_id]
                if track_id in self.track_colors:
                    del self.track_colors[track_id]
                if track_id in self.track_confidence_history:
                    del self.track_confidence_history[track_id]
                if track_id in self.track_last_seen:
                    del self.track_last_seen[track_id]
        
        return annotated_frame

    def get_stable_detections(self):
        """
        Return a list of stable detections suitable for announcements:
        Each entry: {id, class_id, class_name, confidence, center, bbox_size, bbox_w, bbox_h, last_seen}
        """
        detections = []
        for track_id, history in self.track_history.items():
            if not self._is_stable_track(track_id):
                continue
            last_seen = self.track_last_seen.get(track_id, 0)
            center = history[-1]
            conf = float(self.track_confidence_history.get(track_id, 0.0))
            cls_id = int(self.track_class.get(track_id, -1))
            bbox_w, bbox_h = self.track_bbox.get(track_id, (0, 0))

            class_name = None
            try:
                class_name = self.model.names[cls_id] if hasattr(self.model, "names") else str(cls_id)
            except Exception:
                class_name = str(cls_id)

            detections.append({
                "id": int(track_id),
                "class_id": cls_id,
                "class_name": class_name,
                "confidence": conf,
                "center": (int(center[0]), int(center[1])),
                "bbox_size": int(bbox_w * bbox_h),
                "bbox_w": int(bbox_w),
                "bbox_h": int(bbox_h),
                "last_seen": last_seen
            })
        return detections


class OAKDCamera:
    def __init__(self, width=1280, height=720, fps=30):
        """
        Initialize OAK-D LR camera using DepthAI
        """
        self.width = width
        self.height = height
        self.fps = fps
        
        print(f"✓ OAK-D camera configured: {width}x{height} @ {fps}fps")
        
    def start(self):
        """Start the camera using the simplified pipeline approach"""
        try:
            print("🔄 Creating OAK-D pipeline...")
            
            # Create pipeline using the context manager approach like the working example
            self.pipeline = dai.Pipeline()
            
            # Create camera node
            self.cam = self.pipeline.create(dai.node.Camera).build()
            
            # Request output
            self.cam_out = self.cam.requestOutput((self.width, self.height), 
                                                type=dai.ImgFrame.Type.BGR888p, 
                                                fps=self.fps)
            
            # Create output queue
            self.queue = self.cam_out.createOutputQueue(maxSize=4, blocking=False)
            
            # Start the pipeline directly
            print("🔄 Starting pipeline...")
            self.pipeline.start()
            print("✓ OAK-D camera started successfully")
            
        except Exception as e:
            print(f"❌ Failed to start OAK-D camera: {e}")
            raise
        
    def get_frame(self):
        """Get a frame from the camera"""
        try:
            img_frame = self.queue.get()
            if img_frame is not None:
                frame = img_frame.getCvFrame()
                return frame
            return None
        except Exception as e:
            print(f"❌ Error getting frame: {e}")
            return None
        
    def stop(self):
        """Stop the camera"""
        try:
            if hasattr(self, 'pipeline'):
                # The pipeline context manager handles cleanup automatically
                pass
            print("✓ OAK-D camera stopped")
        except Exception as e:
            print(f"⚠️  Error stopping camera: {e}")


def setup_opencv_camera(camera_id=0, width=1280, height=720, fps=30):
    """
    Setup OpenCV camera as fallback
    
    Args:
        camera_id (int): Camera device ID
        width (int): Frame width
        height (int): Frame height
        fps (int): Frames per second
        
    Returns:
        cv2.VideoCapture object
    """
    cap = cv2.VideoCapture(camera_id)
    cap.set(cv2.CAP_PROP_FRAME_WIDTH, width)
    cap.set(cv2.CAP_PROP_FRAME_HEIGHT, height)
    cap.set(cv2.CAP_PROP_FPS, fps)
    
    if not cap.isOpened():
        raise RuntimeError(f"Cannot open camera {camera_id}")
    
    print(f"✓ OpenCV camera {camera_id} configured: {width}x{height} @ {fps}fps")
    return cap


def release_devices():
    """Release any stuck DepthAI devices"""
    try:
        devices = dai.Device.getAllAvailableDevices()
        print(f"Found {len(devices)} available DepthAI device(s)")
        for i, device_info in enumerate(devices):
            print(f"  Device {i}: {device_info.getMxId()}")
        print("🔄 Attempting to release any stuck devices...")
        # This helps release any devices that might be stuck
        import gc
        gc.collect()
    except Exception as e:
        print(f"Warning: Could not check device status: {e}")


class TTSManager:
    """
    Simple non-blocking TTS manager using pyttsx3.
    Rate-limits announcements per object id.
    """
    def __init__(self, min_interval=1.0):
        self.enabled = pyttsx3 is not None
        self.min_interval = min_interval
        self._q = _queue.Queue()
        self._last_spoken = {}  # id -> timestamp
        if self.enabled:
            try:
                self._engine = pyttsx3.init()
                self._thread = threading.Thread(target=self._worker, daemon=True)
                self._thread.start()
            except Exception as e:
                print(f"⚠️  TTS init error: {e}")
                self.enabled = False
        else:
            print("⚠️  pyttsx3 not available; TTS disabled")

    def _worker(self):
        while True:
            text, obj_key = self._q.get()
            try:
                self._engine.say(text)
                self._engine.runAndWait()
                if obj_key is not None:
                    self._last_spoken[obj_key] = time.time()
            except Exception as e:
                print(f"⚠️  TTS error: {e}")

    def speak(self, text, obj_id=None, force=False):
        """Queue text for speaking. obj_id used for per-object rate limiting."""
        if not self.enabled:
            return
        now = time.time()
        key = obj_id if obj_id is not None else "global"
        last = self._last_spoken.get(key, 0)
        if not force and (now - last) < self.min_interval:
            return
        try:
            self._q.put((text, key))
        except Exception:
            pass


def main():
    parser = argparse.ArgumentParser(description="YOLO Object Detection and Tracking with OAK-D LR")
    parser.add_argument("--model", default="yolov8n.pt", help="YOLO model path")
    parser.add_argument("--conf", type=float, default=0.25, help="Confidence threshold")
    parser.add_argument("--iou", type=float, default=0.5, help="IoU threshold")
    parser.add_argument("--camera-id", type=int, default=0, help="OpenCV camera ID")
    parser.add_argument("--use-opencv", action="store_true", help="Force use OpenCV camera instead of OAK-D")
    parser.add_argument("--width", type=int, default=1280, help="Frame width")
    parser.add_argument("--height", type=int, default=720, help="Frame height")
    parser.add_argument("--fps", type=int, default=30, help="Frames per second")
    parser.add_argument("--save-video", help="Save output video to file")

    args = parser.parse_args()
    
    print("🚀 Starting YOLO Object Detection and Tracking")
    print(f"Model: {args.model}")
    print(f"Confidence: {args.conf}")
    print(f"IoU: {args.iou}")
    
    # Initialize YOLO tracker
    try:
        tracker = YOLOTracker(args.model, args.conf, args.iou)
    except Exception as e:
        print(f"❌ Error loading YOLO model: {e}")
        return

    # create TTS manager (will be a no-op if pyttsx3 not installed)
    tts = TTSManager(min_interval=1.0)
    
    # Initialize camera
    camera = None
    cap = None
    
    try:
        if USE_DEPTHAI and not args.use_opencv:
            print("Using OAK-D camera with DepthAI")
            # Try to release any stuck devices first
            release_devices()
            camera = OAKDCamera(args.width, args.height, args.fps)
            camera.start()
        else:
            if args.use_opencv:
                print("Using OpenCV camera (forced)")
            else:
                print("Using OpenCV camera (fallback)")
            cap = setup_opencv_camera(args.camera_id, args.width, args.height, args.fps)
    except Exception as e:
        print(f"❌ Error initializing camera: {e}")
        if "DEVICE_ALREADY_IN_USE" in str(e) or "already in use" in str(e).lower():
            print("\n🔧 Device is already in use. Trying OpenCV fallback...")
            try:
                cap = setup_opencv_camera(args.camera_id, args.width, args.height, args.fps)
                print("✓ Successfully switched to OpenCV camera")
            except Exception as fallback_error:
                print(f"❌ OpenCV fallback also failed: {fallback_error}")
                return
        else:
            return
    
    # Setup video writer if saving
    writer = None
    if args.save_video:
        fourcc = cv2.VideoWriter_fourcc(*'mp4v')
        writer = cv2.VideoWriter(args.save_video, fourcc, args.fps, (args.width, args.height))
        print(f"✓ Video will be saved to: {args.save_video}")
    
    # Main processing loop
    print("\n🎥 Starting live video processing...")
    print("🎮 Controls:")
    print("   'q' or ESC - Quit")
    print("   's' - Save current frame")
    print("   'r' - Reset tracking history") 
    print("   'p' - Pause/Resume")
    print("\n📺 Live camera feed will open in a new window...")
    
    frame_count = 0
    start_time = time.time()
    
    try:
        while True:
            # Get frame
            if camera:
                frame = camera.get_frame()
            elif cap:
                ret, frame = cap.read()
                if not ret:
                    print("❌ Failed to read frame from camera")
                    break
            else:
                break
            
            if frame is None:
                continue
            
            # Process frame
            processed_frame = tracker.process_frame(frame)

            # ANNOUNCEMENT LOGIC: pick the most relevant stable detection and speak
            try:
                detections = tracker.get_stable_detections()
                if detections:
                    # choose the most relevant by confidence then bbox_size
                    best = max(detections, key=lambda d: (d["confidence"], d["bbox_size"]))
                    cx = best["center"][0]
                    # coarse position (left/center/right)
                    if cx < args.width / 3:
                        pos = "left"
                    elif cx > 2 * args.width / 3:
                        pos = "right"
                    else:
                        pos = "center"
                    name = best.get("class_name", str(best.get("class_id")))
                    msg = f"{name} on your {pos}"
                    tts.speak(msg, obj_id=best["id"]) 
            except Exception as e:
                print(f"⚠️  TTS announce error: {e}")
            
            # Calculate FPS
            frame_count += 1
            if frame_count % 30 == 0:
                elapsed = time.time() - start_time
                fps = frame_count / elapsed
                print(f"FPS: {fps:.1f}")
            
            # Add FPS text to frame
            elapsed = time.time() - start_time
            current_fps = frame_count / elapsed if elapsed > 0 else 0
            cv2.putText(processed_frame, f"FPS: {current_fps:.1f}", 
                       (10, 30), cv2.FONT_HERSHEY_SIMPLEX, 1, (0, 255, 0), 2)
            
            # Save video frame
            if writer:
                writer.write(processed_frame)
            
            # Display live camera feed
            try:
                cv2.imshow("YOLO Object Detection and Tracking - OAK-D LR", processed_frame)
                
                # Handle key presses
                key = cv2.waitKey(1) & 0xFF
                
                if key == ord('q') or key == 27:  # 'q' or ESC
                    print("🔄 Quitting...")
                    break
                elif key == ord('s'):
                    filename = f"frame_{frame_count:06d}.jpg"
                    cv2.imwrite(filename, processed_frame)
                    print(f"📷 Saved frame: {filename}")
                elif key == ord('r'):
                    # Reset tracking
                    tracker.track_history = {}
                    print("🔄 Reset tracking history")
                elif key == ord('p'):
                    # Pause/unpause
                    print("⏸️  Paused - Press any key to continue...")
                    cv2.waitKey(0)
                    
            except cv2.error as e:
                print(f"⚠️  OpenCV GUI error: {e}")
                print("🔄 Continuing without display...")
                # Save frame instead of displaying
                if frame_count % 30 == 0:
                    filename = f"detection_{frame_count:06d}.jpg"
                    cv2.imwrite(filename, processed_frame)
                    print(f"📷 Saved detection frame: {filename}")
                
                # Simple exit condition without GUI
                if frame_count > 1000:  # Stop after reasonable number of frames
                    print("🔄 Stopping after 1000 frames...")
                    break
            
    except KeyboardInterrupt:
        print("\n⏹️  Interrupted by user")
    except Exception as e:
        print(f"❌ Error during processing: {e}")
    finally:
        # Cleanup
        print("\n🧹 Cleaning up...")
        
        if camera:
            camera.stop()
        if cap:
            cap.release()
        if writer:
            writer.release()
        cv2.destroyAllWindows()
        
        print("✅ Done!")


if __name__ == "__main__":
    main()