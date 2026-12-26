# yt-music-mini

A lightweight desktop music streaming and downloading application built with Wails v3, React-ts and Zustand.

## Features

- Search for songs and artists and play it directly inside the app.
- Download and listen songs localy, track real time download progress and manage your locally downloaded songs.
- Persistent bottom player bar with seek, volume, mute, and buffering/error states that stays active while navigating between views.
- Light, Dark and System theme support.
- Dedicated Settings page to configure themes and toggle the blurred thumbnail background on the music page.
- From settings page quickly open your downloaded tracks folder directly in your OS file manager

## Tech Stack

- **Backend:** Go + Wails V3
- **Frontend:** React + Typescript + Vite + Tailwind CSS
- **State Management:** Zustand
- **Icons:** react-icons

## Getting Started

1. Install frontend dependencies:

```
cd frontend
npm install
cd ..
```

2. Generate TypeScript bindings:

```
wails3 generate bindings -ts
```

3. Run in development mode:

```
wails3 dev
```

## Bulding from source

Just run the command below and the executable will be available inside the `bin` folder.

```
wails3 build
```

## License

Distributed under the MIT License. See `LICENSE.txt` for more information.
