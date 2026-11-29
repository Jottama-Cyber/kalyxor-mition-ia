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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      assets: {
        Row: {
          asset_type: string
          bucket_id: string
          checksum: string | null
          created_at: string
          created_by: string
          file_name: string
          id: string
          metadata: Json
          mime_type: string | null
          project_id: string | null
          scene_id: string | null
          size_bytes: number | null
          storage_path: string
          workspace_id: string
        }
        Insert: {
          asset_type: string
          bucket_id: string
          checksum?: string | null
          created_at?: string
          created_by: string
          file_name: string
          id?: string
          metadata?: Json
          mime_type?: string | null
          project_id?: string | null
          scene_id?: string | null
          size_bytes?: number | null
          storage_path: string
          workspace_id: string
        }
        Update: {
          asset_type?: string
          bucket_id?: string
          checksum?: string | null
          created_at?: string
          created_by?: string
          file_name?: string
          id?: string
          metadata?: Json
          mime_type?: string | null
          project_id?: string | null
          scene_id?: string | null
          size_bytes?: number | null
          storage_path?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "assets_project_id_workspace_id_fkey"
            columns: ["project_id", "workspace_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id", "workspace_id"]
          },
          {
            foreignKeyName: "assets_scene_id_workspace_id_project_id_fkey"
            columns: ["scene_id", "workspace_id", "project_id"]
            isOneToOne: false
            referencedRelation: "scenes"
            referencedColumns: ["id", "workspace_id", "project_id"]
          },
        ]
      }
      generation_jobs: {
        Row: {
          agent_key: string | null
          attempts: number
          created_at: string
          error_message: string | null
          finished_at: string | null
          id: string
          idempotency_key: string | null
          input_data: Json
          job_type: string
          max_attempts: number
          model: string | null
          output_data: Json | null
          project_id: string | null
          provider: string | null
          requested_by: string | null
          scene_id: string | null
          started_at: string | null
          status: string
          updated_at: string
          workspace_id: string
        }
        Insert: {
          agent_key?: string | null
          attempts?: number
          created_at?: string
          error_message?: string | null
          finished_at?: string | null
          id?: string
          idempotency_key?: string | null
          input_data?: Json
          job_type: string
          max_attempts?: number
          model?: string | null
          output_data?: Json | null
          project_id?: string | null
          provider?: string | null
          requested_by?: string | null
          scene_id?: string | null
          started_at?: string | null
          status?: string
          updated_at?: string
          workspace_id: string
        }
        Update: {
          agent_key?: string | null
          attempts?: number
          created_at?: string
          error_message?: string | null
          finished_at?: string | null
          id?: string
          idempotency_key?: string | null
          input_data?: Json
          job_type?: string
          max_attempts?: number
          model?: string | null
          output_data?: Json | null
          project_id?: string | null
          provider?: string | null
          requested_by?: string | null
          scene_id?: string | null
          started_at?: string | null
          status?: string
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "generation_jobs_project_id_workspace_id_fkey"
            columns: ["project_id", "workspace_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id", "workspace_id"]
          },
          {
            foreignKeyName: "generation_jobs_scene_id_workspace_id_project_id_fkey"
            columns: ["scene_id", "workspace_id", "project_id"]
            isOneToOne: false
            referencedRelation: "scenes"
            referencedColumns: ["id", "workspace_id", "project_id"]
          },
        ]
      }
      job_events: {
        Row: {
          created_at: string
          event_data: Json
          event_type: string
          id: string
          job_id: string
          message: string | null
          workspace_id: string
        }
        Insert: {
          created_at?: string
          event_data?: Json
          event_type: string
          id?: string
          job_id: string
          message?: string | null
          workspace_id: string
        }
        Update: {
          created_at?: string
          event_data?: Json
          event_type?: string
          id?: string
          job_id?: string
          message?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "job_events_job_id_workspace_id_fkey"
            columns: ["job_id", "workspace_id"]
            isOneToOne: false
            referencedRelation: "generation_jobs"
            referencedColumns: ["id", "workspace_id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          display_name: string
          id: string
          preferences: Json
          updated_at: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string
          id: string
          preferences?: Json
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string
          id?: string
          preferences?: Json
          updated_at?: string
        }
        Relationships: []
      }
      projects: {
        Row: {
          created_at: string
          created_by: string
          description: string | null
          format: string
          id: string
          language: string
          metadata: Json
          status: string
          target_duration_seconds: number | null
          title: string
          updated_at: string
          workspace_id: string
        }
        Insert: {
          created_at?: string
          created_by: string
          description?: string | null
          format?: string
          id?: string
          language?: string
          metadata?: Json
          status?: string
          target_duration_seconds?: number | null
          title: string
          updated_at?: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          created_by?: string
          description?: string | null
          format?: string
          id?: string
          language?: string
          metadata?: Json
          status?: string
          target_duration_seconds?: number | null
          title?: string
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "projects_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      scenes: {
        Row: {
          continuity_notes: string | null
          created_at: string
          duration_seconds: number | null
          id: string
          metadata: Json
          narration_text: string | null
          order_index: number
          project_id: string
          script_id: string | null
          status: string
          title: string
          updated_at: string
          visual_prompt: string | null
          workspace_id: string
        }
        Insert: {
          continuity_notes?: string | null
          created_at?: string
          duration_seconds?: number | null
          id?: string
          metadata?: Json
          narration_text?: string | null
          order_index: number
          project_id: string
          script_id?: string | null
          status?: string
          title: string
          updated_at?: string
          visual_prompt?: string | null
          workspace_id: string
        }
        Update: {
          continuity_notes?: string | null
          created_at?: string
          duration_seconds?: number | null
          id?: string
          metadata?: Json
          narration_text?: string | null
          order_index?: number
          project_id?: string
          script_id?: string | null
          status?: string
          title?: string
          updated_at?: string
          visual_prompt?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "scenes_project_id_workspace_id_fkey"
            columns: ["project_id", "workspace_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id", "workspace_id"]
          },
          {
            foreignKeyName: "scenes_script_id_workspace_id_project_id_fkey"
            columns: ["script_id", "workspace_id", "project_id"]
            isOneToOne: false
            referencedRelation: "scripts"
            referencedColumns: ["id", "workspace_id", "project_id"]
          },
        ]
      }
      scripts: {
        Row: {
          content: string
          created_at: string
          created_by: string
          id: string
          language: string
          project_id: string
          status: string
          title: string
          version_number: number
          workspace_id: string
        }
        Insert: {
          content: string
          created_at?: string
          created_by: string
          id?: string
          language?: string
          project_id: string
          status?: string
          title?: string
          version_number: number
          workspace_id: string
        }
        Update: {
          content?: string
          created_at?: string
          created_by?: string
          id?: string
          language?: string
          project_id?: string
          status?: string
          title?: string
          version_number?: number
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "scripts_project_id_workspace_id_fkey"
            columns: ["project_id", "workspace_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id", "workspace_id"]
          },
        ]
      }
      workspace_members: {
        Row: {
          created_at: string
          id: string
          joined_at: string
          role: string
          status: string
          user_id: string
          workspace_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          joined_at?: string
          role: string
          status?: string
          user_id: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          id?: string
          joined_at?: string
          role?: string
          status?: string
          user_id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_members_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      workspaces: {
        Row: {
          created_at: string
          id: string
          name: string
          owner_id: string
          settings: Json
          status: string
          updated_at: string
          workspace_type: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          owner_id: string
          settings?: Json
          status?: string
          updated_at?: string
          workspace_type?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          owner_id?: string
          settings?: Json
          status?: string
          updated_at?: string
          workspace_type?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      append_scene: {
        Args: {
          p_continuity_notes: string
          p_duration_seconds: number
          p_narration_text: string
          p_project_id: string
          p_title: string
          p_visual_prompt: string
          p_workspace_id: string
        }
        Returns: string
      }
      create_project: {
        Args: {
          p_description?: string
          p_format?: string
          p_initial_idea?: string
          p_language?: string
          p_target_duration_seconds?: number
          p_title: string
          p_workspace_id: string
        }
        Returns: string
      }
      create_script_version: {
        Args: {
          p_content: string
          p_language?: string
          p_project_id: string
          p_title: string
        }
        Returns: string
      }
      has_workspace_role: {
        Args: { p_roles: string[]; p_workspace_id: string }
        Returns: boolean
      }
      is_workspace_member: {
        Args: { p_workspace_id: string }
        Returns: boolean
      }
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
