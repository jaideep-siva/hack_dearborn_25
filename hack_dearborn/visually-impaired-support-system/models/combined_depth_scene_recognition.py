from transformers import pipeline
from PIL import Image
import cv2
import numpy as np
import pyttsx3
import torch
from transformers import BlipProcessor, BlipForConditionalGeneration
import mediapipe as mp
import sys
import threading

class CombinedDepthSceneRecognition:
    def __init__(self):
        """
        Initialize the Depth Anything model pipeline, BLIP model, and audio engine.
        """
        # Depth estimation pipeline
        self.depth_pipe = pipeline(task="depth-estimation", model="depth-anything/Depth-Anything-V2-Small-hf")

        # Scene recognition pipeline
        self.device = "cuda" if torch.cuda.is_available() else "cpu"
        self.scene_processor = BlipProcessor.from_pretrained("Salesforce/blip-image-captioning-large", use_fast=True)
        self.scene_model = BlipForConditionalGeneration.from_pretrained(
            "Salesforce/blip-image-captioning-large", dtype=torch.float16
        ).to(self.device)

        # Audio engine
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

        depth = self.depth_pipe(image)["depth"]
        return np.array(depth)

    def recognize_scene(self, image):
        """
        Generate a description of the scene in the image.
        :param image: Input image (PIL Image or numpy array).
        :return: Scene description (string).
        """
        if isinstance(image, np.ndarray):
            # Convert numpy array (OpenCV image) to PIL Image
            image = Image.fromarray(cv2.cvtColor(image, cv2.COLOR_BGR2RGB))

        # Unconditional image captioning
        inputs = self.scene_processor(image, return_tensors="pt").to(self.device, torch.float16)
        out = self.scene_model.generate(**inputs)
        description = self.scene_processor.decode(out[0], skip_special_tokens=True)
        return description

    def provide_audio_feedback(self, depth_map, image):
        """
        Analyze the depth map, recognize the scene, and provide audio feedback for nearby objects.
        :param depth_map: Depth map (numpy array).
        :param image: Original image (numpy array).
        """
        # Define thresholds for distance (in meters, adjust as needed)
        near_threshold = 0.25  # Objects closer than 1 meter
        medium_threshold = 1.5  # Objects between 1 and 2.5 meters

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

        # If any object is detected, describe the scene asynchronously
        if messages:
            scene_thread = threading.Thread(target=self._describe_scene_and_speak, args=(messages, image))
            scene_thread.start()

    def _describe_scene_and_speak(self, messages, image):
        """
        Describe the scene and speak the messages.
        This function is run in a separate thread to improve performance.
        """
        scene_description = self.recognize_scene(image)
        messages.append(f"Scene: {scene_description}")

        for message in messages:
            self.audio_engine.say(message)
        self.audio_engine.runAndWait()

    def process_live_feed(self):
        """
        Process a live video feed from the webcam and estimate depth for each frame.
        """
        if len(sys.argv) < 2:
            print("Usage: python combined_depth_scene_recognition.py <camera_index>")
            return

        try:
            camera_index = int(sys.argv[1])
        except ValueError:
            print("Error: Camera index must be an integer.")
            return

        cap = cv2.VideoCapture(camera_index)  # Open the specified webcam
        if not cap.isOpened():
            print(f"Error: Unable to access the webcam at index {camera_index}.")
            return

        while True:
            ret, frame = cap.read()
            if not ret:
                print("Error: Unable to read frame from webcam.")
                break

            depth_map = self.estimate_depth(frame)

            # Provide audio feedback based on the depth map and scene recognition
            self.provide_audio_feedback(depth_map, frame)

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
    combined_estimator = CombinedDepthSceneRecognition()
    combined_estimator.process_live_feed()
