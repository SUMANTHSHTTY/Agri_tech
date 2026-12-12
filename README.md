# AgriConnect AI

AgriConnect AI is an AI-powered agricultural web application designed to help small-scale farmers connect directly with buyers, detect crop diseases from leaf photos, receive fertilizer recommendations, compare crop prices, and chat in their preferred language (**English, Kannada, Hindi, and Telugu**).

## Tech Stack

- **Frontend:** React.js (Vite) + Standard CSS
- **Backend:** Python Flask REST API
- **Database, Auth & Storage:** Firebase (Authentication, Cloud Firestore, Storage)
- **AI Engine:** Google Gemini API (`google-genai`)
- **Deployment:** Vercel (Frontend) & Render (Backend)

## Planned Features

1. Farmer registration & login
2. Buyer registration & login
3. Farmer dashboard
4. Buyer dashboard
5. Agricultural product marketplace
6. Add & manage crop listings
7. AI crop disease detection (image upload)
8. AI fertilizer assistant
9. Multilingual AI chatbot (Kannada, English, Hindi, Telugu)
10. Direct farmer-buyer communication
11. Crop price comparison

## Project Structure

```text
agricoonect/
├── frontend/     # React.js application
├── backend/      # Python Flask API server
├── .gitignore    # Keeps secrets and build artifacts out of Git
└── README.md     # Project documentation
```

## Local Setup Instructions

### Prerequisites

- **Node.js** (v20+) and `npm`
- **Python** (v3.10+) and `pip`
- **Git**

### 1. Backend Setup (Flask)

```powershell
cd backend
py -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
# Add your GEMINI_API_KEY and Firebase credentials to .env
python app.py
```

The backend runs at `http://localhost:5000`. Check `http://localhost:5000/api/health`.

### 2. Frontend Setup (React)

```powershell
cd frontend
npm install
copy .env.example .env
# Add your Firebase web config and backend URL to .env
npm run dev
```

The frontend runs at `http://localhost:5173`.

## Security Notice

Never commit `.env` files or Firebase service account JSON keys to GitHub. Both are ignored in `.gitignore`.
