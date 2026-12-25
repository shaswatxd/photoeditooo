import { create } from 'zustand';

/** What a tile on the phone's start screen does once its photo is open. */
export type StartAction = 'Remove background' | 'Remove object' | 'Looks' | 'Light & color' | 'Blur background' | 'Text';

/** The action waiting for the editor to show the photo that was just opened. */
export const usePhoneStart = create<{ waiting: StartAction | null }>(() => ({ waiting: null }));
