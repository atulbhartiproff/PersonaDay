import AsyncStorage from
  "@react-native-async-storage/async-storage";

import {
  getDateKey,
  parseDateKey,
  normalizeDate,
} from "./calendar";

const STORAGE_KEY = "@persona/last-visited-date";

export async function getLastVisitedDate(): Promise<Date | null> {
  try {
    const storedDate = await AsyncStorage.getItem(STORAGE_KEY);

    if (!storedDate) return null;

    const date = parseDateKey(storedDate);

    if (Number.isNaN(date.getTime())) {
      return null;
    }

    return normalizeDate(date);
  } catch (error) {
    console.warn("Failed to retrieve last visited date:", error);
    return null;
  }
}

export async function saveLastVisitedDate(date: Date) {
  try {
    await AsyncStorage.setItem(
      STORAGE_KEY,
      getDateKey(date)
    );
  } catch (error) {
    console.warn("Failed to save last visited date:", error);
  }
}

export async function resetLastVisitedDate() {
  await AsyncStorage.removeItem(STORAGE_KEY);
}
