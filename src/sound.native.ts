import { createAudioPlayer } from 'expo-audio';

const asset = () => require('../assets/sounds/chime.mp3');

type AudioPlayerInstance = ReturnType<typeof createAudioPlayer>;

// Pool players to avoid leaking native audio instances on repeated celebrations.
const playerPool: AudioPlayerInstance[] = [];

function getPlayer(slot: number): AudioPlayerInstance {
  let player = playerPool[slot];
  if (!player) {
    player = createAudioPlayer(asset());
    playerPool[slot] = player;
  }
  return player;
}

function playSlot(slot: number): void {
  try {
    const player = getPlayer(slot);
    player.seekTo(0);
    player.play();
  } catch {}
}

export async function playChime(): Promise<void> {
  playSlot(0);
}

// Double chime — all daily habits done
export async function playAllDoneSound(): Promise<void> {
  playSlot(0);
  setTimeout(() => playSlot(1), 280);
}

// Triple ascending chime — challenge complete
export async function playChallengeSound(): Promise<void> {
  playSlot(0);
  setTimeout(() => playSlot(1), 220);
  setTimeout(() => playSlot(2), 440);
}
