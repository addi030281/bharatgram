# BharatGram Mobile

A separate native Android and iOS app built with React Native and Expo. It connects to the existing BharatGram Supabase backend and does not replace or change the Next.js website.

## Current native test scope

- Email/password login and account registration (email and mobile required; email verification; no SMS OTP yet).
- First-login follow-official onboarding.
- Feed reading, photo/video/text publishing, and single-video Reels.
- Like, dislike, comment, save and repost actions.
- People search and follow.
- Notifications and personal profile.
- Native camera and photo-library picker.

This is an early MVP test build. Stories viewing/creation, full messaging, advanced Reels editing, LIVE broadcasting, profile editing, moderation and complete production hardening are not yet included.

## Local setup

1. Copy `.env.example` to `.env`.
2. Set `EXPO_PUBLIC_SUPABASE_URL` to the existing BharatGram Supabase URL.
3. Set `EXPO_PUBLIC_SUPABASE_ANON_KEY` to the Supabase publishable/anon key. Never use a service-role key in a mobile app.
4. Run `npm install`.
5. Run `npm run typecheck`.
6. Run `npm start` to open the app with Expo Go (where supported).

## Android APK

The `preview` EAS profile is configured to produce an installable APK:

```bash
npx eas-cli login
npx eas-cli init
npx eas-cli build --platform android --profile preview
```

EAS needs an Expo account and an EAS project ID. Set the two Supabase public client values in the EAS project environment for the `preview` environment before building. Keep the Expo access token and any credentials out of source control.

## Important

The app uses only the public Supabase client key. All user data access remains subject to the existing Supabase authentication and Row Level Security policies.
