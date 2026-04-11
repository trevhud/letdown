export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: '13.0.5';
  };
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: {
        Args: {
          extensions?: Json;
          operationName?: string;
          query?: string;
          variables?: Json;
        };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      account_rotation_state: {
        Row: {
          current_index: number | null;
          last_used_at: string | null;
          platform: string;
        };
        Insert: {
          current_index?: number | null;
          last_used_at?: string | null;
          platform: string;
        };
        Update: {
          current_index?: number | null;
          last_used_at?: string | null;
          platform?: string;
        };
        Relationships: [];
      };
      automation_config: {
        Row: {
          key: string;
          updated_at: string | null;
          value: string;
        };
        Insert: {
          key: string;
          updated_at?: string | null;
          value: string;
        };
        Update: {
          key?: string;
          updated_at?: string | null;
          value?: string;
        };
        Relationships: [];
      };
      automation_schedules: {
        Row: {
          batch_size: number | null;
          cron_schedule: string | null;
          enabled: boolean | null;
          id: string;
          jitter_enabled: boolean | null;
          jitter_max_seconds: number | null;
          jitter_min_seconds: number | null;
          job_name: string;
          last_run_at: string | null;
          next_run_at: string | null;
          schedule_times:
            | Database['public']['CompositeTypes']['schedule_time'][]
            | null;
          total_runs: number | null;
          updated_at: string | null;
          updated_by: string | null;
        };
        Insert: {
          batch_size?: number | null;
          cron_schedule?: string | null;
          enabled?: boolean | null;
          id?: string;
          jitter_enabled?: boolean | null;
          jitter_max_seconds?: number | null;
          jitter_min_seconds?: number | null;
          job_name: string;
          last_run_at?: string | null;
          next_run_at?: string | null;
          schedule_times?:
            | Database['public']['CompositeTypes']['schedule_time'][]
            | null;
          total_runs?: number | null;
          updated_at?: string | null;
          updated_by?: string | null;
        };
        Update: {
          batch_size?: number | null;
          cron_schedule?: string | null;
          enabled?: boolean | null;
          id?: string;
          jitter_enabled?: boolean | null;
          jitter_max_seconds?: number | null;
          jitter_min_seconds?: number | null;
          job_name?: string;
          last_run_at?: string | null;
          next_run_at?: string | null;
          schedule_times?:
            | Database['public']['CompositeTypes']['schedule_time'][]
            | null;
          total_runs?: number | null;
          updated_at?: string | null;
          updated_by?: string | null;
        };
        Relationships: [];
      };
      clicks: {
        Row: {
          clicked_at: string | null;
          id: string;
          post_id: string | null;
          referrer: string | null;
          scroll_depth: number | null;
          session_id: string;
          time_on_page: number | null;
          user_agent: string | null;
          utm_account: string | null;
          utm_model: string | null;
          utm_source: string | null;
          utm_variant: string | null;
        };
        Insert: {
          clicked_at?: string | null;
          id?: string;
          post_id?: string | null;
          referrer?: string | null;
          scroll_depth?: number | null;
          session_id: string;
          time_on_page?: number | null;
          user_agent?: string | null;
          utm_account?: string | null;
          utm_model?: string | null;
          utm_source?: string | null;
          utm_variant?: string | null;
        };
        Update: {
          clicked_at?: string | null;
          id?: string;
          post_id?: string | null;
          referrer?: string | null;
          scroll_depth?: number | null;
          session_id?: string;
          time_on_page?: number | null;
          user_agent?: string | null;
          utm_account?: string | null;
          utm_model?: string | null;
          utm_source?: string | null;
          utm_variant?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'clicks_post_id_fkey';
            columns: ['post_id'];
            isOneToOne: false;
            referencedRelation: 'posts';
            referencedColumns: ['id'];
          },
        ];
      };
      config: {
        Row: {
          key: string;
          updated_at: string | null;
          value: Json;
        };
        Insert: {
          key: string;
          updated_at?: string | null;
          value: Json;
        };
        Update: {
          key?: string;
          updated_at?: string | null;
          value?: Json;
        };
        Relationships: [];
      };
      content_generation_queue: {
        Row: {
          attempts: number | null;
          completed_at: string | null;
          created_at: string | null;
          error_message: string | null;
          id: string;
          max_attempts: number | null;
          priority: number | null;
          result: Json | null;
          sentiment: string;
          started_at: string | null;
          status: string;
          topic: string;
          topic_id: string | null;
        };
        Insert: {
          attempts?: number | null;
          completed_at?: string | null;
          created_at?: string | null;
          error_message?: string | null;
          id?: string;
          max_attempts?: number | null;
          priority?: number | null;
          result?: Json | null;
          sentiment: string;
          started_at?: string | null;
          status?: string;
          topic: string;
          topic_id?: string | null;
        };
        Update: {
          attempts?: number | null;
          completed_at?: string | null;
          created_at?: string | null;
          error_message?: string | null;
          id?: string;
          max_attempts?: number | null;
          priority?: number | null;
          result?: Json | null;
          sentiment?: string;
          started_at?: string | null;
          status?: string;
          topic?: string;
          topic_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'content_generation_queue_topic_id_fkey';
            columns: ['topic_id'];
            isOneToOne: false;
            referencedRelation: 'trending_topics';
            referencedColumns: ['id'];
          },
        ];
      };
      donations: {
        Row: {
          amount: number;
          created_at: string | null;
          currency: string;
          donor_email: string | null;
          id: string;
          post_id: string | null;
          status: string;
          stripe_session_id: string;
        };
        Insert: {
          amount: number;
          created_at?: string | null;
          currency?: string;
          donor_email?: string | null;
          id?: string;
          post_id?: string | null;
          status?: string;
          stripe_session_id: string;
        };
        Update: {
          amount?: number;
          created_at?: string | null;
          currency?: string;
          donor_email?: string | null;
          id?: string;
          post_id?: string | null;
          status?: string;
          stripe_session_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'donations_post_id_fkey';
            columns: ['post_id'];
            isOneToOne: false;
            referencedRelation: 'posts';
            referencedColumns: ['id'];
          },
        ];
      };
      dry_run_posts: {
        Row: {
          account_name: string;
          content_id: string | null;
          created_at: string | null;
          id: string;
          platform: string;
          preview_data: Json | null;
        };
        Insert: {
          account_name: string;
          content_id?: string | null;
          created_at?: string | null;
          id?: string;
          platform: string;
          preview_data?: Json | null;
        };
        Update: {
          account_name?: string;
          content_id?: string | null;
          created_at?: string | null;
          id?: string;
          platform?: string;
          preview_data?: Json | null;
        };
        Relationships: [
          {
            foreignKeyName: 'dry_run_posts_content_id_fkey';
            columns: ['content_id'];
            isOneToOne: false;
            referencedRelation: 'generated_content';
            referencedColumns: ['id'];
          },
        ];
      };
      engagements: {
        Row: {
          created_at: string | null;
          id: string;
          platform_data: Json | null;
          post_id: string | null;
          type: string;
        };
        Insert: {
          created_at?: string | null;
          id?: string;
          platform_data?: Json | null;
          post_id?: string | null;
          type: string;
        };
        Update: {
          created_at?: string | null;
          id?: string;
          platform_data?: Json | null;
          post_id?: string | null;
          type?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'engagements_post_id_fkey';
            columns: ['post_id'];
            isOneToOne: false;
            referencedRelation: 'posts';
            referencedColumns: ['id'];
          },
        ];
      };
      facebook_pages: {
        Row: {
          access_token: string;
          category: string | null;
          created_at: string | null;
          id: string;
          last_post_at: string | null;
          page_id: string;
          page_name: string;
          paired_page_id: string | null;
          posts_count: number | null;
          posts_today: number | null;
          sentiment_bias: string | null;
          status: string | null;
          token_expires_at: string | null;
        };
        Insert: {
          access_token: string;
          category?: string | null;
          created_at?: string | null;
          id?: string;
          last_post_at?: string | null;
          page_id: string;
          page_name: string;
          paired_page_id?: string | null;
          posts_count?: number | null;
          posts_today?: number | null;
          sentiment_bias?: string | null;
          status?: string | null;
          token_expires_at?: string | null;
        };
        Update: {
          access_token?: string;
          category?: string | null;
          created_at?: string | null;
          id?: string;
          last_post_at?: string | null;
          page_id?: string;
          page_name?: string;
          paired_page_id?: string | null;
          posts_count?: number | null;
          posts_today?: number | null;
          sentiment_bias?: string | null;
          status?: string | null;
          token_expires_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'facebook_pages_paired_page_id_fkey';
            columns: ['paired_page_id'];
            isOneToOne: false;
            referencedRelation: 'facebook_pages';
            referencedColumns: ['id'];
          },
        ];
      };
      facebook_tokens: {
        Row: {
          access_token: string;
          expires_at: string;
          id: string;
          last_refreshed_at: string | null;
          page_id: string;
          status: string | null;
        };
        Insert: {
          access_token: string;
          expires_at: string;
          id?: string;
          last_refreshed_at?: string | null;
          page_id: string;
          status?: string | null;
        };
        Update: {
          access_token?: string;
          expires_at?: string;
          id?: string;
          last_refreshed_at?: string | null;
          page_id?: string;
          status?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'facebook_tokens_page_id_fkey';
            columns: ['page_id'];
            isOneToOne: false;
            referencedRelation: 'facebook_pages';
            referencedColumns: ['page_id'];
          },
        ];
      };
      generated_content: {
        Row: {
          ai_model: string | null;
          ai_provider: string | null;
          ai_temperature: number | null;
          created_at: string | null;
          explainer_text: string | null;
          headline: string;
          id: string;
          image_attribution: string | null;
          image_license: string | null;
          image_license_url: string | null;
          image_source: string | null;
          image_url: string | null;
          manipulation_tactics: string[] | null;
          person_mentioned: string | null;
          prompt_variant: string | null;
          replicate_url: string | null;
          reviewed_at: string | null;
          reviewed_by: string | null;
          sentiment: string;
          slug: string | null;
          source_url: string | null;
          sources: Json | null;
          status: string | null;
          topic_id: string | null;
        };
        Insert: {
          ai_model?: string | null;
          ai_provider?: string | null;
          ai_temperature?: number | null;
          created_at?: string | null;
          explainer_text?: string | null;
          headline: string;
          id?: string;
          image_attribution?: string | null;
          image_license?: string | null;
          image_license_url?: string | null;
          image_source?: string | null;
          image_url?: string | null;
          manipulation_tactics?: string[] | null;
          person_mentioned?: string | null;
          prompt_variant?: string | null;
          replicate_url?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          sentiment: string;
          slug?: string | null;
          source_url?: string | null;
          sources?: Json | null;
          status?: string | null;
          topic_id?: string | null;
        };
        Update: {
          ai_model?: string | null;
          ai_provider?: string | null;
          ai_temperature?: number | null;
          created_at?: string | null;
          explainer_text?: string | null;
          headline?: string;
          id?: string;
          image_attribution?: string | null;
          image_license?: string | null;
          image_license_url?: string | null;
          image_source?: string | null;
          image_url?: string | null;
          manipulation_tactics?: string[] | null;
          person_mentioned?: string | null;
          prompt_variant?: string | null;
          replicate_url?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          sentiment?: string;
          slug?: string | null;
          source_url?: string | null;
          sources?: Json | null;
          status?: string | null;
          topic_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'generated_content_topic_id_fkey';
            columns: ['topic_id'];
            isOneToOne: false;
            referencedRelation: 'trending_topics';
            referencedColumns: ['id'];
          },
        ];
      };
      posts: {
        Row: {
          account_id: string | null;
          account_name: string;
          content_id: string | null;
          created_at: string | null;
          id: string;
          page_id: string | null;
          platform: string;
          platform_post_id: string | null;
          post_url: string | null;
          posted_at: string | null;
          status: string;
          utm_account: string | null;
          utm_model: string | null;
          utm_source: string | null;
          utm_variant: string | null;
        };
        Insert: {
          account_id?: string | null;
          account_name: string;
          content_id?: string | null;
          created_at?: string | null;
          id?: string;
          page_id?: string | null;
          platform: string;
          platform_post_id?: string | null;
          post_url?: string | null;
          posted_at?: string | null;
          status?: string;
          utm_account?: string | null;
          utm_model?: string | null;
          utm_source?: string | null;
          utm_variant?: string | null;
        };
        Update: {
          account_id?: string | null;
          account_name?: string;
          content_id?: string | null;
          created_at?: string | null;
          id?: string;
          page_id?: string | null;
          platform?: string;
          platform_post_id?: string | null;
          post_url?: string | null;
          posted_at?: string | null;
          status?: string;
          utm_account?: string | null;
          utm_model?: string | null;
          utm_source?: string | null;
          utm_variant?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'posts_content_id_fkey';
            columns: ['content_id'];
            isOneToOne: false;
            referencedRelation: 'generated_content';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'posts_page_id_fkey';
            columns: ['page_id'];
            isOneToOne: false;
            referencedRelation: 'facebook_pages';
            referencedColumns: ['page_id'];
          },
        ];
      };
      trending_topics: {
        Row: {
          contention_score: number | null;
          contention_type: string | null;
          created_at: string | null;
          engagement_score: number | null;
          fetched_at: string | null;
          has_absolutes: boolean | null;
          has_emotional_triggers: boolean | null;
          has_us_vs_them: boolean | null;
          id: string;
          is_debunked: boolean | null;
          sentiment_bias: string | null;
          sentiment_score: number | null;
          source: string;
          source_url: string | null;
          topic: string;
        };
        Insert: {
          contention_score?: number | null;
          contention_type?: string | null;
          created_at?: string | null;
          engagement_score?: number | null;
          fetched_at?: string | null;
          has_absolutes?: boolean | null;
          has_emotional_triggers?: boolean | null;
          has_us_vs_them?: boolean | null;
          id?: string;
          is_debunked?: boolean | null;
          sentiment_bias?: string | null;
          sentiment_score?: number | null;
          source: string;
          source_url?: string | null;
          topic: string;
        };
        Update: {
          contention_score?: number | null;
          contention_type?: string | null;
          created_at?: string | null;
          engagement_score?: number | null;
          fetched_at?: string | null;
          has_absolutes?: boolean | null;
          has_emotional_triggers?: boolean | null;
          has_us_vs_them?: boolean | null;
          id?: string;
          is_debunked?: boolean | null;
          sentiment_bias?: string | null;
          sentiment_score?: number | null;
          source?: string;
          source_url?: string | null;
          topic?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      build_cron_schedule: {
        Args: { p_days_of_week: number[]; p_hour: number; p_minute: number };
        Returns: string;
      };
      cleanup_old_queue_items: {
        Args: Record<PropertyKey, never>;
        Returns: undefined;
      };
      is_admin: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      update_cron_schedule: {
        Args:
          | { p_cron_schedule: string; p_enabled: boolean; p_job_name: string }
          | {
              p_enabled: boolean;
              p_job_name: string;
              p_schedule_times: Database['public']['CompositeTypes']['schedule_time'][];
            };
        Returns: undefined;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      schedule_time: {
        hour: number | null;
        minute: number | null;
        days_of_week: number[] | null;
      };
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<
  keyof Database,
  'public'
>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] &
        DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] &
        DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema['Tables']
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema['Tables']
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema['Enums']
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema['CompositeTypes']
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const;
