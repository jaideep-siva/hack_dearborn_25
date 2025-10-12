import cv2

def list_available_webcams():
    index = 0
    available_cameras = []
    while index < 10:  # Limit the search to the first 10 indices
        cap = cv2.VideoCapture(index, cv2.CAP_DSHOW)  # Use DirectShow backend for better compatibility
        if cap.isOpened():
            available_cameras.append(index)
        cap.release()
        index += 1
    return available_cameras

if __name__ == "__main__":
    cameras = list_available_webcams()
    if cameras:
        print(f"Available webcams: {cameras}")
    else:
        print("No webcams found.")