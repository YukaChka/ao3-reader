# AO3 Reader

A mobile (and desktop) reading app for [Archive of Our Own](https://archiveofourown.org), built with React Native and Expo. I made this for myself in my spare time because I wanted a nicer way to read fic on my phone — cleaner layout, offline reading, translation, that sort of thing. No grand plan, just a personal itch that slowly turned into something usable.

The interface is currently in Russian. If there's demand I'll add more languages, but for now that's what it is.

Still a bit rough around the edges, and there are features I'd like to add — I'll get to them as time and mood allow. If something bothers you or you have an idea, feel free to open an issue or just take the code and do what you need with it.

And if anyone from the AO3 team ever stumbles across this — please, take it, use it, build on it. It would make me genuinely happy to know something I made in my free time found its way into the actual project.

---

## What it does

- **Browsing** — full AO3 site inside a WebView, with a custom reading stylesheet applied automatically on chapter pages
- **Reading history** — visited chapters are tracked so you can pick up where you left off
- **Multiple tabs** — open several works at once, scroll position is saved per tab
- **Offline downloads** — save chapters or entire works locally to read without internet
- **Translation** — translate selected text or the whole page (uses a free MT API)
- **Quote saving** — highlight a passage and save it; quotes link back to the chapter
- **Reader settings** — dark / light / sepia themes, font size, line spacing, font family

## Stack

- [Expo](https://expo.dev) / React Native
- [react-native-webview](https://github.com/react-native-community/react-native-webview) for the browser core
- [Electron](https://www.electronjs.org) for the desktop build
- AsyncStorage for local persistence
- No backend — everything runs on-device

## Running locally

You need Node.js and the Expo CLI.

```bash
npm install
npm start          # opens Expo dev server
npm run ios        # iOS simulator
npm run android    # Android emulator
npm run electron   # Desktop
```

For a real device, use the Expo Go app or build with EAS:

```bash
npx eas build --platform ios
npx eas build --platform android
```

## Notes

- This is a personal project, not affiliated with AO3 or the OTW in any way
- The app just wraps the AO3 website — it uses no private APIs and stores nothing remotely
- Translation goes through a third-party MT service; don't send anything sensitive through it
- Beta quality: some things are rough, some things break occasionally

## License

[BSD 2-Clause](LICENSE) — take it, fork it, build something with it. That's the whole point of putting it here.
