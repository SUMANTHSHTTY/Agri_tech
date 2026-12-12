import os
from dotenv import load_dotenv
from google import genai

# Load API key
load_dotenv()

api_key = os.getenv("GEMINI_API_KEY")

if not api_key:
    print("ERROR: API key not found!")
    exit()

# Connect to Gemini
client = genai.Client(api_key=api_key)

# Send test message
response = client.models.generate_content(
    model=os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite"),
    contents="Hello! Introduce yourself as an AI farming assistant for AgriConnect."
)

print("\nSUCCESS! GEMINI CONNECTED!")
print(response.text)