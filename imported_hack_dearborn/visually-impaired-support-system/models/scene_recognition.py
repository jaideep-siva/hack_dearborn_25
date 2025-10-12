import torch
from PIL import Image
from transformers import BlipProcessor, BlipForConditionalGeneration
import pyttsx3
import cv2
import numpy as np

class SceneRecognition:
    def __init__(self, device="cuda" if torch.cuda.is_available() else "cpu"):
        """
        Initialize the BLIP model for scene recognition and the audio engine.
        """
        self.device = device
        self.processor = BlipProcessor.from_pretrained("Salesforce/blip-image-captioning-large")
        self.model = BlipForConditionalGeneration.from_pretrained(
            "Salesforce/blip-image-captioning-large", torch_dtype=torch.float16
        ).to(self.device)
        self.audio_engine = pyttsx3.init()
        self.audio_engine.setProperty('rate', 150)  # Set speech rate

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
        inputs = self.processor(image, return_tensors="pt").to(self.device, torch.float16)
        out = self.model.generate(**inputs)
        description = self.processor.decode(out[0], skip_special_tokens=True)
        return description

    def provide_audio_feedback(self, description):
        """
        Provide audio feedback for the scene description.
        :param description: Scene description (string).
        """
        self.audio_engine.say(description)
        self.audio_engine.runAndWait()

    def process_live_feed(self):
        """
        Process a live video feed from the webcam and describe the scene in real-time.
        """
        cap = cv2.VideoCapture(0)  # Open the default webcam
        if not cap.isOpened():
            print("Error: Unable to access the webcam.")
            return

        while True:
            ret, frame = cap.read()
            if not ret:
                print("Error: Unable to read frame from webcam.")
                break

            # Recognize the scene in the current frame
            description = self.recognize_scene(frame)

            # Provide audio feedback
            self.provide_audio_feedback(description)

            # Display the current frame
            cv2.imshow("Live Scene Recognition", frame)
            if cv2.waitKey(1) & 0xFF == ord('q'):
                break

        cap.release()
        cv2.destroyAllWindows()

# Example usage
if __name__ == "__main__":
    scene_recognizer = SceneRecognition()
    scene_recognizer.process_live_feed()