import { useEffect } from 'react';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import { Platform } from 'react-native';
import { supabase } from '../lib/supabase';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

async function registerPushToken(userId: string, lat?: number, lng?: number) {
  if (!Device.isDevice) return;

  const { status: existing } = await Notifications.getPermissionsAsync();
  let finalStatus = existing;
  if (existing !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }
  if (finalStatus !== 'granted') return;

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'default',
      importance: Notifications.AndroidImportance.MAX,
    });
  }

  const token = (await Notifications.getExpoPushTokenAsync()).data;

  await supabase.from('sgg_push_tokens').upsert({
    user_id: userId,
    token,
    lat: lat ?? null,
    lng: lng ?? null,
    last_seen_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }, { onConflict: 'user_id' });
}

export function useNotifications(userId: string | null, lat?: number, lng?: number) {
  useEffect(() => {
    if (!userId) return;
    registerPushToken(userId, lat, lng);
  }, [userId]);

  // 위치 바뀔 때마다 last_seen + 위치 업데이트
  useEffect(() => {
    if (!userId || lat == null || lng == null) return;
    supabase.from('sgg_push_tokens').update({
      lat,
      lng,
      last_seen_at: new Date().toISOString(),
    }).eq('user_id', userId);
  }, [userId, lat, lng]);
}
