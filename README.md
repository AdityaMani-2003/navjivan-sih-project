# Navjivan

> **National Winner — Smart India Hackathon 2025**  
> Secured 1st place nationwide among 10,000+ participating teams (Organized by Ministry of Education's Innovation Cell & AICTE, Government of India).

Navjivan is a full-stack mobile platform built to assist individuals in clinical smoking cessation and habit recovery. It combines validated clinical dependence questionnaires, real-time trigger geofencing, emergency craving de-escalation tools, community accountability, and AI-driven cessation recommendations.

**Repository:** [github.com/AdityaMani-2003/navjivan-sih-project](https://github.com/AdityaMani-2003/navjivan-sih-project)

---

## Architecture Overview

Navjivan is architected with a decoupled mobile-first client and a modular REST API backend:

```
┌─────────────────────────────────────────────────────────────┐
│                 React Native Mobile App (Expo)              │
│  - Dual-mode Onboarding (Smoker & Athletic Conditioning)    │
│  - SOS Emergency De-escalation (4-7-8 Breathing, Mini-games)│
│  - Background Geofencing & Push Notifications               │
│  - Community Feed, Squad Accountability & Milestone Charts  │
└──────────────────────────────┬──────────────────────────────┘
                               │ HTTPS / REST (JWT Auth)
┌──────────────────────────────▼──────────────────────────────┐
│                    Express.js Backend API                   │
│  - Deterministic Fagerstrom Nicotine Dependence Engine      │
│  - Geofencing Radius Verification & Craving Hotspot Service │
│  - Automated Streak Audits & Scheduled Push Cron Jobs       │
│  - Gemini AI Health Recommendation Layer                    │
└──────────────┬──────────────────────────────┬───────────────┘
               │ Mongoose ODM                 │ REST
┌──────────────▼─────────────┐ ┌──────────────▼───────────────┐
│       MongoDB Atlas        │ │       Google Gemini          │
│  - 15 Core Schemas         │ │  - Cessation Advice Agent    │
│  - Craving & Trigger Logs  │ │  - Personalized Daily Tips   │
│  - Geofence Hotspot Data   │ └──────────────────────────────┘
└────────────────────────────┘
```

---

## Core Systems & Implementation Details

### 1. Clinical Onboarding & Assessment
- **Fagerstrom Nicotine Dependence Test:** Evaluates morning smoking latency, hardest cigarette to give up, and daily consumption to compute a quantitative dependence score (Low: 1–2, Moderate: 3–4, High: 5–7, Severe: 8–10).
- **Personalized Quit Plan:** Calculates target quit dates, gradual reduction schedules, and daily nicotine reduction targets.

### 2. Emergency Craving Intervention (SOS Mode)
- **180-Second Craving Timer:** Research indicates acute nicotine cravings peak within 3–5 minutes. The SOS screen guides the user through this critical window.
- **4-7-8 Breathing Visualizer:** Interactive UI guiding 4 seconds inhale, 7 seconds hold, and 8 seconds exhale to stimulate the parasympathetic nervous system and lower heart rate.
- **Kinetic Distraction Games:** Bubble-bursting and focus-flow minigames to redirect motor attention away from smoking triggers.

### 3. Geofencing & Hotspot Alerts
- Uses `expo-location` background tracking to monitor user proximity to designated high-risk zones (e.g., specific kiosks, office smoking zones, or social venues).
- When a user enters a geofenced hotspot radius (<100m), a push notification is triggered offering proactive encouragement and alternative coping mechanisms.

### 4. Streak, Health & Financial Tracking
- **Financial Analytics:** Computes money saved based on cigarettes avoided, daily cost per pack, and cumulative abstinence duration.
- **Physiological Milestones:** Displays real-time progress against clinical recovery timelines (e.g., carbon monoxide normalization after 12h, taste/smell improvement after 48h, lung capacity recovery after 3 months).

### 5. Community & FitSquads
- Anonymous community feed with post creation, comment threads, and milestone celebration.
- Small accountability squads ("FitSquads") allowing peers to monitor collective progress and motivate members during relapse threats.

---

## Database Schemas (MongoDB / Mongoose)

The backend organizes domain data across 15 schemas:

| Model | File | Primary Responsibility |
| :--- | :--- | :--- |
| `User` | `User.js` | Auth credentials, profile metadata, role flags |
| `SmokingProfile` | `SmokingProfile.js` | Daily consumption, pack price, years smoking, quit date |
| `QuestionnaireResponse`| `QuestionnaireResponse.js`| Fagerstrom question responses and calculated score |
| `CravingLog` | `CravingLog.js` | Timestamp, trigger context, intensity (1–10), overcome flag |
| `CigaretteLog` | `CigaretteLog.js` | Relapse timestamps, mood, location tags |
| `GeoHotspot` | `GeoHotspot.js` | Coordinates (lat/lng), radius, hotspot name, trigger weight |
| `Progress` | `Progress.js` | Current streak, longest streak, total money saved |
| `FitSquad` | `FitSquad.js` | Group name, members, weekly targets, chat log reference |
| `Post` / `Comment` | `post.model.js` | Community social posts and threaded replies |
| `Reward` | `Reward.js` | Unlocked achievement badges and milestone trophies |

---

## API Route Directory

All endpoints are mounted under `/api/v1/`:

```
POST /api/v1/auth/register          # User registration & token generation
POST /api/v1/auth/login             # User authentication
GET  /api/v1/profile/me             # Fetch user and recovery profile
POST /api/v1/profile/questionnaire  # Submit Fagerstrom assessment
POST /api/v1/progress/craving-log   # Log an acute craving event
GET  /api/v1/progress/stats         # Smoke-free days, savings, health metrics
GET  /api/v1/geofencing/hotspots    # List registered trigger hotspots
POST /api/v1/geofencing/hotspots    # Add new high-risk location
GET  /api/v1/community/posts        # Paginated community feed
POST /api/v1/community/posts        # Publish community milestone
POST /api/v1/fitsquad/join          # Join peer accountability group
POST /api/v1/ai/chat                # Health cessation AI chat query
```

---

## Project Structure

```
navjivan-sih-project/
├── lastpuff-backend/
│   └── express-app/
│       ├── config/               # Database connection (connectDB.js)
│       ├── controllers/          # Business logic handlers (auth, progress, geofencing)
│       ├── middlewares/          # JWT auth middleware, error handlers, upload
│       ├── models/               # 15 Mongoose schemas
│       ├── routes/               # Modular Express router files
│       ├── services/             # Recommendation algorithms & Gemini integration
│       └── server.js             # Express application entry point
└── lastpuff-frontend/
    ├── app/                      # Expo Router screens
    │   ├── (tabs)/               # Bottom tab navigation (Home, Map, Stats, Profile)
    │   ├── games/                # Breathing visualizer & distraction games
    │   ├── onboarding/           # Clinical questionnaire flows
    │   ├── community/            # Community feed and discussion
    │   ├── chatbot.tsx           # AI health assistant screen
    │   └── sos.tsx               # Emergency craving intervention screen
    ├── components/               # Progress rings, cards, dock navigation
    ├── hooks/                    # Pedometer, location, and storage hooks
    └── services/                 # API client & offline request queues
```

---

## Getting Started

### 1. Prerequisites
- Node.js 18+
- MongoDB instance (Local or MongoDB Atlas)
- Expo CLI (`npm install -g expo-cli`) and Expo Go on your mobile device

### 2. Backend Setup
```bash
cd lastpuff-backend/express-app
npm install
```

Create `.env` in `lastpuff-backend/express-app/`:
```env
PORT=5000
MONGO_URI=mongodb+srv://<username>:<password>@cluster.mongodb.net/navjivan
JWT_SECRET=your_jwt_secret_key
GEMINI_API_KEY=your_gemini_api_key
```

Start the backend server:
```bash
npm run dev
```

### 3. Frontend Setup
```bash
cd ../../lastpuff-frontend
npm install
npx expo start
```
Scan the displayed QR code with the Expo Go app on your Android or iOS phone to run the mobile client.

---

## Hackathon Verification
- **Competition:** Smart India Hackathon (SIH) 2025
- **Category:** Software Edition
- **Organizers:** Ministry of Education & All India Council for Technical Education (AICTE)
- **Result:** **1st Rank Nationally** among 10,000+ participating teams across India.

---

## License
MIT
