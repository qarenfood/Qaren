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
    PostgrestVersion: "14.15"
  }
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      click_outs: {
        Row: {
          app_installed: boolean | null
          comparison_id: string | null
          created_at: string
          id: string
          platform_id: string
          session_id: string
          used_deeplink: boolean | null
          user_id: string | null
        }
        Insert: {
          app_installed?: boolean | null
          comparison_id?: string | null
          created_at?: string
          id?: string
          platform_id: string
          session_id: string
          used_deeplink?: boolean | null
          user_id?: string | null
        }
        Update: {
          app_installed?: boolean | null
          comparison_id?: string | null
          created_at?: string
          id?: string
          platform_id?: string
          session_id?: string
          used_deeplink?: boolean | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "click_outs_comparison_id_fkey"
            columns: ["comparison_id"]
            isOneToOne: false
            referencedRelation: "comparisons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "click_outs_platform_id_fkey"
            columns: ["platform_id"]
            isOneToOne: false
            referencedRelation: "platforms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "click_outs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      comparisons: {
        Row: {
          basket: Json | null
          created_at: string
          default_platform_id: string | null
          id: string
          oldest_captured_at: string | null
          order_value_fils: number | null
          recommended_offer_id: string | null
          recommended_platform_id: string | null
          recommended_total_fils: number | null
          restaurant_id: string | null
          savings_vs_default_fils: number | null
          session_id: string
          user_id: string | null
        }
        Insert: {
          basket?: Json | null
          created_at?: string
          default_platform_id?: string | null
          id?: string
          oldest_captured_at?: string | null
          order_value_fils?: number | null
          recommended_offer_id?: string | null
          recommended_platform_id?: string | null
          recommended_total_fils?: number | null
          restaurant_id?: string | null
          savings_vs_default_fils?: number | null
          session_id: string
          user_id?: string | null
        }
        Update: {
          basket?: Json | null
          created_at?: string
          default_platform_id?: string | null
          id?: string
          oldest_captured_at?: string | null
          order_value_fils?: number | null
          recommended_offer_id?: string | null
          recommended_platform_id?: string | null
          recommended_total_fils?: number | null
          restaurant_id?: string | null
          savings_vs_default_fils?: number | null
          session_id?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "comparisons_default_platform_id_fkey"
            columns: ["default_platform_id"]
            isOneToOne: false
            referencedRelation: "platforms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comparisons_recommended_offer_id_fkey"
            columns: ["recommended_offer_id"]
            isOneToOne: false
            referencedRelation: "current_offers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comparisons_recommended_offer_id_fkey"
            columns: ["recommended_offer_id"]
            isOneToOne: false
            referencedRelation: "offers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comparisons_recommended_platform_id_fkey"
            columns: ["recommended_platform_id"]
            isOneToOne: false
            referencedRelation: "platforms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comparisons_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comparisons_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      events: {
        Row: {
          created_at: string
          id: string
          payload: Json
          session_id: string
          type: string
          user_id: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          payload?: Json
          session_id: string
          type: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          payload?: Json
          session_id?: string
          type?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "events_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      items: {
        Row: {
          canonical_key: string
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          name: string
          restaurant_id: string
          sort_order: number
        }
        Insert: {
          canonical_key: string
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
          restaurant_id: string
          sort_order?: number
        }
        Update: {
          canonical_key?: string
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
          restaurant_id?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "items_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      listing_observations: {
        Row: {
          captured_at: string
          captured_by: string | null
          delivery_fee_fils: number | null
          id: string
          is_available: boolean
          listing_id: string
          min_order_fils: number | null
          note: string | null
          service_fee_bps: number | null
          small_order_fee_fils: number | null
          small_order_threshold_fils: number | null
        }
        Insert: {
          captured_at?: string
          captured_by?: string | null
          delivery_fee_fils?: number | null
          id?: string
          is_available?: boolean
          listing_id: string
          min_order_fils?: number | null
          note?: string | null
          service_fee_bps?: number | null
          small_order_fee_fils?: number | null
          small_order_threshold_fils?: number | null
        }
        Update: {
          captured_at?: string
          captured_by?: string | null
          delivery_fee_fils?: number | null
          id?: string
          is_available?: boolean
          listing_id?: string
          min_order_fils?: number | null
          note?: string | null
          service_fee_bps?: number | null
          small_order_fee_fils?: number | null
          small_order_threshold_fils?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "listing_observations_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      listings: {
        Row: {
          created_at: string
          id: string
          platform_id: string
          platform_url: string | null
          restaurant_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          platform_id: string
          platform_url?: string | null
          restaurant_id: string
        }
        Update: {
          created_at?: string
          id?: string
          platform_id?: string
          platform_url?: string | null
          restaurant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "listings_platform_id_fkey"
            columns: ["platform_id"]
            isOneToOne: false
            referencedRelation: "platforms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "listings_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
        ]
      }
      offer_observations: {
        Row: {
          captured_at: string
          captured_by: string | null
          id: string
          is_live: boolean
          note: string | null
          offer_id: string
        }
        Insert: {
          captured_at?: string
          captured_by?: string | null
          id?: string
          is_live?: boolean
          note?: string | null
          offer_id: string
        }
        Update: {
          captured_at?: string
          captured_by?: string | null
          id?: string
          is_live?: boolean
          note?: string | null
          offer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "offer_observations_offer_id_fkey"
            columns: ["offer_id"]
            isOneToOne: false
            referencedRelation: "current_offers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "offer_observations_offer_id_fkey"
            columns: ["offer_id"]
            isOneToOne: false
            referencedRelation: "offers"
            referencedColumns: ["id"]
          },
        ]
      }
      offers: {
        Row: {
          code: string | null
          created_at: string
          ends_at: string | null
          first_order_only: boolean
          id: string
          listing_id: string | null
          max_discount_fils: number | null
          min_spend_fils: number | null
          payment_method_bound: string | null
          platform_id: string
          source: string | null
          terms_text: string | null
          terms_url: string | null
          title: string | null
          type: string
          value: number | null
        }
        Insert: {
          code?: string | null
          created_at?: string
          ends_at?: string | null
          first_order_only?: boolean
          id?: string
          listing_id?: string | null
          max_discount_fils?: number | null
          min_spend_fils?: number | null
          payment_method_bound?: string | null
          platform_id: string
          source?: string | null
          terms_text?: string | null
          terms_url?: string | null
          title?: string | null
          type: string
          value?: number | null
        }
        Update: {
          code?: string | null
          created_at?: string
          ends_at?: string | null
          first_order_only?: boolean
          id?: string
          listing_id?: string | null
          max_discount_fils?: number | null
          min_spend_fils?: number | null
          payment_method_bound?: string | null
          platform_id?: string
          source?: string | null
          terms_text?: string | null
          terms_url?: string | null
          title?: string | null
          type?: string
          value?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "offers_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "offers_platform_id_fkey"
            columns: ["platform_id"]
            isOneToOne: false
            referencedRelation: "platforms"
            referencedColumns: ["id"]
          },
        ]
      }
      platforms: {
        Row: {
          app_scheme: string | null
          created_at: string
          id: string
          is_active: boolean
          logo_url: string | null
          name: string
          prices_include_vat: boolean
          slug: string
          sort_order: number
          universal_link_template: string | null
          web_url_template: string | null
        }
        Insert: {
          app_scheme?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          logo_url?: string | null
          name: string
          prices_include_vat?: boolean
          slug: string
          sort_order?: number
          universal_link_template?: string | null
          web_url_template?: string | null
        }
        Update: {
          app_scheme?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          logo_url?: string | null
          name?: string
          prices_include_vat?: boolean
          slug?: string
          sort_order?: number
          universal_link_template?: string | null
          web_url_template?: string | null
        }
        Relationships: []
      }
      price_observations: {
        Row: {
          captured_at: string
          captured_by: string | null
          id: string
          is_available: boolean
          item_id: string
          listing_id: string
          note: string | null
          price_fils: number | null
        }
        Insert: {
          captured_at?: string
          captured_by?: string | null
          id?: string
          is_available?: boolean
          item_id: string
          listing_id: string
          note?: string | null
          price_fils?: number | null
        }
        Update: {
          captured_at?: string
          captured_by?: string | null
          id?: string
          is_available?: boolean
          item_id?: string
          listing_id?: string
          note?: string | null
          price_fils?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "price_observations_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "price_observations_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      restaurants: {
        Row: {
          created_at: string
          cuisine: string | null
          id: string
          is_active: boolean
          name: string
          notes: string | null
          zone_id: string
        }
        Insert: {
          created_at?: string
          cuisine?: string | null
          id?: string
          is_active?: boolean
          name: string
          notes?: string | null
          zone_id: string
        }
        Update: {
          created_at?: string
          cuisine?: string | null
          id?: string
          is_active?: boolean
          name?: string
          notes?: string | null
          zone_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "restaurants_zone_id_fkey"
            columns: ["zone_id"]
            isOneToOne: false
            referencedRelation: "zones"
            referencedColumns: ["id"]
          },
        ]
      }
      subscriptions: {
        Row: {
          billing_period: string | null
          captured_at: string
          id: string
          is_active: boolean
          name: string
          platform_id: string
          price_fils: number | null
          published_benefit_json: Json
          source_url: string
        }
        Insert: {
          billing_period?: string | null
          captured_at?: string
          id?: string
          is_active?: boolean
          name: string
          platform_id: string
          price_fils?: number | null
          published_benefit_json: Json
          source_url: string
        }
        Update: {
          billing_period?: string | null
          captured_at?: string
          id?: string
          is_active?: boolean
          name?: string
          platform_id?: string
          price_fils?: number | null
          published_benefit_json?: Json
          source_url?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_platform_id_fkey"
            columns: ["platform_id"]
            isOneToOne: false
            referencedRelation: "platforms"
            referencedColumns: ["id"]
          },
        ]
      }
      user_profiles: {
        Row: {
          created_at: string
          default_platform_id: string | null
          id: string
          push_token: string | null
          updated_at: string
          zone_id: string | null
        }
        Insert: {
          created_at?: string
          default_platform_id?: string | null
          id: string
          push_token?: string | null
          updated_at?: string
          zone_id?: string | null
        }
        Update: {
          created_at?: string
          default_platform_id?: string | null
          id?: string
          push_token?: string | null
          updated_at?: string
          zone_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "user_profiles_default_platform_id_fkey"
            columns: ["default_platform_id"]
            isOneToOne: false
            referencedRelation: "platforms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_profiles_zone_id_fkey"
            columns: ["zone_id"]
            isOneToOne: false
            referencedRelation: "zones"
            referencedColumns: ["id"]
          },
        ]
      }
      user_subscriptions: {
        Row: {
          declared_at: string
          subscription_id: string
          user_id: string
        }
        Insert: {
          declared_at?: string
          subscription_id: string
          user_id: string
        }
        Update: {
          declared_at?: string
          subscription_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_subscriptions_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "subscriptions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_subscriptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      zones: {
        Row: {
          address: string | null
          city: string
          created_at: string
          id: string
          is_active: boolean
          latitude: number | null
          longitude: number | null
          name: string
          slug: string
        }
        Insert: {
          address?: string | null
          city?: string
          created_at?: string
          id?: string
          is_active?: boolean
          latitude?: number | null
          longitude?: number | null
          name: string
          slug: string
        }
        Update: {
          address?: string | null
          city?: string
          created_at?: string
          id?: string
          is_active?: boolean
          latitude?: number | null
          longitude?: number | null
          name?: string
          slug?: string
        }
        Relationships: []
      }
    }
    Views: {
      current_listings: {
        Row: {
          captured_at: string | null
          delivery_fee_fils: number | null
          is_available: boolean | null
          listing_id: string | null
          min_order_fils: number | null
          service_fee_bps: number | null
          small_order_fee_fils: number | null
          small_order_threshold_fils: number | null
        }
        Relationships: [
          {
            foreignKeyName: "listing_observations_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      current_offers: {
        Row: {
          code: string | null
          created_at: string | null
          ends_at: string | null
          first_order_only: boolean | null
          id: string | null
          last_seen_at: string | null
          listing_id: string | null
          max_discount_fils: number | null
          min_spend_fils: number | null
          payment_method_bound: string | null
          platform_id: string | null
          source: string | null
          terms_text: string | null
          terms_url: string | null
          title: string | null
          type: string | null
          value: number | null
        }
        Relationships: [
          {
            foreignKeyName: "offers_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "offers_platform_id_fkey"
            columns: ["platform_id"]
            isOneToOne: false
            referencedRelation: "platforms"
            referencedColumns: ["id"]
          },
        ]
      }
      current_prices: {
        Row: {
          captured_at: string | null
          is_available: boolean | null
          item_id: string | null
          listing_id: string | null
          price_fils: number | null
        }
        Relationships: [
          {
            foreignKeyName: "price_observations_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "price_observations_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      [_ in never]: never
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const
