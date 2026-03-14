# Ekrini 🏠

A modern accommodation & car rental marketplace built with **Expo React Native** — connecting clients with hosts for property and vehicle listings.

---

## Features

### For Clients
- Browse housing and car listings with filters
- Search by location, price, type
- Interactive map view
- Real-time messaging with hosts
- Multi-language support (English, French, Arabic)
- Booking & payment flow

### For Hosts
- List and manage properties / vehicles
- Respond to client inquiries
- Track bookings and earnings
- Receive platform notifications

### For Platform Owner (Admin)
- Dashboard with live stats (clients, hosts, properties)
- Manage and ban/unban hosts
- Monitor all platform conversations
- View payments and reports

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Mobile App | Expo SDK, React Native, TypeScript |
| Styling | NativeWind (Tailwind for RN) |
| Backend / DB | Supabase (PostgreSQL + Realtime) |
| Auth | Supabase Auth + JWT |
| Storage | Supabase Storage |
| Navigation | Expo Router (file-based) |
| State | React Query + React Context |
| Animations | React Native Reanimated |
| Maps | Expo Maps / React Native Maps |

---

## Project Structure

```
ekrini/
├── app/
│   ├── (auth)/          # Login, Register screens
│   ├── (client)/        # Client home, explore, messages, profile
│   ├── (host)/          # Host dashboard, listings, bookings
│   └── (admin)/         # Owner dashboard, users, hosts, reports
├── src/
│   ├── components/      # Shared UI components
│   ├── features/
│   │   └── auth/        # AuthContext, LanguageContext
│   ├── hooks/           # Custom React hooks
│   ├── services/        # Supabase client
│   └── config/          # i18n, constants
└── assets/              # Images, fonts, icons
```

---

## Getting Started

### Prerequisites
- Node.js 18+
- Expo CLI (`npm install -g expo-cli`)
- Supabase project (for backend)

### Installation

```bash
# Clone the repo
git clone git@github.com:Medazizg/ekrini.git
cd ekrini/ekrini

# Install dependencies
npm install

# Copy environment variables
cp .env.example .env
# Fill in your Supabase URL and anon key
```

### Environment Variables

Create a `.env` file inside the `ekrini/` folder:

```env
EXPO_PUBLIC_SUPABASE_URL=your_supabase_url
EXPO_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
```

### Run the App

```bash
# Start development server
npx expo start

# Run on Android
npx expo start --android

# Run on iOS
npx expo start --ios
```

---

## User Roles

| Role | Access | Route |
|------|--------|-------|
| `client` | Browse & book listings | `/(client)/home` |
| `host` | Manage listings & respond to clients | `/(host)/dashboard` |
| `owner` | Full platform admin | `/(admin)/dashboard` |

Role is stored in `user.user_metadata.role` via Supabase Auth.

### Set Owner Account

Run in Supabase SQL editor:

```sql
UPDATE auth.users
SET raw_user_meta_data = raw_user_meta_data || '{"role": "owner"}'
WHERE email = 'your@email.com';

UPDATE public.profiles
SET role = 'owner'
WHERE email = 'your@email.com';
```

---

## Database Tables

| Table | Description |
|-------|-------------|
| `profiles` | User profiles (id, full_name, email, phone, role) |
| `properties` | Listings (title, price, images, amenities, address) |
| `conversations` | Chat threads between client and host |
| `messages` | Individual messages in conversations |
| `notifications` | In-app push notifications |
| `payments` | Payment records |

---

## Contributing

1. Fork the repository
2. Create your feature branch: `git checkout -b feature/my-feature`
3. Commit your changes: `git commit -m "Add my feature"`
4. Push to the branch: `git push origin feature/my-feature`
5. Open a Pull Request

---

## License

MIT License — see [LICENSE](LICENSE) for details.

---

> Built with ❤️ by [Medazizg](https://github.com/Medazizg)
