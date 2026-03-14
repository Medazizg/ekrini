# Ekrini - Property Rental App

## Authentication Flow Documentation

This document describes the authentication flow implementation for the Ekrini mobile app.

### Overview

Ekrini is a modern property rental app similar to Airbnb. This implementation includes a complete authentication flow for both Clients and Hosts.

### Tech Stack

- **Framework**: React Native with Expo
- **Navigation**: Expo Router (file-based routing)
- **Styling**: NativeWind (Tailwind CSS for React Native)
- **Icons**: @expo/vector-icons (Material Community Icons)
- **Animations**: React Native Animated API
- **Gradients**: expo-linear-gradient

### Design System

**Colors:**
- Primary: `#2D6CDF` (Blue)
- Primary Dark: `#6A5AE0` (Purple)
- Background: White
- Text: Gray scale

**UI Style:**
- Minimal modern design
- Rounded buttons and inputs
- Soft shadows
- Clean spacing
- Mobile-first design

### Screen Flow

```
Splash Screen
    ↓
Onboarding (3 slides)
    ↓
Role Selection (Client/Host)
    ↓
Login Screen
    ↓
Register Screen (Client/Host specific)
    ↓
Home Screen
```

### Implemented Screens

#### 1. Splash Screen ([splash.tsx](app/splash.tsx))
- Clean white background
- "Ekrini" logo with fade-in animation
- Auto-navigates to onboarding after 2.5 seconds

#### 2. Onboarding Screen ([onboarding.tsx](app/onboarding.tsx))
- 3 horizontal swipeable slides:
  - **Slide 1**: "Find the perfect place" - Search icon
  - **Slide 2**: "List your property easily" - Host management icon
  - **Slide 3**: "Secure booking & payments" - Security icon
- Pagination dots indicator
- Skip button on slides 1-2
- "Get Started" button on final slide
- Next button for progression

#### 3. Role Selection Screen ([role-selection.tsx](app/role-selection.tsx))
- Title: "Continue as"
- Two large card-style buttons:
  - **Client**: Search and book properties
  - **Host**: List properties and earn money
- Modern card design with icons
- Gradient styling for Host card

#### 4. Login Screen ([login.tsx](app/login.tsx))
- Dynamic role display (Client/Host)
- Form fields:
  - Email (with email icon)
  - Password (with lock icon and show/hide toggle)
- "Forgot Password?" link
- Login button
- "Register" link to switch to registration
- "Change Role" button to go back

#### 5. Client Registration Screen ([register-client.tsx](app/register-client.tsx))
- Form fields:
  - Full Name
  - Email
  - Phone
  - Password (with show/hide toggle)
  - Confirm Password (with show/hide toggle)
- "Create Account" button
- Link to switch back to Login
- Terms of Service notice

#### 6. Host Registration Screen ([register-host.tsx](app/register-host.tsx))
- Same fields as Client registration
- Additional info banner: "Subscription required after approval"
- "Create Host Account" button
- Extended Terms of Service notice mentioning subscription requirement
- Link to switch back to Login

#### 7. Home Screen ([home.tsx](app/home.tsx))
- Gradient header with "Welcome to Ekrini"
- Success message: "Authentication Complete!"
- Feature cards:
  - Secure Login
  - Verified Account
- Clean, welcoming design

### Key Features

✅ **Smooth Animations**: Fade-in effects and smooth transitions
✅ **Form Validation Ready**: Input fields with proper keyboard types
✅ **Password Visibility Toggle**: Eye icon to show/hide passwords
✅ **Role-Based Flow**: Different registration paths for Clients and Hosts
✅ **Modern UI**: Clean, minimal design with proper spacing
✅ **Icons & Visual Elements**: Material Community Icons throughout
✅ **Responsive Design**: Mobile-first approach
✅ **Navigation**: Seamless flow between screens

### File Structure

```
ekrini/
├── app/
│   ├── _layout.tsx           # Root layout with navigation config
│   ├── index.tsx             # Entry point (redirects to splash)
│   ├── splash.tsx            # Splash screen
│   ├── onboarding.tsx        # 3-slide onboarding
│   ├── role-selection.tsx    # Client/Host selection
│   ├── login.tsx             # Login screen
│   ├── register-client.tsx   # Client registration
│   ├── register-host.tsx     # Host registration
│   └── home.tsx              # Home screen (post-auth)
├── global.css                # Tailwind CSS imports
├── tailwind.config.js        # Tailwind configuration
└── package.json              # Dependencies
```

### Running the App

```bash
# Install dependencies
cd ekrini
npm install

# Start the development server
npm start

# Run on specific platform
npm run android  # For Android
npm run ios      # For iOS
npm run web      # For Web
```

### Next Steps (Backend Integration)

When ready to connect to a backend:

1. **Add State Management**: Context API or Redux for user state
2. **API Integration**:
   - POST `/auth/login` - Login endpoint
   - POST `/auth/register/client` - Client registration
   - POST `/auth/register/host` - Host registration
   - POST `/auth/forgot-password` - Password reset
3. **Form Validation**: Add validation logic with error messages
4. **Secure Storage**: Use expo-secure-store for tokens
5. **Authentication Context**: Manage auth state globally
6. **Protected Routes**: Add authentication checks

### Notes

- All screens are frontend-only (no backend calls)
- Navigation uses mock data and placeholder logic
- Ready for backend integration
- TypeScript-ready with type safety
- Follows Expo and React Native best practices

### Design Credits

Inspired by modern mobile app design patterns with focus on:
- User experience (UX)
- Clean UI/UX principles
- Accessibility
- Performance

---

**Created**: February 2026
**Framework**: React Native + Expo
**Styling**: NativeWind v4
