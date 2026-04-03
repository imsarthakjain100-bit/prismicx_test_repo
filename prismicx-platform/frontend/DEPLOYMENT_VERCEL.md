# Vercel Deployment Guide for Prismicx Frontend

This guide describes the exact steps and configurations required to deploy the frontend of the Prismicx platform to Vercel.

## 1. Project Overview
The frontend is a **Vite + React + TypeScript** project located in the `prismicx-platform/frontend/` directory.

### Build Configuration (Already Preserved in `vercel.json`)
The existing `prismicx-platform/frontend/vercel.json` ensures correctly handling SPA routing:
```json
{
  "version": 2,
  "framework": "vite",
  "buildCommand": "npm run build",
  "outputDirectory": "dist",
  "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }]
}
```

## 2. Step-by-Step Vercel Deployment

### A. Repository Setup
1. Push your code to a Git provider (GitHub, GitLab, or Bitbucket).
2. Go to the [Vercel Dashboard](https://vercel.com/dashboard) and click **"New Project"**.
3. Import your Git repository.

### B. Project Settings
When importing, ensure you configure these settings in the Vercel dashboard:
- **Project Name**: `prismicx-frontend`
- **Framework Preset**: Vite
- **Root Directory**: `prismicx-platform/frontend` (This is critical since the repo is a monorepo).
- **Build Command**: `npm run build`
- **Output Directory**: `dist`

### C. Environment Variables
Add the following variables in the **Environment Variables** section of the Vercel setup:

| Key | Value (Example) | Description |
| :--- | :--- | :--- |
| `VITE_FIREBASE_API_KEY` | `your-firebase-key` | Firebase API Key |
| `VITE_FIREBASE_AUTH_DOMAIN` | `your-app.firebaseapp.com` | Firebase Auth Domain |
| `VITE_FIREBASE_PROJECT_ID` | `your-project-id` | Firebase Project ID |
| `VITE_FIREBASE_APP_ID` | `1:12345:web:abcde` | Firebase App ID |
| `VITE_API_BASE_URL` | `https://your-backend-url.com/api` | The URL of your deployed backend API |

> **IMPORTANT**: Make sure `VITE_API_BASE_URL` points to your **deployed backend URL** (not `localhost`).

## 3. Post-Deployment Verification
Once the deployment finishes:
1. Copy the Vercel-generated domain (e.g., `prismicx-frontend.vercel.app`).
2. Add this domain to the **Authorized Domains** in your Firebase console (`Authentication` -> `Settings` -> `Authorized domains`) to allow logins to work.
3. If you have CORS enabled on your backend, ensure the Vercel domain is added to the backend's allowed origins.
