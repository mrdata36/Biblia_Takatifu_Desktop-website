# Deploying Biblia Takatifu Desktop on Firebase

## 1. Prerequisites
- Install Firebase CLI: `npm install -g firebase-tools`
- Login: `firebase login`
- Select your own Firebase project ID: `firebase use biblia-takatifu-desktop`
- Your Firebase web app config is already saved in `firebase-applet-config.json` (or override with `VITE_FIREBASE_*` keys in `.env`).

## 2. Enable Email/Password Admin Sign-In
1. Open the Firebase Console → **Authentication** → **Sign-in method**.
2. Enable **Email/Password** (Google Sign-In is already active).
3. Under **Users**, add your admin account (or sign in with `tsengerema03@gmail.com`).
4. To grant additional admins, create a document in Firestore collection `admins` whose **Document ID** is that user's Firebase Auth UID (`{ email, createdAt }`).

## 3. Configure Ed25519 Signing Key for Cloud Functions (Recommended)
Store your private key as a Cloud Functions secret so offline signatures persist across cold starts:
```bash
firebase functions:secrets:set ED25519_PRIVATE_KEY
```

## 4. Install Cloud Functions Dependencies
```bash
npm --prefix functions install
npm --prefix functions run build
```

## 5. Build Frontend & Deploy Everything
```bash
npm run build
firebase deploy
```
This deploys:
- **Firebase Hosting** (`dist/` with SPA fallback and `/api/**` rewrite to Cloud Functions)
- **Cloud Firestore Rules** (`firestore.rules`)
- **Firebase Storage Rules** (`storage.rules`)
- **Cloud Functions** (`functions/` HTTPS endpoint `api`)

## 6. First-Time Admin Setup Inside the App
1. Visit `/admin` and sign in.
2. Open **Mipangilio (Settings)** and fill in your M-Pesa, Mixx by Yas, Airtel Money, Lipa Namba, WhatsApp, Support Phone, and Support Email.
3. Click **Hifadhi Mipangilio** — `/buy`, `/order`, and the Footer update live immediately without editing code or `.env`.
4. Open **Matoleo (Releases)** and either paste a direct URL (e.g., GitHub Releases `.exe` / `.AppImage` / `.deb` / `.rpm` / `.dmg`, works on Free Spark plan) or upload directly to Firebase Storage (requires Blaze plan).
