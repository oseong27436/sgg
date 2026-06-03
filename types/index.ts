export interface Post {
  id: string;
  user_id: string;
  lat: number;
  lng: number;
  image_url: string;
  original_image_url: string;
  doodle_count: number;
  created_at: string;
}

export interface DoodleLog {
  id: string;
  post_id: string;
  user_id: string;
  image_url: string | null;
  created_at: string;
}

export type DrawingTool = {
  color: string;
  strokeWidth: number;
};
