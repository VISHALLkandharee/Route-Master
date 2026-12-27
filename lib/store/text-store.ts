import { create } from 'zustand'

export interface TextToSend {
  clientName: string
  /** Heading when the text is shown on screen. "Text <client>" when left out. */
  title?: string
  /** A line under the heading, such as when the client was last asked. */
  note?: string
  phone: string
  /** Empty when the user writes it themselves. */
  message: string
  /** Runs when the text was opened in a messages app or copied. */
  onHandedOver?: () => void
}

interface TextStore {
  /** The text shown on screen because this device can't open a messages app. */
  shown: TextToSend | null
  show: (text: TextToSend) => void
  close: () => void
}

export const useTextStore = create<TextStore>((set) => ({
  shown: null,
  show: (shown) => set({ shown }),
  close: () => set({ shown: null }),
}))
