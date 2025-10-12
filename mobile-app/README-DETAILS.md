Quick verification steps (Windows PowerShell):

# Install dependencies
cd "c:\Users\adria\OneDrive\Documents\Hackdearborn\mobile-app";
npm install

# Start dev server
npm run start

# Open on Android emulator or connected device
npm run android

# Notes
- If you don't have Expo CLI globally installed, use: npx expo start
- To build standalone apps, install and configure EAS and run: npm run build

Files created:
- App.tsx: entry + navigation
- src/screens/HomeScreen.tsx: Home screen
- src/screens/AboutScreen.tsx: About screen
- src/components/Header.tsx: small header component
- package.json, tsconfig.json, README.md

If you'd like I can now run `npm install` and `npm run start` in a terminal from here to verify the app boots. Would you like me to do that now? (I will run them in PowerShell.)
