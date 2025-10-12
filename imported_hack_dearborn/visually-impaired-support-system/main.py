import cv2
import time
import argparse
from utils.camera import Camera
from utils.audio_output import AudioOutput
from models.obstacle_detection import ObstacleDetector as ObstacleDetectorV1
from models.obstacle_detection_v2 import ObstacleDetector as ObstacleDetectorV2
from models.obstacle_detection_v3 import ObstacleDetector as ObstacleDetectorV3
from models.obstacle_detection_v4 import ObstacleDetector as ObstacleDetectorV4
from models.text_recognition import TextRecognizer as TextRecognizerV1
from models.text_recognition_v2 import TextRecognizer as TextRecognizerV2

def main():
    parser = argparse.ArgumentParser(description="Visually Impaired Support System")
    parser.add_argument('--obstacle_model', type=str, default='v4', choices=['v1', 'v2', 'v3', 'v4'],
                        help='Version of the obstacle detection model to use (v1, v2, v3, or v4)')
    parser.add_argument('--text_model', type=str, default='v2', choices=['v1', 'v2'],
                        help='Version of the text recognition model to use (v1 or v2)')
    parser.add_argument('--features', nargs='+', default=['obstacle', 'text', 'audio'], 
                        help='Specify which features to run: obstacle, text, audio')
    
    args = parser.parse_args()

    run_obstacle_detection = 'obstacle' in args.features
    run_text_recognition = 'text' in args.features
    enable_audio = 'audio' in args.features

    try:
        camera = Camera()
        
        audio = AudioOutput() if enable_audio else None

        # --- Model Selection ---
        obstacle_detector = None
        if run_obstacle_detection:
            if args.obstacle_model == 'v1':
                obstacle_detector = ObstacleDetectorV1()
            elif args.obstacle_model == 'v2':
                obstacle_detector = ObstacleDetectorV2()
            elif args.obstacle_model == 'v3':
                obstacle_detector = ObstacleDetectorV3()
            else: # v4
                obstacle_detector = ObstacleDetectorV4()

        text_recognizer = None
        if run_text_recognition:
            text_recognizer = TextRecognizerV2() if args.text_model == 'v2' else TextRecognizerV1()

        # --- State and Timing Variables ---
        obstacle_persistence = {loc: {'first_seen': 0, 'warning_given': False} for loc in ['left', 'center', 'right']}
        persistence_duration = 2  # seconds
        
        # Optimize by alternating between models each frame
        process_obstacle_this_frame = True

        while True:
            frame = camera.get_frame()
            if frame is None:
                break

            # --- Obstacle Detection ---
            if run_obstacle_detection and obstacle_detector and process_obstacle_this_frame:
                
                if args.obstacle_model in ['v3', 'v4']:
                    depth_map, raw_depth = obstacle_detector.get_depth_map(frame)
                    detected_obstacles = obstacle_detector.get_obstacle_location_and_distance(depth_map, raw_depth)
                    
                    warnings_to_give = []
                    
                    # This logic is for v3/v4 which returns a list of dicts
                    current_locations = {obs['location'] for obs in detected_obstacles}

                    for loc in obstacle_persistence:
                        if loc in current_locations:
                            if obstacle_persistence[loc]['first_seen'] == 0:
                                obstacle_persistence[loc]['first_seen'] = time.time()
                            else:
                                if (time.time() - obstacle_persistence[loc]['first_seen'] > persistence_duration 
                                    and not obstacle_persistence[loc]['warning_given']):
                                    
                                    # Find the specific obstacle to get its distance
                                    for obs in detected_obstacles:
                                        if obs['location'] == loc:
                                            warnings_to_give.append(f"There is an object {obs['distance']} to your {loc}")
                                            obstacle_persistence[loc]['warning_given'] = True
                                            break
                        else:
                            obstacle_persistence[loc]['first_seen'] = 0
                            obstacle_persistence[loc]['warning_given'] = False
                    
                    if warnings_to_give and audio:
                        # Speak each new warning
                        for warning in warnings_to_give:
                            print(warning)
                            audio.speak(warning)

                else: # v1/v2 logic
                    depth_map = obstacle_detector.get_depth_map(frame)
                    depth_threshold = 80 if args.obstacle_model == 'v2' else 50
                    obstacle_locations = obstacle_detector.get_obstacle_location(depth_map, depth_threshold=depth_threshold)
                    # ... (v1/v2 warning logic can be placed here if needed) ...


                cv2.imshow('Depth Map', depth_map)

            # --- Text Recognition ---
            if run_text_recognition and text_recognizer and not process_obstacle_this_frame:
                recognized_text = text_recognizer.recognize_text(frame)
                if recognized_text and audio:
                    if len(recognized_text) > 2:
                        announcement = f"Detected text: {recognized_text}"
                        print(announcement)
                        audio.speak(announcement)

            # Display the original frame
            cv2.imshow('Live Feed', frame)

            process_obstacle_this_frame = not process_obstacle_this_frame

            if cv2.waitKey(1) & 0xFF == ord('q'):
                break
    
    finally:
        print("Releasing resources.")
        camera.release()
        cv2.destroyAllWindows()

if __name__ == "__main__":
    main()
