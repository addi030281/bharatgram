# BharatGram Mobile

Native Android and iOS app built with React Native and Expo. This app lives separately from the existing Next.js website and uses the existing BharatGram Supabase backend.

## Requirements

- Node.js 22.13 or newer
- npm
- Expo CLI (run through `npx`)

## Local setup

1. Copy `.env.example` to `.env`.
2. Set `EXPO_PUBLIC_SUPABASE_URL` to the existing BharatGram Supabase project URL.
3. Set `EXPO_PUBLIC_SUPABASE_ANON_KEY` to the Supabase publishable key (never use a service-role key in a mobile app).
4. Install dependencies with `npm install`.
5. Start Expo with `npm start`.

## Scripts

- `npm start` — start Expo development server
- `npm run android` — open Android target
- `npm run ios` — open iOS target
- `npm run typecheck` — check TypeScript

The native authentication flow and app navigation will be implemented in the next stage after matching the existing website's signup and login behavior.