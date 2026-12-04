# 📡 Navjivan × LastPuff REST API Specification (v1 Canonical)

Production specification for the **Navjivan × LastPuff** backend server (`http://localhost:5000/api/v1`).

---

## 🏛️ Standard Payload Envelope

All API endpoints strictly follow the canonical JSON envelope structure:

### Success Response
```json
{
  "success": true,
  "data": { ... },
  "meta": {
    "page": 1,
    "limit": 10,
    "total": 42
  }
}
```

### Error Response
```json
{
  "success": false,
  "error": {
    "code": "ERROR_CODE_STRING",
    "message": "Human readable error description",
    "details": []
  }
}
```

All authenticated endpoints require an `Authorization: Bearer <jwt_token>` header. Bearer tokens must be valid signed JWTs; unauthenticated or demo-tampered tokens return `401 UNAUTHORIZED`.

---

## 🔐 1. Authentication & Session (`/api/v1/auth`)

### `POST /api/v1/auth/signup`
Register a new account.
- **Body**:
  ```json
  {
    "name": "Arjun Sharma",
    "email": "arjun@example.com",
    "password": "Password123!",
    "userType": "smoker",
    "age": 28,
    "heightCm": 178,
    "weightKg": 72
  }
  ```
- **Returns**: `201 Created` with `{ user, token, refreshToken }`

### `POST /api/v1/auth/login`
Authenticate existing user.
- **Body**: `{ "email": "arjun@example.com", "password": "Password123!" }`
- **Returns**: `200 OK` with `{ user, token, refreshToken }`

### `POST /api/v1/auth/refresh-token`
Issue new access token using stored refresh token.
- **Body**: `{ "refreshToken": "jwt_refresh_token" }`
- **Returns**: `200 OK` with `{ token, refreshToken }`

### `PATCH /api/v1/auth/profile`
Update user profile and metrics.
- **Body**:
  ```json
  {
    "cigarettesPerDay": 8,
    "pricePerPack": 220,
    "onboardingComplete": true,
    "emergencyContact": { "name": "Deepa", "phone": "+919876543210" }
  }
  ```
- **Returns**: `200 OK` with updated `user`

---

## 👤 2. Profile (`/api/v1/profile`)

### `GET /api/v1/profile`
Get active user's complete profile with calculated recovery metrics.
- **Headers**: `Authorization: Bearer <token>`
- **Returns**:
  ```json
  {
    "success": true,
    "data": {
      "_id": "...",
      "name": "Arjun Sharma",
      "userType": "smoker",
      "onboardingComplete": true,
      "daysSmokeFree": 4,
      "moneySaved": 352,
      "cigsAvoided": 32,
      "hoursLifeGained": 5.8
    }
  }
  ```

---

## 📋 3. Questionnaire & Recommendations (`/api/v1/questionnaire`, `/api/v1/recommendation`)

### `POST /api/v1/questionnaire/submit`
Submit user intake assessment answers.
- **Body**: `{ "userType": "smoker", "rawAnswers": { ... } }`

### `GET /api/v1/recommendation`
Retrieve clinical quit strategy recommendation.
- **Returns**: Recommended plan type (`cold_turkey`, `gradual`, `nicotine_replacement`) with clinical explanation.

---

## 📈 4. Progress, Cravings & SOS (`/api/v1/progress`)

### `GET /api/v1/progress/summary`
Get daily check-in summary, streak status, and recovery biometrics.

### `POST /api/v1/progress/craving`
Log craving occurrence or emergency SOS event.
- **Body**:
  ```json
  {
    "triggerType": "stress",
    "intensity": 7,
    "resisted": true,
    "interventionUsed": "breathing_478"
  }
  ```
- **Returns**: Automatically increments user cravings count and awards +50 XP on resisted.

### `POST /api/v1/progress/mood`
Record emotional mindset state.
- **Body**: `{ "mood": "great", "note": "Finished full day with zero urge." }`

---

## 🚶 5. Steps & Padyatra Heritage Trail (`/api/v1/steps`)

### `POST /api/v1/steps/sync`
Sync step count deltas. Accumulates multiple syncs throughout the day without overwriting.
- **Body**: `{ "steps": 2500, "distanceKm": 2.0, "caloriesBurned": 100 }`
- **Returns**: Cumulative daily steps and active Padyatra route advancement.

### `GET /api/v1/steps/padyatra?route=dandi_march`
Get authoritative Padyatra route configuration, distance walked, milestone progress, and unlocked heritage landmarks.

---

## 🥗 6. Nutrition Tracker (`/api/v1/nutrition`)

### `POST /api/v1/nutrition/meals`
Log a meal with macro breakdown.
- **Body**:
  ```json
  {
    "name": "Paneer Bhurji & Multigrain Roti",
    "calories": 420,
    "protein": 24,
    "carbs": 38,
    "fats": 16,
    "mealType": "lunch"
  }
  ```

### `GET /api/v1/nutrition/summary?range=7d`
Get 7-day average calorie and macronutrient intake summary.

---

## 🏆 7. Rewards & Gamification (`/api/v1/rewards`)

### `GET /api/v1/rewards/xp`
Get user XP, level, title, and XP required for next level.

### `POST /api/v1/rewards/earn-xp`
Award server-authoritative XP based on verified actions.
- **Body**: `{ "action": "craving_resisted" }`
- **Enforced Actions**: `task_completed` (+25), `daily_checkin` (+25), `craving_resisted` (+50), `breathing_session` (+20), `game_completed` (+15), `meal_logged` (+10), `post_created` (+10).

### `GET /api/v1/rewards/store`
Get available Swadeshi wellness partner coupons and cosmetic items.

### `POST /api/v1/rewards/redeem`
Redeem store voucher with XP. Decrements XP atomically with `$gte` guard.
- **Body**: `{ "itemId": "khadi_coupon" }`

---

## 👥 8. Community & Social (`/api/v1/community`)

### `GET /api/v1/community/posts?page=1&limit=10`
Get public community feed with pagination.

### `POST /api/v1/community/posts` (Multipart)
Create public feed post with optional up to 4 images.

### `POST /api/v1/community/posts/:id/like`
Toggle like on post.

### `POST /api/v1/community/posts/:id/comments`
Add comment to community post.

### `POST /api/v1/community/posts/:id/report`
Report offensive or triggering content for moderator review.

---

## 📍 9. Geofencing (`/api/v1/geofencing`)

### `GET /api/v1/geofencing/hotspots?lat=28.6139&lng=77.2090&radius=5000`
Fetch nearby tobacco vending trigger zones. Requires Bearer authentication.

### `POST /api/v1/geofencing/hotspots`
Register a user-defined smoking trigger zone.
- **Body**: `{ "name": "Office Chai Stall", "latitude": 28.6139, "longitude": 77.2090, "radius": 150 }`

---

## 🤖 10. AI Services & Multi-Modal Vision (`/api/v1/ai`, `/api/v1/chat`)

### `POST /api/v1/ai/analyze-meal`
Analyze meal photo (base64) or text description using Gemini.
- **Failure Contract**: Returns `503 AI_UNAVAILABLE` on missing API key or failure. Zero fake mock numbers.

### `POST /api/v1/ai/disease-risk`
Calculates clinical deterministic disease risks based on pack-years actuarial tables, enhanced by Gemini insights when available.

### `POST /api/v1/chat/message`
Chat with the Navjivan RAG wellness companion.
- **Body**: `{ "content": "I feel an intense craving after lunch.", "sessionId": "default" }`
