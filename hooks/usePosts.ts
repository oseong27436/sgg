import { useState, useCallback } from 'react';
import * as FileSystem from 'expo-file-system/legacy';
import { supabase } from '../lib/supabase';
import { Post } from '../types';

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function uriToBytes(uri: string): Promise<Uint8Array> {
  const base64 = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
  return base64ToUint8Array(base64);
}

export function usePosts() {
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchPosts = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('sgg_posts')
      .select('*')
      .order('created_at', { ascending: false });
    if (!error && data) setPosts(data);
    setLoading(false);
  }, []);

  const fetchPostsByRegion = useCallback(async (params: {
    minLat: number;
    maxLat: number;
    minLng: number;
    maxLng: number;
  }) => {
    setLoading(true);
    const { data, error } = await supabase
      .from('sgg_posts')
      .select('*')
      .gte('lat', params.minLat)
      .lte('lat', params.maxLat)
      .gte('lng', params.minLng)
      .lte('lng', params.maxLng)
      .order('created_at', { ascending: false });
    if (!error && data) setPosts(data);
    setLoading(false);
  }, []);

  const fetchMyPosts = useCallback(async (userId: string) => {
    setLoading(true);
    const { data, error } = await supabase
      .from('sgg_posts')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });
    if (!error && data) setPosts(data);
    setLoading(false);
  }, []);

  const createPost = async (params: {
    lat: number;
    lng: number;
    imageUri: string;
    userId: string;
  }) => {
    const fileName = `${params.userId}/${Date.now()}.jpg`;
    const bytes = await uriToBytes(params.imageUri);

    const { error: uploadError } = await supabase.storage
      .from('sgg-images')
      .upload(fileName, bytes, { contentType: 'image/jpeg', upsert: false });

    if (uploadError) return { error: uploadError };

    const { data: { publicUrl } } = supabase.storage
      .from('sgg-images')
      .getPublicUrl(fileName);

    const { data, error } = await supabase
      .from('sgg_posts')
      .insert({
        user_id: params.userId,
        lat: params.lat,
        lng: params.lng,
        image_url: publicUrl,
        original_image_url: publicUrl,
      })
      .select()
      .single();

    return { data, error };
  };

  const addDoodle = async (params: {
    postId: string;
    imageUri: string;
    userId: string;
  }) => {
    const fileName = `${params.userId}/${params.postId}-${Date.now()}.jpg`;
    const bytes = await uriToBytes(params.imageUri);

    const { error: uploadError } = await supabase.storage
      .from('sgg-images')
      .upload(fileName, bytes, { contentType: 'image/jpeg', upsert: false });

    if (uploadError) return { error: uploadError };

    const { data: { publicUrl } } = supabase.storage
      .from('sgg-images')
      .getPublicUrl(fileName);

    const { error } = await supabase.rpc('add_doodle', {
      p_post_id: params.postId,
      p_user_id: params.userId,
      p_image_url: publicUrl,
    });

    return { error };
  };

  return { posts, loading, fetchPosts, fetchPostsByRegion, fetchMyPosts, createPost, addDoodle };
}
