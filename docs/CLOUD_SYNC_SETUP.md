# Optional Cloud Sync Setup (Supabase)

PhotoEditooo works **100% locally by default** without any backend. To enable optional Google / Email login and cross-device sync (Settings, custom Actions, and Cloud Projects):

1. **Create a free Supabase project** at https://supabase.com/dashboard.
2. **Run the database & storage migration**:
   - Open **SQL Editor** in your Supabase dashboard.
   - Paste and run [`supabase/migrations/001_cloud_sync.sql`](../supabase/migrations/001_cloud_sync.sql).
   - This creates:
     - `public.user_preferences` (Settings + custom Actions JSON, protected by RLS)
     - `public.cloud_projects` (Project metadata, protected by RLS)
     - Private `projects` Storage bucket (50 MB per file, owner-only RLS)
3. **Configure Auth Redirect URLs** (Authentication → URL Configuration):
   - **Site URL**: `https://photoeditooo.vercel.app`
   - **Additional Redirect URLs**:
     - `http://localhost:3000`
     - `https://photoeditooo.vercel.app`
   - Enable **Email** (Magic Link) and/or **Google** provider.
     - Note: PhotoEditooo uses **redirect PKCE flow**, which stays compatible with `Cross-Origin-Opener-Policy: same-origin` (AI/WASM workers).
4. **Add Environment Variables** to `.env` (local) and Vercel Project Settings (production):
   ```env
   VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
   VITE_SUPABASE_ANON_KEY=YOUR_PUBLIC_ANON_KEY
   ```
5. Redeploy or restart `npm run dev`. Open **Settings → Account & sync** to sign in.
