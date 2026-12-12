export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.17"
  }
  public: {
    Tables: {
      council_invites: {
        Row: {
          council_id: string
          created_at: string
          id: string
          invited_by: string
          status: string
          target_tag: string
          target_user_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          council_id: string
          created_at?: string
          id?: string
          invited_by: string
          status?: string
          target_tag: string
          target_user_id: string
          updated_at?: string
        }
        Update: {
          council_id?: string
          created_at?: string
          id?: string
          invited_by?: string
          status?: string
          target_tag?: string
          target_user_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "council_invites_council_id_fkey"
            columns: ["council_id"]
            isOneToOne: false
            referencedRelation: "councils"
            referencedColumns: ["id"]
          },
        ]
      }
      council_join_requests: {
        Row: {
          council_id: string
          created_at: string
          id: string
          requester_id: string
          requester_name: string
          requester_tag: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          council_id: string
          created_at?: string
          id?: string
          requester_id: string
          requester_name?: string
          requester_tag: string
          status?: string
          updated_at?: string
        }
        Update: {
          council_id?: string
          created_at?: string
          id?: string
          requester_id?: string
          requester_name?: string
          requester_tag?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "council_join_requests_council_id_fkey"
            columns: ["council_id"]
            isOneToOne: false
            referencedRelation: "councils"
            referencedColumns: ["id"]
          },
        ]
      }
      council_members: {
        Row: {
          council_id: string
          created_at: string
          daily_stats: NonNullable<Json>
          id: string
          is_leader: boolean
          name: string
          user_id: string
          user_tag: string
        }
        ComputedFields: never
        Insert: {
          council_id: string
          created_at?: string
          daily_stats?: NonNullable<Json>
          id?: string
          is_leader?: boolean
          name?: string
          user_id: string
          user_tag: string
        }
        Update: {
          council_id?: string
          created_at?: string
          daily_stats?: NonNullable<Json>
          id?: string
          is_leader?: boolean
          name?: string
          user_id?: string
          user_tag?: string
        }
        Relationships: [
          {
            foreignKeyName: "council_members_council_id_fkey"
            columns: ["council_id"]
            isOneToOne: false
            referencedRelation: "councils"
            referencedColumns: ["id"]
          },
        ]
      }
      councils: {
        Row: {
          council_tag: string
          created_at: string
          created_by: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          council_tag: string
          created_at?: string
          created_by: string
          id?: string
          name?: string
        }
        Update: {
          council_tag?: string
          created_at?: string
          created_by?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      notes: {
        Row: {
          concepts: string | null
          cover_image_url: string | null
          created_at: string
          description: string | null
          division: string
          hidden: boolean
          id: string
          is_free: boolean
          is_pro: boolean
          language: string
          page_count: number | null
          page_count_en: number | null
          pair_note_id: string | null
          pdf_path: string | null
          pdf_path_en: string | null
          preview_images: string[]
          price_inr: number
          subject: string
          thumbnail_url: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          concepts?: string | null
          cover_image_url?: string | null
          created_at?: string
          description?: string | null
          division?: string
          hidden?: boolean
          id?: string
          is_free?: boolean
          is_pro?: boolean
          language?: string
          page_count?: number | null
          page_count_en?: number | null
          pair_note_id?: string | null
          pdf_path?: string | null
          pdf_path_en?: string | null
          preview_images?: string[]
          price_inr?: number
          subject?: string
          thumbnail_url?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          concepts?: string | null
          cover_image_url?: string | null
          created_at?: string
          description?: string | null
          division?: string
          hidden?: boolean
          id?: string
          is_free?: boolean
          is_pro?: boolean
          language?: string
          page_count?: number | null
          page_count_en?: number | null
          pair_note_id?: string | null
          pdf_path?: string | null
          pdf_path_en?: string | null
          preview_images?: string[]
          price_inr?: number
          subject?: string
          thumbnail_url?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "notes_pair_note_id_fkey"
            columns: ["pair_note_id"]
            isOneToOne: false
            referencedRelation: "notes"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          email: string | null
          full_name: string | null
          id: string
          updated_at: string
          user_tag: string | null
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          id: string
          updated_at?: string
          user_tag?: string | null
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          updated_at?: string
          user_tag?: string | null
        }
        Relationships: []
      }
      purchases: {
        Row: {
          created_at: string
          id: string
          note_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          note_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          note_id?: string
          user_id?: string
        }
        Relationships: []
      }
      review_votes: {
        Row: {
          created_at: string
          id: string
          review_id: string
          user_id: string
          vote: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          review_id: string
          user_id: string
          vote: number
        }
        Update: {
          created_at?: string
          id?: string
          review_id?: string
          user_id?: string
          vote?: number
        }
        Relationships: [
          {
            foreignKeyName: "review_votes_review_id_fkey"
            columns: ["review_id"]
            isOneToOne: false
            referencedRelation: "reviews"
            referencedColumns: ["id"]
          },
        ]
      }
      reviews: {
        Row: {
          author_city: string | null
          author_name: string | null
          comment: string | null
          created_at: string
          headline: string | null
          helpful_count: number
          hidden: boolean
          id: string
          note_id: string
          rating: number
          unhelpful_count: number
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          author_city?: string | null
          author_name?: string | null
          comment?: string | null
          created_at?: string
          headline?: string | null
          helpful_count?: number
          hidden?: boolean
          id?: string
          note_id: string
          rating: number
          unhelpful_count?: number
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          author_city?: string | null
          author_name?: string | null
          comment?: string | null
          created_at?: string
          headline?: string | null
          helpful_count?: number
          hidden?: boolean
          id?: string
          note_id?: string
          rating?: number
          unhelpful_count?: number
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      revision_logs: {
        Row: {
          base_minutes: number
          chapter_name: string
          completed_at: string
          created_at: string
          id: string
          item_id: string
          overtime_minutes: number
          subject: string
          total_minutes_spent: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          base_minutes?: number
          chapter_name: string
          completed_at?: string
          created_at?: string
          id?: string
          item_id: string
          overtime_minutes?: number
          subject?: string
          total_minutes_spent?: number
          user_id: string
        }
        Update: {
          base_minutes?: number
          chapter_name?: string
          completed_at?: string
          created_at?: string
          id?: string
          item_id?: string
          overtime_minutes?: number
          subject?: string
          total_minutes_spent?: number
          user_id?: string
        }
        Relationships: []
      }
      subscriptions: {
        Row: {
          created_at: string
          expires_at: string
          id: string
          last_payment_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at: string
          id?: string
          last_payment_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          id?: string
          last_payment_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      public_profiles: {
        Row: {
          avatar_url: string | null
          full_name: string | null
          id: string | null
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          full_name?: string | null
          id?: string | null
        }
        Update: {
          avatar_url?: string | null
          full_name?: string | null
          id?: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      accept_council_invite: { Args: { _invite_id: string }; Returns: string }
      approve_council_join_request: {
        Args: { _request_id: string }
        Returns: string
      }
      find_council_by_tag: {
        Args: { _tag: string }
        Returns: {
          council_tag: string
          id: string
          member_count: number
          name: string
        }[]
      }
      find_player_by_tag: {
        Args: { _tag: string }
        Returns: {
          full_name: string
          id: string
          user_tag: string
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_council_leader: { Args: { _council_id: string }; Returns: boolean }
      is_council_member: { Args: { _council_id: string }; Returns: boolean }
    }
    Enums: {
      app_role: "admin" | "moderator" | "user"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "moderator", "user"],
    },
  },
} as const
