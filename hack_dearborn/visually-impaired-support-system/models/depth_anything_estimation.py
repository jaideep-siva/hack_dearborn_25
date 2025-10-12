from transformers import pipeline
from PIL import Image
import cv2
import numpy as np
import pyttsx3

class DepthAnythingEstimator:
    def __init__(self):
        """
        Initialize the Depth Anything model pipeline and audio engine.
        """
        self.pipe = pipeline(task="depth-estimation", model="depth-anything/Depth-Anything-V2-Small-hf")
        self.audio_engine = pyttsx3.init()
        self.audio_engine.setProperty('rate', 150)  # Set speech rate

    def estimate_depth(self, image):
        """
        Estimate depth from an input image.
        :param image: Input image (PIL Image or numpy array).
        :return: Depth map (numpy array).
        """
        if isinstance(image, np.ndarray):
            # Convert numpy array (OpenCV image) to PIL Image
            image = Image.fromarray(cv2.cvtColor(image, cv2.COLOR_BGR2RGB))

        depth = self.pipe(image)["depth"]
        return np.array(depth)

    def provide_audio_feedback(self, depth_map):
        """
        Analyze the depth map and provide audio feedback for nearby objects.
        :param depth_map: Depth map (numpy array).
        """
        # Define thresholds for distance (in meters, adjust as needed)
        near_threshold = 1.0  # Objects closer than 1 meter
        medium_threshold = 2.5  # Objects between 1 and 2.5 meters

        # Divide the depth map into regions (left, center, right)
        height, width = depth_map.shape
        left_region = depth_map[:, :width // 3]
        center_region = depth_map[:, width // 3: 2 * width // 3]
        right_region = depth_map[:, 2 * width // 3:]

        # Calculate the minimum depth in each region
        left_min = np.min(left_region)
        center_min = np.min(center_region)
        right_min = np.min(right_region)

        # Generate audio feedback based on the closest object in each region
        messages = []
        if left_min < near_threshold:
            messages.append("Object very close on the left.")
        elif left_min < medium_threshold:
            messages.append("Object detected on the left.")

        if center_min < near_threshold:
            messages.append("Object very close in the center.")
        elif center_min < medium_threshold:
            messages.append("Object detected in the center.")

        if right_min < near_threshold:
            messages.append("Object very close on the right.")
        elif right_min < medium_threshold:
            messages.append("Object detected on the right.")

        # Speak the messages
        for message in messages:
            self.audio_engine.say(message)
        self.audio_engine.runAndWait()

    def process_video(self, video_path):
        """
        Process a video stream and estimate depth for each frame.
        :param video_path: Path to the input video file.
        """
        cap = cv2.VideoCapture(video_path)
        if not cap.isOpened():
            print("Error: Unable to open video file.")
            return

        while True:
            ret, frame = cap.read()
            if not ret:
                break

            depth_map = self.estimate_depth(frame)

            # Display the depth map
            depth_map_normalized = cv2.normalize(depth_map, None, 0, 255, cv2.NORM_MINMAX)
            depth_map_colored = cv2.applyColorMap(depth_map_normalized.astype("uint8"), cv2.COLORMAP_JET)

            cv2.imshow("Depth Map", depth_map_colored)
            if cv2.waitKey(1) & 0xFF == ord('q'):
                break

        cap.release()
        cv2.destroyAllWindows()

    def process_live_feed(self):
        """
        Process a live video feed from the webcam and estimate depth for each frame.
        """
        cap = cv2.VideoCapture(1) # Open the default webcam
        if not cap.isOpened():
            print("Error: Unable to access the webcam.")
            return

        while True:
            ret, frame = cap.read()
            if not ret:
                print("Error: Unable to read frame from webcam.")
                break

            depth_map = self.estimate_depth(frame)

            # Provide audio feedback based on the depth map
            self.provide_audio_feedback(depth_map)

            # Display the depth map
            depth_map_normalized = cv2.normalize(depth_map, None, 0, 255, cv2.NORM_MINMAX)
            depth_map_colored = cv2.applyColorMap(depth_map_normalized.astype("uint8"), cv2.COLORMAP_JET)

            cv2.imshow("Live Depth Map", depth_map_colored)
            if cv2.waitKey(1) & 0xFF == ord('q'):
                break

        cap.release()
        cv2.destroyAllWindows()

# Example usage
if __name__ == "__main__":
    depth_estimator = DepthAnythingEstimator()
    depth_estimator.process_live_feed()