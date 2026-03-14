# Ekrini - Supabase Integration Guide

## Overview

This document describes the complete Supabase authentication integration for the Ekrini mobile app. The app now uses Supabase for user authentication, registration, and session management.

## Supabase Configuration

### Environment Variables

The following environment variables are configured in [.env](file://.env):

```env
EXPO_PUBLIC_SUPABASE_URL=https://fitkyscnoagjbepcoenl.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_zEAbmSXjST4q3HdGtqCabA_iI2gyw4r
```

**Note**: The `.env` file is added to `.gitignore` for security.

### Supabase Client Setup

**File**: [lib/supabase.ts](lib/supabase.ts)

The Supabase client is configured with:
- **Secure Storage**: Uses `expo-secure-store` for native apps and `localStorage` for web
- **Auto Refresh**: Automatically refreshes authentication tokens
- **Persistent Sessions**: Sessions persist across app restarts
- **URL Polyfill**: `react-native-url-polyfill` for React Native compatibility

### Web Platform Considerations

The Supabase storage adapter includes browser environment checks to prevent errors during server-side rendering (SSR) or build time:

- **Browser Environment**: Uses `window.localStorage` for persistent storage
- **SSR/Build Context**: Falls back to in-memory storage (sessions won't persist during build)
- **Native Platforms**: Uses `expo-secure-store` for secure storage

**Why This Matters**: During the build/bundle phase, Metro/Expo evaluates code in a Node.js context where `localStorage` is not available. The adapter checks for `typeof window !== 'undefined'` before accessing browser APIs, preventing `ReferenceError: localStorage is not defined` errors.

**Platform-Specific Storage**:
- **iOS/Android**: Always uses `expo-secure-store` (encrypted keychain/keystore)
- **Web (browser)**: Uses `window.localStorage` (unencrypted but persistent)
- **Web (SSR/build)**: Uses in-memory storage (temporary, for build compatibility)

This ensures the app can build and run on all platforms without errors.

## Authentication Context

**File**: [contexts/AuthContext.tsx](contexts/AuthContext.tsx)

### Features

- ✅ **Global State Management**: User and session state available throughout the app
- ✅ **Auto Session Restoration**: Automatically restores sessions on app launch
- ✅ **Auth State Listener**: Real-time updates on authentication changes
- ✅ **Sign Up**: Register new users (Client or Host)
- ✅ **Sign In**: Login with email and password
- ✅ **Sign Out**: Logout and clear session

### Available Hooks

```typescript
const { user, session, loading, signUp, signIn, signOut } = useAuth();
```

### User Metadata

When users register, the following metadata is stored:
- `full_name`: User's full name
- `phone`: Phone number
- `role`: "client" or "host"

## Database Schema

### Profiles Table (Required)

You need to create a `profiles` table in your Supabase database:

```sql
-- Create profiles table
CREATE TABLE profiles (
  id UUID REFERENCES auth.users(id) PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('client', 'host')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Enable Row Level Security
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

-- Create policies
CREATE POLICY "Users can view own profile"
  ON profiles FOR SELECT
  USING (auth.uid() = id);

CREATE POLICY "Users can update own profile"
  ON profiles FOR UPDATE
  USING (auth.uid() = id);

-- Create function to handle user creation
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, phone, role)
  VALUES (
    NEW.id,
    NEW.email,
    NEW.raw_user_meta_data->>'full_name',
    NEW.raw_user_meta_data->>'phone',
    NEW.raw_user_meta_data->>'role'
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create trigger for new user registration
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
```

## Integrated Screens

### 1. Login Screen ([app/login.tsx](app/login.tsx))

**Features**:
- ✅ Email and password validation
- ✅ Real-time error messages
- ✅ Loading state with spinner
- ✅ Automatic navigation to home on success
- ✅ Role-aware (Client/Host)

**Validation**:
- All fields required
- Email format validation
- Secure password handling

### 2. Client Registration ([app/register-client.tsx](app/register-client.tsx))

**Features**:
- ✅ Full name, email, phone, password fields
- ✅ Password confirmation validation
- ✅ Minimum password length (6 characters)
- ✅ Error handling and display
- ✅ Loading state
- ✅ Automatic role assignment (`client`)

### 3. Host Registration ([app/register-host.tsx](app/register-host.tsx))

**Features**:
- ✅ Same as Client registration
- ✅ Subscription notice banner
- ✅ Role assignment (`host`)
- ✅ Terms of service notice

### 4. Home Screen ([app/home.tsx](app/home.tsx))

**Features**:
- ✅ Personalized greeting with user's name
- ✅ Role display (Client/Host)
- ✅ Logout functionality
- ✅ Role-specific icons and messages
- ✅ Auto-redirect if not authenticated

## Authentication Flow

```
1. User Registration
   ├─> Fill registration form
   ├─> Validate inputs
   ├─> Create Supabase auth user
   ├─> Store profile in database
   └─> Auto login & navigate to home

2. User Login
   ├─> Enter email & password
   ├─> Validate inputs
   ├─> Authenticate with Supabase
   ├─> Restore session
   └─> Navigate to home

3. Session Management
   ├─> Check session on app launch
   ├─> Auto-refresh tokens
   ├─> Persist across app restarts
   └─> Listen for auth state changes

4. Logout
   ├─> Call signOut()
   ├─> Clear Supabase session
   ├─> Clear secure storage
   └─> Navigate to role selection
```

## Error Handling

All authentication errors are handled gracefully with user-friendly messages:

### Login Errors
- Empty fields: "Please fill in all fields"
- Invalid email: "Please enter a valid email address"
- Wrong credentials: "Login failed. Please check your credentials."
- Network errors: "An unexpected error occurred. Please try again."

### Registration Errors
- Empty fields: "Please fill in all fields"
- Invalid email: "Please enter a valid email address"
- Short password: "Password must be at least 6 characters long"
- Password mismatch: "Passwords do not match"
- Existing user: Supabase error message displayed
- Network errors: "An unexpected error occurred. Please try again."

## Installed Dependencies

```json
{
  "@supabase/supabase-js": "Latest",
  "expo-secure-store": "Latest",
  "react-native-url-polyfill": "Latest"
}
```

## Security Features

✅ **Secure Storage**: Auth tokens stored in device keychain (iOS) or KeyStore (Android)
✅ **Environment Variables**: Sensitive keys not committed to git
✅ **Row Level Security**: Database policies prevent unauthorized access
✅ **Password Validation**: Minimum length requirements
✅ **Email Validation**: Proper email format checking
✅ **Auto Token Refresh**: Prevents session expiration

## Testing the Integration

### 1. Register a New User

```bash
# Run the app
npm start

# Flow:
1. Launch app → Splash → Onboarding → Role Selection
2. Choose Client or Host
3. Click "Register"
4. Fill in all fields
5. Click "Create Account"
6. Should navigate to Home screen with user's name
```

### 2. Login with Existing User

```bash
# Flow:
1. Go to Login screen
2. Enter email and password
3. Click "Login"
4. Should navigate to Home screen
```

### 3. Check Supabase Dashboard

1. Go to [https://fitkyscnoagjbepcoenl.supabase.co](https://fitkyscnoagjbepcoenl.supabase.co)
2. Navigate to Authentication → Users
3. Verify new users appear
4. Check Table Editor → profiles
5. Verify profile data is stored

## Troubleshooting

### Issue: "User already registered" error
**Solution**: Check Supabase dashboard for existing users, or use a different email.

### Issue: Registration succeeds but profile not created
**Solution**:
1. Check if the `profiles` table exists
2. Verify the trigger `on_auth_user_created` is enabled
3. Check Supabase logs for errors

### Issue: Session not persisting
**Solution**:
1. Verify `expo-secure-store` is installed
2. Check that the Supabase client has `persistSession: true`
3. Clear app data and try again

### Issue: Network errors
**Solution**:
1. Verify Supabase URL and key in `.env`
2. Check internet connection
3. Verify Supabase project is active

## Next Steps

### Recommended Features to Add

1. **Email Verification**
   - Enable email confirmation in Supabase
   - Add verification screen

2. **Password Reset**
   - Implement forgot password flow
   - Use Supabase password reset

3. **Social Login**
   - Add Google/Apple sign-in
   - Configure OAuth providers

4. **Profile Management**
   - Edit profile screen
   - Update user metadata
   - Upload profile photo

5. **Protected Routes**
   - Add auth middleware
   - Redirect logic based on role
   - Prevent unauthorized access

6. **Offline Support**
   - Cache user data locally
   - Queue actions when offline

## Resources

- **Supabase Docs**: [https://supabase.com/docs](https://supabase.com/docs)
- **Expo Secure Store**: [https://docs.expo.dev/versions/latest/sdk/securestore/](https://docs.expo.dev/versions/latest/sdk/securestore/)
- **Auth Best Practices**: [https://supabase.com/docs/guides/auth](https://supabase.com/docs/guides/auth)

---

**Last Updated**: February 2026
**Supabase Project**: fitkyscnoagjbepcoenl
