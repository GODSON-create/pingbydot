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
      account_subscriptions: {
        Row: {
          billing_cycle: string
          expires_at: string | null
          started_at: string
          status: string
          tier: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          billing_cycle?: string
          expires_at?: string | null
          started_at?: string
          status?: string
          tier?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          billing_cycle?: string
          expires_at?: string | null
          started_at?: string
          status?: string
          tier?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "account_subscriptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      account_verifications: {
        Row: {
          business_id: string | null
          created_at: string
          evidence_url: string | null
          expires_at: string | null
          id: string
          organization_name: string
          pathway_type: string
          reviewed_at: string | null
          reviewer_id: string | null
          reviewer_note: string
          status: string
          submission_note: string
          updated_at: string
          user_id: string
          verification_domain: string
          verified_at: string | null
          verified_display_name: string | null
        }
        ComputedFields: never
        Insert: {
          business_id?: string | null
          created_at?: string
          evidence_url?: string | null
          expires_at?: string | null
          id?: string
          organization_name?: string
          pathway_type: string
          reviewed_at?: string | null
          reviewer_id?: string | null
          reviewer_note?: string
          status?: string
          submission_note?: string
          updated_at?: string
          user_id: string
          verification_domain: string
          verified_at?: string | null
          verified_display_name?: string | null
        }
        Update: {
          business_id?: string | null
          created_at?: string
          evidence_url?: string | null
          expires_at?: string | null
          id?: string
          organization_name?: string
          pathway_type?: string
          reviewed_at?: string | null
          reviewer_id?: string | null
          reviewer_note?: string
          status?: string
          submission_note?: string
          updated_at?: string
          user_id?: string
          verification_domain?: string
          verified_at?: string | null
          verified_display_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "account_verifications_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "business_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "account_verifications_reviewer_id_fkey"
            columns: ["reviewer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "account_verifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ad_campaigns: {
        Row: {
          billing_approved: boolean
          budget_currency: string
          budget_minor: number
          business_id: string
          created_at: string
          created_by: string
          ends_at: string | null
          id: string
          placement: string
          starts_at: string | null
          status: string
          target_interests: string[]
          target_regions: string[]
          target_url: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          billing_approved?: boolean
          budget_currency?: string
          budget_minor: number
          business_id: string
          created_at?: string
          created_by: string
          ends_at?: string | null
          id?: string
          placement: string
          starts_at?: string | null
          status?: string
          target_interests?: string[]
          target_regions?: string[]
          target_url?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          billing_approved?: boolean
          budget_currency?: string
          budget_minor?: number
          business_id?: string
          created_at?: string
          created_by?: string
          ends_at?: string | null
          id?: string
          placement?: string
          starts_at?: string | null
          status?: string
          target_interests?: string[]
          target_regions?: string[]
          target_url?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ad_campaigns_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "business_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ad_campaigns_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ad_reports: {
        Row: {
          campaign_id: string
          created_at: string
          details: string
          id: string
          reason: string
          reporter_id: string
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          created_at?: string
          details?: string
          id?: string
          reason: string
          reporter_id: string
        }
        Update: {
          campaign_id?: string
          created_at?: string
          details?: string
          id?: string
          reason?: string
          reporter_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ad_reports_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "ad_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ad_reports_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_appointments: {
        Row: {
          appointed_at: string
          appointed_by: string | null
          appointment_reason: string
          id: string
          revocation_reason: string
          revoked_at: string | null
          revoked_by: string | null
          role: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          appointed_at?: string
          appointed_by?: string | null
          appointment_reason?: string
          id?: string
          revocation_reason?: string
          revoked_at?: string | null
          revoked_by?: string | null
          role: string
          status?: string
          user_id: string
        }
        Update: {
          appointed_at?: string
          appointed_by?: string | null
          appointment_reason?: string
          id?: string
          revocation_reason?: string
          revoked_at?: string | null
          revoked_by?: string | null
          role?: string
          status?: string
          user_id?: string
        }
        Relationships: []
      }
      admin_role_permissions: {
        Row: {
          created_at: string
          description: string
          permission: string
          role: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          permission: string
          role: string
        }
        Update: {
          created_at?: string
          description?: string
          permission?: string
          role?: string
        }
        Relationships: []
      }
      admin_user_permissions: {
        Row: {
          created_at: string
          effect: string
          granted_by: string | null
          id: string
          permission: string
          reason: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          effect: string
          granted_by?: string | null
          id?: string
          permission: string
          reason?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          effect?: string
          granted_by?: string | null
          id?: string
          permission?: string
          reason?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      api_rate_limits: {
        Row: {
          bucket_key: string
          request_count: number
          window_started_at: string
        }
        ComputedFields: never
        Insert: {
          bucket_key: string
          request_count?: number
          window_started_at?: string
        }
        Update: {
          bucket_key?: string
          request_count?: number
          window_started_at?: string
        }
        Relationships: []
      }
      app_feature_flags: {
        Row: {
          config: NonNullable<Json>
          enabled: boolean
          key: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          config?: NonNullable<Json>
          enabled?: boolean
          key: string
          updated_at?: string
        }
        Update: {
          config?: NonNullable<Json>
          enabled?: boolean
          key?: string
          updated_at?: string
        }
        Relationships: []
      }
      boost_campaign_events: {
        Row: {
          campaign_id: string
          created_at: string
          event_type: string
          id: string
          viewer_id: string | null
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          created_at?: string
          event_type: string
          id?: string
          viewer_id?: string | null
        }
        Update: {
          campaign_id?: string
          created_at?: string
          event_type?: string
          id?: string
          viewer_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "boost_campaign_events_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "boost_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "boost_campaign_events_viewer_id_fkey"
            columns: ["viewer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      boost_campaign_reports: {
        Row: {
          campaign_id: string
          created_at: string
          details: string
          id: string
          reason: string
          reporter_id: string
          resolved_at: string | null
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          created_at?: string
          details?: string
          id?: string
          reason: string
          reporter_id: string
          resolved_at?: string | null
        }
        Update: {
          campaign_id?: string
          created_at?: string
          details?: string
          id?: string
          reason?: string
          reporter_id?: string
          resolved_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "boost_campaign_reports_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "boost_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "boost_campaign_reports_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      boost_campaigns: {
        Row: {
          audience: string
          clicks_count: number
          content_id: string
          content_type: string
          created_at: string
          dot_cost: number
          duration_hours: number
          ends_at: string
          engagement_count: number
          id: string
          idempotency_key: string | null
          impressions_count: number
          moderation_note: string
          reach_count: number
          receipt_number: string
          starts_at: string
          status: string
          target_interests: string[]
          target_regions: string[]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          audience?: string
          clicks_count?: number
          content_id: string
          content_type: string
          created_at?: string
          dot_cost: number
          duration_hours: number
          ends_at: string
          engagement_count?: number
          id?: string
          idempotency_key?: string | null
          impressions_count?: number
          moderation_note?: string
          reach_count?: number
          receipt_number: string
          starts_at?: string
          status?: string
          target_interests?: string[]
          target_regions?: string[]
          updated_at?: string
          user_id: string
        }
        Update: {
          audience?: string
          clicks_count?: number
          content_id?: string
          content_type?: string
          created_at?: string
          dot_cost?: number
          duration_hours?: number
          ends_at?: string
          engagement_count?: number
          id?: string
          idempotency_key?: string | null
          impressions_count?: number
          moderation_note?: string
          reach_count?: number
          receipt_number?: string
          starts_at?: string
          status?: string
          target_interests?: string[]
          target_regions?: string[]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "boost_campaigns_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      boost_refund_audit: {
        Row: {
          admin_id: string
          campaign_id: string
          created_at: string
          dot_refunded: number
          id: string
          reason: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          admin_id: string
          campaign_id: string
          created_at?: string
          dot_refunded: number
          id?: string
          reason: string
          user_id: string
        }
        Update: {
          admin_id?: string
          campaign_id?: string
          created_at?: string
          dot_refunded?: number
          id?: string
          reason?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "boost_refund_audit_admin_id_fkey"
            columns: ["admin_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "boost_refund_audit_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "boost_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "boost_refund_audit_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      business_enquiries: {
        Row: {
          assigned_agent_id: string | null
          business_id: string
          created_at: string
          customer_id: string
          enquiry_type: string
          first_response_at: string | null
          id: string
          internal_notes: string
          labels: string[]
          lead_status: string
          message: string
          offering_id: string | null
          preferred_date: string | null
          reply_message: string | null
          subject: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_agent_id?: string | null
          business_id: string
          created_at?: string
          customer_id: string
          enquiry_type?: string
          first_response_at?: string | null
          id?: string
          internal_notes?: string
          labels?: string[]
          lead_status?: string
          message: string
          offering_id?: string | null
          preferred_date?: string | null
          reply_message?: string | null
          subject: string
          updated_at?: string
        }
        Update: {
          assigned_agent_id?: string | null
          business_id?: string
          created_at?: string
          customer_id?: string
          enquiry_type?: string
          first_response_at?: string | null
          id?: string
          internal_notes?: string
          labels?: string[]
          lead_status?: string
          message?: string
          offering_id?: string | null
          preferred_date?: string | null
          reply_message?: string | null
          subject?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_enquiries_assigned_agent_id_fkey"
            columns: ["assigned_agent_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "business_enquiries_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "business_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "business_enquiries_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "business_enquiries_offering_id_fkey"
            columns: ["offering_id"]
            isOneToOne: false
            referencedRelation: "business_offerings"
            referencedColumns: ["id"]
          },
        ]
      }
      business_offerings: {
        Row: {
          booking_enabled: boolean
          business_id: string
          created_at: string
          currency: string
          description: string
          id: string
          kind: string
          media_urls: string[]
          price_display: string
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          booking_enabled?: boolean
          business_id: string
          created_at?: string
          currency?: string
          description?: string
          id?: string
          kind?: string
          media_urls?: string[]
          price_display?: string
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          booking_enabled?: boolean
          business_id?: string
          created_at?: string
          currency?: string
          description?: string
          id?: string
          kind?: string
          media_urls?: string[]
          price_display?: string
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_offerings_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "business_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      business_profiles: {
        Row: {
          auto_reply_enabled: boolean
          auto_reply_message: string
          business_hours: string
          category: string
          contact_email: string | null
          contact_phone: string | null
          country: string
          cover_url: string | null
          created_at: string
          description: string
          id: string
          location: string
          logo_url: string | null
          merchant_disclosure: string
          name: string
          owner_id: string
          slug: string
          tagline: string
          updated_at: string
          verified_status: string
          website_url: string | null
          whatsapp_business_connected: boolean
        }
        ComputedFields: never
        Insert: {
          auto_reply_enabled?: boolean
          auto_reply_message?: string
          business_hours?: string
          category?: string
          contact_email?: string | null
          contact_phone?: string | null
          country?: string
          cover_url?: string | null
          created_at?: string
          description?: string
          id?: string
          location?: string
          logo_url?: string | null
          merchant_disclosure?: string
          name: string
          owner_id: string
          slug: string
          tagline?: string
          updated_at?: string
          verified_status?: string
          website_url?: string | null
          whatsapp_business_connected?: boolean
        }
        Update: {
          auto_reply_enabled?: boolean
          auto_reply_message?: string
          business_hours?: string
          category?: string
          contact_email?: string | null
          contact_phone?: string | null
          country?: string
          cover_url?: string | null
          created_at?: string
          description?: string
          id?: string
          location?: string
          logo_url?: string | null
          merchant_disclosure?: string
          name?: string
          owner_id?: string
          slug?: string
          tagline?: string
          updated_at?: string
          verified_status?: string
          website_url?: string | null
          whatsapp_business_connected?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "business_profiles_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      business_reviews: {
        Row: {
          business_id: string
          comment: string
          created_at: string
          id: string
          rating: number
          reviewer_id: string
        }
        ComputedFields: never
        Insert: {
          business_id: string
          comment?: string
          created_at?: string
          id?: string
          rating: number
          reviewer_id: string
        }
        Update: {
          business_id?: string
          comment?: string
          created_at?: string
          id?: string
          rating?: number
          reviewer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_reviews_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "business_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "business_reviews_reviewer_id_fkey"
            columns: ["reviewer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      business_saved_replies: {
        Row: {
          body: string
          business_id: string
          created_at: string
          created_by: string
          id: string
          shortcut: string
          title: string
        }
        ComputedFields: never
        Insert: {
          body: string
          business_id: string
          created_at?: string
          created_by: string
          id?: string
          shortcut: string
          title: string
        }
        Update: {
          body?: string
          business_id?: string
          created_at?: string
          created_by?: string
          id?: string
          shortcut?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_saved_replies_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "business_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "business_saved_replies_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      business_team_members: {
        Row: {
          added_by: string | null
          business_id: string
          created_at: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          added_by?: string | null
          business_id: string
          created_at?: string
          role?: string
          user_id: string
        }
        Update: {
          added_by?: string | null
          business_id?: string
          created_at?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_team_members_added_by_fkey"
            columns: ["added_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "business_team_members_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "business_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "business_team_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_retention_deletion_audit: {
        Row: {
          batch_id: string
          conversation_id: string | null
          expired_at: string
          had_media: boolean
          id: string
          media_bytes: number
          message_id: string
          processed_at: string
          retention_policy: string | null
        }
        ComputedFields: never
        Insert: {
          batch_id: string
          conversation_id?: string | null
          expired_at: string
          had_media?: boolean
          id?: string
          media_bytes?: number
          message_id: string
          processed_at?: string
          retention_policy?: string | null
        }
        Update: {
          batch_id?: string
          conversation_id?: string | null
          expired_at?: string
          had_media?: boolean
          id?: string
          media_bytes?: number
          message_id?: string
          processed_at?: string
          retention_policy?: string | null
        }
        Relationships: []
      }
      chat_retention_entitlement_rules: {
        Row: {
          description: string
          label: string
          max_retention_policy: string
          saved_storage_quota_bytes: number
          tier_key: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          description?: string
          label: string
          max_retention_policy: string
          saved_storage_quota_bytes: number
          tier_key: string
          updated_at?: string
        }
        Update: {
          description?: string
          label?: string
          max_retention_policy?: string
          saved_storage_quota_bytes?: number
          tier_key?: string
          updated_at?: string
        }
        Relationships: []
      }
      clip_likes: {
        Row: {
          clip_id: string
          created_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          clip_id: string
          created_at?: string
          user_id: string
        }
        Update: {
          clip_id?: string
          created_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "clip_likes_clip_id_fkey"
            columns: ["clip_id"]
            isOneToOne: false
            referencedRelation: "ping_clips"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clip_likes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      clip_media_relationships: {
        Row: {
          clip_id: string
          created_at: string
          id: string
          original_creator_id: string
          related_id: string
          related_type: string
          relationship_kind: string
        }
        ComputedFields: never
        Insert: {
          clip_id: string
          created_at?: string
          id?: string
          original_creator_id: string
          related_id: string
          related_type: string
          relationship_kind?: string
        }
        Update: {
          clip_id?: string
          created_at?: string
          id?: string
          original_creator_id?: string
          related_id?: string
          related_type?: string
          relationship_kind?: string
        }
        Relationships: [
          {
            foreignKeyName: "clip_media_relationships_clip_id_fkey"
            columns: ["clip_id"]
            isOneToOne: false
            referencedRelation: "ping_clips"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clip_media_relationships_original_creator_id_fkey"
            columns: ["original_creator_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      clip_replies: {
        Row: {
          clip_id: string
          content: string
          created_at: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          clip_id: string
          content: string
          created_at?: string
          id?: string
          user_id: string
        }
        Update: {
          clip_id?: string
          content?: string
          created_at?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "clip_replies_clip_id_fkey"
            columns: ["clip_id"]
            isOneToOne: false
            referencedRelation: "ping_clips"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clip_replies_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      clip_reports: {
        Row: {
          clip_id: string
          created_at: string
          details: string
          id: string
          reason: string
          reporter_id: string
          resolved_at: string | null
        }
        ComputedFields: never
        Insert: {
          clip_id: string
          created_at?: string
          details?: string
          id?: string
          reason: string
          reporter_id: string
          resolved_at?: string | null
        }
        Update: {
          clip_id?: string
          created_at?: string
          details?: string
          id?: string
          reason?: string
          reporter_id?: string
          resolved_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "clip_reports_clip_id_fkey"
            columns: ["clip_id"]
            isOneToOne: false
            referencedRelation: "ping_clips"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clip_reports_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      clip_saves: {
        Row: {
          clip_id: string
          created_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          clip_id: string
          created_at?: string
          user_id: string
        }
        Update: {
          clip_id?: string
          created_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "clip_saves_clip_id_fkey"
            columns: ["clip_id"]
            isOneToOne: false
            referencedRelation: "ping_clips"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clip_saves_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      comment_likes: {
        Row: {
          comment_id: string
          created_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          comment_id: string
          created_at?: string
          user_id: string
        }
        Update: {
          comment_id?: string
          created_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "comment_likes_comment_id_fkey"
            columns: ["comment_id"]
            isOneToOne: false
            referencedRelation: "comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comment_likes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      comment_reports: {
        Row: {
          comment_id: string
          created_at: string
          details: string | null
          id: string
          reason: string
          reporter_id: string
          resolved_at: string | null
        }
        ComputedFields: never
        Insert: {
          comment_id: string
          created_at?: string
          details?: string | null
          id?: string
          reason: string
          reporter_id: string
          resolved_at?: string | null
        }
        Update: {
          comment_id?: string
          created_at?: string
          details?: string | null
          id?: string
          reason?: string
          reporter_id?: string
          resolved_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "comment_reports_comment_id_fkey"
            columns: ["comment_id"]
            isOneToOne: false
            referencedRelation: "comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comment_reports_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      comments: {
        Row: {
          content: string
          created_at: string
          deleted_at: string | null
          depth: number
          hidden_at: string | null
          id: string
          parent_id: string | null
          ping_id: string
          root_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          deleted_at?: string | null
          depth?: number
          hidden_at?: string | null
          id?: string
          parent_id?: string | null
          ping_id: string
          root_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          deleted_at?: string | null
          depth?: number
          hidden_at?: string | null
          id?: string
          parent_id?: string | null
          ping_id?: string
          root_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "comments_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comments_ping_id_fkey"
            columns: ["ping_id"]
            isOneToOne: false
            referencedRelation: "pings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      content_music_attachments: {
        Row: {
          attribution_text: string
          available_regions: string[]
          clip_duration_sec: number
          clip_start_sec: number
          created_at: string
          created_by: string
          id: string
          license_status: string
          preview_url: string | null
          target_id: string
          target_type: string
          track_artist: string
          track_id: string
          track_title: string
        }
        ComputedFields: never
        Insert: {
          attribution_text?: string
          available_regions?: string[]
          clip_duration_sec?: number
          clip_start_sec?: number
          created_at?: string
          created_by: string
          id?: string
          license_status?: string
          preview_url?: string | null
          target_id: string
          target_type: string
          track_artist: string
          track_id: string
          track_title: string
        }
        Update: {
          attribution_text?: string
          available_regions?: string[]
          clip_duration_sec?: number
          clip_start_sec?: number
          created_at?: string
          created_by?: string
          id?: string
          license_status?: string
          preview_url?: string | null
          target_id?: string
          target_type?: string
          track_artist?: string
          track_id?: string
          track_title?: string
        }
        Relationships: [
          {
            foreignKeyName: "content_music_attachments_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      conversation_members: {
        Row: {
          conversation_id: string
          hidden_at: string | null
          is_archived: boolean
          is_muted: boolean
          joined_at: string
          last_read_at: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          conversation_id: string
          hidden_at?: string | null
          is_archived?: boolean
          is_muted?: boolean
          joined_at?: string
          last_read_at?: string
          role?: string
          user_id: string
        }
        Update: {
          conversation_id?: string
          hidden_at?: string | null
          is_archived?: boolean
          is_muted?: boolean
          joined_at?: string
          last_read_at?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversation_members_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      conversation_messages: {
        Row: {
          content: string
          conversation_id: string
          created_at: string
          deleted_at: string | null
          id: string
          media_url: string | null
          reply_to_id: string | null
          sender_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          content: string
          conversation_id: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          media_url?: string | null
          reply_to_id?: string | null
          sender_id: string
          updated_at?: string
        }
        Update: {
          content?: string
          conversation_id?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          media_url?: string | null
          reply_to_id?: string | null
          sender_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversation_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_messages_reply_to_id_fkey"
            columns: ["reply_to_id"]
            isOneToOne: false
            referencedRelation: "conversation_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          avatar_url: string | null
          created_at: string
          created_by: string | null
          description: string
          direct_pair_key: string | null
          id: string
          last_message_at: string
          last_message_preview: string | null
          only_admins_can_post: boolean
          request_recipient_id: string | null
          request_responded_at: string | null
          request_status: string
          requested_by: string | null
          retention_policy: string
          retention_updated_at: string | null
          retention_updated_by: string | null
          title: string | null
          type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          created_by?: string | null
          description?: string
          direct_pair_key?: string | null
          id?: string
          last_message_at?: string
          last_message_preview?: string | null
          only_admins_can_post?: boolean
          request_recipient_id?: string | null
          request_responded_at?: string | null
          request_status?: string
          requested_by?: string | null
          retention_policy?: string
          retention_updated_at?: string | null
          retention_updated_by?: string | null
          title?: string | null
          type?: string
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          created_by?: string | null
          description?: string
          direct_pair_key?: string | null
          id?: string
          last_message_at?: string
          last_message_preview?: string | null
          only_admins_can_post?: boolean
          request_recipient_id?: string | null
          request_responded_at?: string | null
          request_status?: string
          requested_by?: string | null
          retention_policy?: string
          retention_updated_at?: string | null
          retention_updated_by?: string | null
          title?: string | null
          type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversations_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_request_recipient_id_fkey"
            columns: ["request_recipient_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_retention_updated_by_fkey"
            columns: ["retention_updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      copyright_reports: {
        Row: {
          claim_type: string
          created_at: string
          details: string
          evidence_url: string | null
          id: string
          reporter_id: string
          rights_owner_name: string
          status: string
          target_id: string
          target_type: string
        }
        ComputedFields: never
        Insert: {
          claim_type: string
          created_at?: string
          details: string
          evidence_url?: string | null
          id?: string
          reporter_id: string
          rights_owner_name: string
          status?: string
          target_id: string
          target_type: string
        }
        Update: {
          claim_type?: string
          created_at?: string
          details?: string
          evidence_url?: string | null
          id?: string
          reporter_id?: string
          rights_owner_name?: string
          status?: string
          target_id?: string
          target_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "copyright_reports_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      course_entitlements: {
        Row: {
          access_status: string
          actual_delivery_cost_usd: number
          approved_grant_dot: number
          course_slug: string
          expires_at: string | null
          grant_source: string
          id: string
          redeemed_grant_dot: number
          released_grant_dot: number
          unlocked_at: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          access_status?: string
          actual_delivery_cost_usd?: number
          approved_grant_dot?: number
          course_slug: string
          expires_at?: string | null
          grant_source: string
          id?: string
          redeemed_grant_dot?: number
          released_grant_dot?: number
          unlocked_at?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          access_status?: string
          actual_delivery_cost_usd?: number
          approved_grant_dot?: number
          course_slug?: string
          expires_at?: string | null
          grant_source?: string
          id?: string
          redeemed_grant_dot?: number
          released_grant_dot?: number
          unlocked_at?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "course_entitlements_course_slug_fkey"
            columns: ["course_slug"]
            isOneToOne: false
            referencedRelation: "learn_courses"
            referencedColumns: ["slug"]
          },
          {
            foreignKeyName: "course_entitlements_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      course_release_schedules: {
        Row: {
          courses_per_cycle: number
          id: string
          min_assessment_score: number
          release_interval_days: number
          release_order: string[]
          require_leapfrog_completion: boolean
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          courses_per_cycle?: number
          id?: string
          min_assessment_score?: number
          release_interval_days?: number
          release_order?: string[]
          require_leapfrog_completion?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          courses_per_cycle?: number
          id?: string
          min_assessment_score?: number
          release_interval_days?: number
          release_order?: string[]
          require_leapfrog_completion?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "course_release_schedules_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      creator_commercial_profiles: {
        Row: {
          enquiry_email: string | null
          media_kit_url: string | null
          open_for_brand_deals: boolean
          open_for_sponsorships: boolean
          portfolio_summary: string
          rate_card_notes: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          enquiry_email?: string | null
          media_kit_url?: string | null
          open_for_brand_deals?: boolean
          open_for_sponsorships?: boolean
          portfolio_summary?: string
          rate_card_notes?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          enquiry_email?: string | null
          media_kit_url?: string | null
          open_for_brand_deals?: boolean
          open_for_sponsorships?: boolean
          portfolio_summary?: string
          rate_card_notes?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "creator_commercial_profiles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      developer_api_keys: {
        Row: {
          business_id: string | null
          created_at: string
          environment: string
          id: string
          key_hash: string
          key_prefix: string
          last_used_at: string | null
          name: string
          owner_id: string
          rate_limit_per_min: number
          revoked_at: string | null
          scopes: string[]
        }
        ComputedFields: never
        Insert: {
          business_id?: string | null
          created_at?: string
          environment?: string
          id?: string
          key_hash: string
          key_prefix: string
          last_used_at?: string | null
          name: string
          owner_id: string
          rate_limit_per_min?: number
          revoked_at?: string | null
          scopes?: string[]
        }
        Update: {
          business_id?: string | null
          created_at?: string
          environment?: string
          id?: string
          key_hash?: string
          key_prefix?: string
          last_used_at?: string | null
          name?: string
          owner_id?: string
          rate_limit_per_min?: number
          revoked_at?: string | null
          scopes?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "developer_api_keys_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "business_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "developer_api_keys_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      developer_apps: {
        Row: {
          allowed_scopes: string[]
          business_id: string | null
          client_id: string
          client_secret_hash: string
          created_at: string
          description: string
          homepage_url: string | null
          id: string
          name: string
          owner_id: string
          redirect_uris: string[]
          review_status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          allowed_scopes?: string[]
          business_id?: string | null
          client_id: string
          client_secret_hash: string
          created_at?: string
          description?: string
          homepage_url?: string | null
          id?: string
          name: string
          owner_id: string
          redirect_uris?: string[]
          review_status?: string
          updated_at?: string
        }
        Update: {
          allowed_scopes?: string[]
          business_id?: string | null
          client_id?: string
          client_secret_hash?: string
          created_at?: string
          description?: string
          homepage_url?: string | null
          id?: string
          name?: string
          owner_id?: string
          redirect_uris?: string[]
          review_status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "developer_apps_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "business_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "developer_apps_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      developer_webhook_deliveries: {
        Row: {
          attempt_count: number
          created_at: string
          delivery_status: string
          event_type: string
          http_status: number | null
          id: string
          next_retry_at: string | null
          webhook_id: string
        }
        ComputedFields: never
        Insert: {
          attempt_count?: number
          created_at?: string
          delivery_status?: string
          event_type: string
          http_status?: number | null
          id?: string
          next_retry_at?: string | null
          webhook_id: string
        }
        Update: {
          attempt_count?: number
          created_at?: string
          delivery_status?: string
          event_type?: string
          http_status?: number | null
          id?: string
          next_retry_at?: string | null
          webhook_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "developer_webhook_deliveries_webhook_id_fkey"
            columns: ["webhook_id"]
            isOneToOne: false
            referencedRelation: "developer_webhooks"
            referencedColumns: ["id"]
          },
        ]
      }
      developer_webhooks: {
        Row: {
          active: boolean
          business_id: string | null
          consecutive_failures: number
          created_at: string
          endpoint_url: string
          id: string
          last_delivered_at: string | null
          owner_id: string
          signing_secret_hash: string
          signing_secret_prefix: string
          subscribed_events: string[]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          business_id?: string | null
          consecutive_failures?: number
          created_at?: string
          endpoint_url: string
          id?: string
          last_delivered_at?: string | null
          owner_id: string
          signing_secret_hash: string
          signing_secret_prefix: string
          subscribed_events?: string[]
          updated_at?: string
        }
        Update: {
          active?: boolean
          business_id?: string | null
          consecutive_failures?: number
          created_at?: string
          endpoint_url?: string
          id?: string
          last_delivered_at?: string | null
          owner_id?: string
          signing_secret_hash?: string
          signing_secret_prefix?: string
          subscribed_events?: string[]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "developer_webhooks_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "business_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "developer_webhooks_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      dot_tags: {
        Row: {
          category: string
          created_at: string
          created_by: string | null
          display_tag: string
          featured: boolean
          follower_count: number
          slug: string
          status: string
          updated_at: string
          usage_count: number
        }
        ComputedFields: never
        Insert: {
          category?: string
          created_at?: string
          created_by?: string | null
          display_tag: string
          featured?: boolean
          follower_count?: number
          slug: string
          status?: string
          updated_at?: string
          usage_count?: number
        }
        Update: {
          category?: string
          created_at?: string
          created_by?: string | null
          display_tag?: string
          featured?: boolean
          follower_count?: number
          slug?: string
          status?: string
          updated_at?: string
          usage_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "dot_tags_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      dot_topup_intents: {
        Row: {
          created_at: string
          dot_amount: number
          fiat_amount_minor: number | null
          fiat_currency: string | null
          id: string
          metadata: NonNullable<Json>
          provider_reference: string | null
          rail: string
          receipt_number: string | null
          refunded_at: string | null
          reversal_reason: string | null
          status: string
          updated_at: string
          user_id: string
          verified_by_webhook: boolean
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          dot_amount: number
          fiat_amount_minor?: number | null
          fiat_currency?: string | null
          id?: string
          metadata?: NonNullable<Json>
          provider_reference?: string | null
          rail: string
          receipt_number?: string | null
          refunded_at?: string | null
          reversal_reason?: string | null
          status?: string
          updated_at?: string
          user_id: string
          verified_by_webhook?: boolean
        }
        Update: {
          created_at?: string
          dot_amount?: number
          fiat_amount_minor?: number | null
          fiat_currency?: string | null
          id?: string
          metadata?: NonNullable<Json>
          provider_reference?: string | null
          rail?: string
          receipt_number?: string | null
          refunded_at?: string | null
          reversal_reason?: string | null
          status?: string
          updated_at?: string
          user_id?: string
          verified_by_webhook?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "dot_topup_intents_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      dot_transactions: {
        Row: {
          amount: number
          created_at: string
          description: string
          id: string
          reference_id: string | null
          source: string
          tx_type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          description?: string
          id?: string
          reference_id?: string | null
          source: string
          tx_type: string
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          description?: string
          id?: string
          reference_id?: string | null
          source?: string
          tx_type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "dot_transactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      dot_wallets: {
        Row: {
          balance: number
          created_at: string
          last_checkin_at: string | null
          lifetime_earned: number
          lifetime_spent: number
          streak_days: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          balance?: number
          created_at?: string
          last_checkin_at?: string | null
          lifetime_earned?: number
          lifetime_spent?: number
          streak_days?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          balance?: number
          created_at?: string
          last_checkin_at?: string | null
          lifetime_earned?: number
          lifetime_spent?: number
          streak_days?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "dot_wallets_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      download_attribution_events: {
        Row: {
          app_version: string
          created_at: string
          event_kind: string
          id: string
          platform: string
          referral_source: string
          source_site: string
          user_id: string | null
          utm_campaign: string
          utm_source: string
        }
        ComputedFields: never
        Insert: {
          app_version?: string
          created_at?: string
          event_kind: string
          id?: string
          platform?: string
          referral_source?: string
          source_site?: string
          user_id?: string | null
          utm_campaign?: string
          utm_source?: string
        }
        Update: {
          app_version?: string
          created_at?: string
          event_kind?: string
          id?: string
          platform?: string
          referral_source?: string
          source_site?: string
          user_id?: string | null
          utm_campaign?: string
          utm_source?: string
        }
        Relationships: []
      }
      early_access_registrations: {
        Row: {
          created_at: string
          device_model: string
          email: string
          id: string
          notes: string
          platform: string
          referral_source: string
          source_site: string
          status: string
          user_id: string | null
          utm_campaign: string
          utm_medium: string
          utm_source: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          device_model?: string
          email: string
          id?: string
          notes?: string
          platform: string
          referral_source?: string
          source_site?: string
          status?: string
          user_id?: string | null
          utm_campaign?: string
          utm_medium?: string
          utm_source?: string
        }
        Update: {
          created_at?: string
          device_model?: string
          email?: string
          id?: string
          notes?: string
          platform?: string
          referral_source?: string
          source_site?: string
          status?: string
          user_id?: string | null
          utm_campaign?: string
          utm_medium?: string
          utm_source?: string
        }
        Relationships: []
      }
      economic_events: {
        Row: {
          actor_segments: string[]
          actor_user_id: string | null
          attribution: NonNullable<Json>
          created_at: string
          dedupe_key: string | null
          event_category: string
          event_type: string
          id: string
          metadata: NonNullable<Json>
          source: string
          subject_user_id: string | null
          target_id: string | null
          target_type: string | null
          verification_tier: string
        }
        ComputedFields: never
        Insert: {
          actor_segments?: string[]
          actor_user_id?: string | null
          attribution?: NonNullable<Json>
          created_at?: string
          dedupe_key?: string | null
          event_category: string
          event_type: string
          id?: string
          metadata?: NonNullable<Json>
          source?: string
          subject_user_id?: string | null
          target_id?: string | null
          target_type?: string | null
          verification_tier?: string
        }
        Update: {
          actor_segments?: string[]
          actor_user_id?: string | null
          attribution?: NonNullable<Json>
          created_at?: string
          dedupe_key?: string | null
          event_category?: string
          event_type?: string
          id?: string
          metadata?: NonNullable<Json>
          source?: string
          subject_user_id?: string | null
          target_id?: string | null
          target_type?: string | null
          verification_tier?: string
        }
        Relationships: [
          {
            foreignKeyName: "economic_events_actor_user_id_fkey"
            columns: ["actor_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "economic_events_subject_user_id_fkey"
            columns: ["subject_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      entitlement_audit_logs: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          feature_key: string | null
          id: string
          new_state: NonNullable<Json>
          previous_state: NonNullable<Json>
          reason: string
          target_user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          feature_key?: string | null
          id?: string
          new_state?: NonNullable<Json>
          previous_state?: NonNullable<Json>
          reason?: string
          target_user_id: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          feature_key?: string | null
          id?: string
          new_state?: NonNullable<Json>
          previous_state?: NonNullable<Json>
          reason?: string
          target_user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "entitlement_audit_logs_target_user_id_fkey"
            columns: ["target_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      entitlement_denial_logs: {
        Row: {
          created_at: string
          denial_reason: string
          effective_tier: string
          feature_key: string
          id: string
          membership_status: string
          required_tier: string
          surface: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          denial_reason: string
          effective_tier: string
          feature_key: string
          id?: string
          membership_status: string
          required_tier: string
          surface?: string
          user_id: string
        }
        Update: {
          created_at?: string
          denial_reason?: string
          effective_tier?: string
          feature_key?: string
          id?: string
          membership_status?: string
          required_tier?: string
          surface?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "entitlement_denial_logs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      entitlement_usage_counters: {
        Row: {
          period_key: string
          quota_key: string
          updated_at: string
          used_count: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          period_key: string
          quota_key: string
          updated_at?: string
          used_count?: number
          user_id: string
        }
        Update: {
          period_key?: string
          quota_key?: string
          updated_at?: string
          used_count?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "entitlement_usage_counters_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      feature_entitlement_grants: {
        Row: {
          created_at: string
          effect: string
          expires_at: string | null
          feature_key: string
          granted_by: string | null
          id: string
          reason: string
          revoked_at: string | null
          revoked_by: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          effect: string
          expires_at?: string | null
          feature_key: string
          granted_by?: string | null
          id?: string
          reason?: string
          revoked_at?: string | null
          revoked_by?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          effect?: string
          expires_at?: string | null
          feature_key?: string
          granted_by?: string | null
          id?: string
          reason?: string
          revoked_at?: string | null
          revoked_by?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "feature_entitlement_grants_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      follows: {
        Row: {
          created_at: string
          follower_id: string
          following_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          follower_id: string
          following_id: string
        }
        Update: {
          created_at?: string
          follower_id?: string
          following_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "follows_follower_id_fkey"
            columns: ["follower_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "follows_following_id_fkey"
            columns: ["following_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      griot_ai_preferences: {
        Row: {
          allow_business_reply_drafts: boolean
          allow_opportunity_matching: boolean
          allow_ping_composer_assist: boolean
          allow_private_messages_access: boolean
          allow_public_profile_context: boolean
          consent_updated_at: string
          enabled: boolean
          preferred_tone: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          allow_business_reply_drafts?: boolean
          allow_opportunity_matching?: boolean
          allow_ping_composer_assist?: boolean
          allow_private_messages_access?: boolean
          allow_public_profile_context?: boolean
          consent_updated_at?: string
          enabled?: boolean
          preferred_tone?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          allow_business_reply_drafts?: boolean
          allow_opportunity_matching?: boolean
          allow_ping_composer_assist?: boolean
          allow_private_messages_access?: boolean
          allow_public_profile_context?: boolean
          consent_updated_at?: string
          enabled?: boolean
          preferred_tone?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "griot_ai_preferences_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      griot_audit_logs: {
        Row: {
          action_type: string
          created_at: string
          id: string
          input_char_count: number
          private_messages_accessed: boolean
          provider_mode: string
          source_surface: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action_type: string
          created_at?: string
          id?: string
          input_char_count?: number
          private_messages_accessed?: boolean
          provider_mode?: string
          source_surface?: string
          user_id: string
        }
        Update: {
          action_type?: string
          created_at?: string
          id?: string
          input_char_count?: number
          private_messages_accessed?: boolean
          provider_mode?: string
          source_surface?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "griot_audit_logs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      highlight_items: {
        Row: {
          created_at: string
          display_order: number
          highlight_id: string
          id: string
          moment_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_order?: number
          highlight_id: string
          id?: string
          moment_id: string
        }
        Update: {
          created_at?: string
          display_order?: number
          highlight_id?: string
          id?: string
          moment_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "highlight_items_highlight_id_fkey"
            columns: ["highlight_id"]
            isOneToOne: false
            referencedRelation: "highlights"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "highlight_items_moment_id_fkey"
            columns: ["moment_id"]
            isOneToOne: false
            referencedRelation: "moments"
            referencedColumns: ["id"]
          },
        ]
      }
      highlights: {
        Row: {
          cover_url: string | null
          created_at: string
          display_order: number
          id: string
          is_private: boolean
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cover_url?: string | null
          created_at?: string
          display_order?: number
          id?: string
          is_private?: boolean
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          cover_url?: string | null
          created_at?: string
          display_order?: number
          id?: string
          is_private?: boolean
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "highlights_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      hub_broadcast_reads: {
        Row: {
          broadcast_id: string
          read_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          broadcast_id: string
          read_at?: string
          user_id: string
        }
        Update: {
          broadcast_id?: string
          read_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hub_broadcast_reads_broadcast_id_fkey"
            columns: ["broadcast_id"]
            isOneToOne: false
            referencedRelation: "hub_broadcasts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hub_broadcast_reads_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      hub_broadcasts: {
        Row: {
          author_id: string
          broadcast_type: string
          content: string
          created_at: string
          delivery_count: number
          forum_id: string | null
          hub_id: string
          id: string
          is_pinned: boolean
          is_urgent: boolean
          media_urls: string[]
          published_at: string | null
          read_count: number
          scheduled_for: string | null
          target_audience: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          broadcast_type?: string
          content: string
          created_at?: string
          delivery_count?: number
          forum_id?: string | null
          hub_id: string
          id?: string
          is_pinned?: boolean
          is_urgent?: boolean
          media_urls?: string[]
          published_at?: string | null
          read_count?: number
          scheduled_for?: string | null
          target_audience?: string
          title: string
          updated_at?: string
        }
        Update: {
          author_id?: string
          broadcast_type?: string
          content?: string
          created_at?: string
          delivery_count?: number
          forum_id?: string | null
          hub_id?: string
          id?: string
          is_pinned?: boolean
          is_urgent?: boolean
          media_urls?: string[]
          published_at?: string | null
          read_count?: number
          scheduled_for?: string | null
          target_audience?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "hub_broadcasts_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hub_broadcasts_forum_id_fkey"
            columns: ["forum_id"]
            isOneToOne: false
            referencedRelation: "hub_forums"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hub_broadcasts_hub_id_fkey"
            columns: ["hub_id"]
            isOneToOne: false
            referencedRelation: "hubs"
            referencedColumns: ["id"]
          },
        ]
      }
      hub_event_rsvps: {
        Row: {
          event_id: string
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          event_id: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          event_id?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hub_event_rsvps_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "hub_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hub_event_rsvps_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      hub_events: {
        Row: {
          created_at: string
          creator_id: string
          description: string
          ends_at: string | null
          hub_id: string
          id: string
          location_label: string
          meeting_url: string | null
          starts_at: string
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          creator_id: string
          description?: string
          ends_at?: string | null
          hub_id: string
          id?: string
          location_label?: string
          meeting_url?: string | null
          starts_at: string
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          creator_id?: string
          description?: string
          ends_at?: string | null
          hub_id?: string
          id?: string
          location_label?: string
          meeting_url?: string | null
          starts_at?: string
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "hub_events_creator_id_fkey"
            columns: ["creator_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hub_events_hub_id_fkey"
            columns: ["hub_id"]
            isOneToOne: false
            referencedRelation: "hubs"
            referencedColumns: ["id"]
          },
        ]
      }
      hub_forum_members: {
        Row: {
          can_publish: boolean
          created_at: string
          forum_id: string
          notifications_enabled: boolean
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          can_publish?: boolean
          created_at?: string
          forum_id: string
          notifications_enabled?: boolean
          role?: string
          user_id: string
        }
        Update: {
          can_publish?: boolean
          created_at?: string
          forum_id?: string
          notifications_enabled?: boolean
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hub_forum_members_forum_id_fkey"
            columns: ["forum_id"]
            isOneToOne: false
            referencedRelation: "hub_forums"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hub_forum_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      hub_forum_posts: {
        Row: {
          author_id: string
          content: string
          created_at: string
          deleted_at: string | null
          forum_id: string
          hub_id: string
          id: string
          is_pinned: boolean
          parent_id: string | null
          title: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          content: string
          created_at?: string
          deleted_at?: string | null
          forum_id: string
          hub_id: string
          id?: string
          is_pinned?: boolean
          parent_id?: string | null
          title?: string | null
          updated_at?: string
        }
        Update: {
          author_id?: string
          content?: string
          created_at?: string
          deleted_at?: string | null
          forum_id?: string
          hub_id?: string
          id?: string
          is_pinned?: boolean
          parent_id?: string | null
          title?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "hub_forum_posts_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hub_forum_posts_forum_id_fkey"
            columns: ["forum_id"]
            isOneToOne: false
            referencedRelation: "hub_forums"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hub_forum_posts_hub_id_fkey"
            columns: ["hub_id"]
            isOneToOne: false
            referencedRelation: "hubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hub_forum_posts_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "hub_forum_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      hub_forums: {
        Row: {
          access_level: string
          allow_member_posts: boolean
          created_at: string
          created_by: string | null
          description: string
          forum_type: string
          hub_id: string
          id: string
          name: string
          slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          access_level?: string
          allow_member_posts?: boolean
          created_at?: string
          created_by?: string | null
          description?: string
          forum_type?: string
          hub_id: string
          id?: string
          name: string
          slug: string
          updated_at?: string
        }
        Update: {
          access_level?: string
          allow_member_posts?: boolean
          created_at?: string
          created_by?: string | null
          description?: string
          forum_type?: string
          hub_id?: string
          id?: string
          name?: string
          slug?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "hub_forums_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hub_forums_hub_id_fkey"
            columns: ["hub_id"]
            isOneToOne: false
            referencedRelation: "hubs"
            referencedColumns: ["id"]
          },
        ]
      }
      hub_invites: {
        Row: {
          created_at: string
          created_by: string
          expires_at: string | null
          hub_id: string
          id: string
          max_uses: number | null
          revoked_at: string | null
          token: string
          uses: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          expires_at?: string | null
          hub_id: string
          id?: string
          max_uses?: number | null
          revoked_at?: string | null
          token?: string
          uses?: number
        }
        Update: {
          created_at?: string
          created_by?: string
          expires_at?: string | null
          hub_id?: string
          id?: string
          max_uses?: number | null
          revoked_at?: string | null
          token?: string
          uses?: number
        }
        Relationships: [
          {
            foreignKeyName: "hub_invites_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hub_invites_hub_id_fkey"
            columns: ["hub_id"]
            isOneToOne: false
            referencedRelation: "hubs"
            referencedColumns: ["id"]
          },
        ]
      }
      hub_members: {
        Row: {
          can_broadcast: boolean
          hub_id: string
          invited_by: string | null
          joined_at: string
          notifications_enabled: boolean
          role: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          can_broadcast?: boolean
          hub_id: string
          invited_by?: string | null
          joined_at?: string
          notifications_enabled?: boolean
          role?: string
          status?: string
          user_id: string
        }
        Update: {
          can_broadcast?: boolean
          hub_id?: string
          invited_by?: string | null
          joined_at?: string
          notifications_enabled?: boolean
          role?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hub_members_hub_id_fkey"
            columns: ["hub_id"]
            isOneToOne: false
            referencedRelation: "hubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hub_members_invited_by_fkey"
            columns: ["invited_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hub_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      hub_membership_plans: {
        Row: {
          billing_interval: string
          created_at: string
          created_by: string
          description: string
          hub_id: string
          id: string
          live_checkout_enabled: boolean
          name: string
          plan_type: string
          price_display: string
        }
        ComputedFields: never
        Insert: {
          billing_interval?: string
          created_at?: string
          created_by: string
          description?: string
          hub_id: string
          id?: string
          live_checkout_enabled?: boolean
          name: string
          plan_type?: string
          price_display?: string
        }
        Update: {
          billing_interval?: string
          created_at?: string
          created_by?: string
          description?: string
          hub_id?: string
          id?: string
          live_checkout_enabled?: boolean
          name?: string
          plan_type?: string
          price_display?: string
        }
        Relationships: [
          {
            foreignKeyName: "hub_membership_plans_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hub_membership_plans_hub_id_fkey"
            columns: ["hub_id"]
            isOneToOne: false
            referencedRelation: "hubs"
            referencedColumns: ["id"]
          },
        ]
      }
      hub_message_reactions: {
        Row: {
          created_at: string
          id: string
          message_id: string
          reaction: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          message_id: string
          reaction: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          message_id?: string
          reaction?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hub_message_reactions_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "hub_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hub_message_reactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      hub_messages: {
        Row: {
          content: string
          created_at: string
          deleted_at: string | null
          hub_id: string
          id: string
          is_system: boolean
          media_url: string | null
          reactions: NonNullable<Json>
          reply_to_id: string | null
          sender_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          deleted_at?: string | null
          hub_id: string
          id?: string
          is_system?: boolean
          media_url?: string | null
          reactions?: NonNullable<Json>
          reply_to_id?: string | null
          sender_id: string
          updated_at?: string
        }
        Update: {
          content?: string
          created_at?: string
          deleted_at?: string | null
          hub_id?: string
          id?: string
          is_system?: boolean
          media_url?: string | null
          reactions?: NonNullable<Json>
          reply_to_id?: string | null
          sender_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "hub_messages_hub_id_fkey"
            columns: ["hub_id"]
            isOneToOne: false
            referencedRelation: "hubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hub_messages_reply_to_id_fkey"
            columns: ["reply_to_id"]
            isOneToOne: false
            referencedRelation: "hub_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hub_messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      hub_pings: {
        Row: {
          added_by: string
          created_at: string
          hub_id: string
          intent: string | null
          is_pinned: boolean
          ping_id: string
          removed_at: string | null
        }
        ComputedFields: never
        Insert: {
          added_by: string
          created_at?: string
          hub_id: string
          intent?: string | null
          is_pinned?: boolean
          ping_id: string
          removed_at?: string | null
        }
        Update: {
          added_by?: string
          created_at?: string
          hub_id?: string
          intent?: string | null
          is_pinned?: boolean
          ping_id?: string
          removed_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hub_pings_added_by_fkey"
            columns: ["added_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hub_pings_hub_id_fkey"
            columns: ["hub_id"]
            isOneToOne: false
            referencedRelation: "hubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hub_pings_ping_id_fkey"
            columns: ["ping_id"]
            isOneToOne: false
            referencedRelation: "pings"
            referencedColumns: ["id"]
          },
        ]
      }
      hubs: {
        Row: {
          access: string
          allow_member_broadcasts: boolean
          avatar_url: string | null
          category: string
          created_at: string
          description: string
          hidden_at: string | null
          id: string
          member_count: number
          member_limit: number
          membership_model: string
          name: string
          owner_id: string
          ping_count: number
          resources: NonNullable<Json>
          rules: string
          slug: string
          tagline: string
          updated_at: string
          verification_status: string
          verified: boolean
        }
        ComputedFields: never
        Insert: {
          access?: string
          allow_member_broadcasts?: boolean
          avatar_url?: string | null
          category?: string
          created_at?: string
          description?: string
          hidden_at?: string | null
          id?: string
          member_count?: number
          member_limit?: number
          membership_model?: string
          name: string
          owner_id: string
          ping_count?: number
          resources?: NonNullable<Json>
          rules?: string
          slug: string
          tagline?: string
          updated_at?: string
          verification_status?: string
          verified?: boolean
        }
        Update: {
          access?: string
          allow_member_broadcasts?: boolean
          avatar_url?: string | null
          category?: string
          created_at?: string
          description?: string
          hidden_at?: string | null
          id?: string
          member_count?: number
          member_limit?: number
          membership_model?: string
          name?: string
          owner_id?: string
          ping_count?: number
          resources?: NonNullable<Json>
          rules?: string
          slug?: string
          tagline?: string
          updated_at?: string
          verification_status?: string
          verified?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "hubs_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      learn_audit_logs: {
        Row: {
          action: string
          actor_id: string | null
          course_slug: string | null
          created_at: string
          details: NonNullable<Json>
          id: string
          target_user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          course_slug?: string | null
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          target_user_id?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          course_slug?: string | null
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          target_user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "learn_audit_logs_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learn_audit_logs_target_user_id_fkey"
            columns: ["target_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      learn_course_progress: {
        Row: {
          assessment_attempts: number
          assessment_passed: boolean
          assessment_score: number | null
          certificate_code: string | null
          certificate_issued_at: string | null
          completed_at: string | null
          completed_lesson_ids: string[]
          course_slug: string
          id: string
          milestones_completed: number
          submitted_exercises: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          assessment_attempts?: number
          assessment_passed?: boolean
          assessment_score?: number | null
          certificate_code?: string | null
          certificate_issued_at?: string | null
          completed_at?: string | null
          completed_lesson_ids?: string[]
          course_slug: string
          id?: string
          milestones_completed?: number
          submitted_exercises?: NonNullable<Json>
          updated_at?: string
          user_id: string
        }
        Update: {
          assessment_attempts?: number
          assessment_passed?: boolean
          assessment_score?: number | null
          certificate_code?: string | null
          certificate_issued_at?: string | null
          completed_at?: string | null
          completed_lesson_ids?: string[]
          course_slug?: string
          id?: string
          milestones_completed?: number
          submitted_exercises?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "learn_course_progress_course_slug_fkey"
            columns: ["course_slug"]
            isOneToOne: false
            referencedRelation: "learn_courses"
            referencedColumns: ["slug"]
          },
          {
            foreignKeyName: "learn_course_progress_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      learn_courses: {
        Row: {
          approved_grant_allocation_dot: number
          curriculum: NonNullable<Json>
          delivery_cost_estimate_usd: number
          description: string
          is_entry_course: boolean
          is_published: boolean
          min_assessment_score: number
          reference_value_usd: number
          slug: string
          sort_order: number
          subtitle: string
          title: string
          total_exercises: number
          total_lessons: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approved_grant_allocation_dot?: number
          curriculum?: NonNullable<Json>
          delivery_cost_estimate_usd?: number
          description?: string
          is_entry_course?: boolean
          is_published?: boolean
          min_assessment_score?: number
          reference_value_usd?: number
          slug: string
          sort_order: number
          subtitle?: string
          title: string
          total_exercises?: number
          total_lessons?: number
          updated_at?: string
        }
        Update: {
          approved_grant_allocation_dot?: number
          curriculum?: NonNullable<Json>
          delivery_cost_estimate_usd?: number
          description?: string
          is_entry_course?: boolean
          is_published?: boolean
          min_assessment_score?: number
          reference_value_usd?: number
          slug?: string
          sort_order?: number
          subtitle?: string
          title?: string
          total_exercises?: number
          total_lessons?: number
          updated_at?: string
        }
        Relationships: []
      }
      likes: {
        Row: {
          created_at: string
          ping_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          ping_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          ping_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "likes_ping_id_fkey"
            columns: ["ping_id"]
            isOneToOne: false
            referencedRelation: "pings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "likes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      media_assets: {
        Row: {
          bucket: string | null
          captions_vtt_url: string | null
          content_sha256: string | null
          conversation_id: string | null
          created_at: string
          deleted_at: string | null
          derivative_keys: string[]
          duration_sec: number | null
          error_message: string | null
          expires_at: string | null
          hub_id: string | null
          id: string
          media_kind: string
          mime_type: string | null
          moment_id: string | null
          object_key: string | null
          owner_id: string
          ping_id: string | null
          playback_url: string | null
          poster_url: string | null
          provider: string
          provider_asset_id: string | null
          size_bytes: number | null
          source_url: string
          status: string
          updated_at: string
          visibility: string
        }
        ComputedFields: never
        Insert: {
          bucket?: string | null
          captions_vtt_url?: string | null
          content_sha256?: string | null
          conversation_id?: string | null
          created_at?: string
          deleted_at?: string | null
          derivative_keys?: string[]
          duration_sec?: number | null
          error_message?: string | null
          expires_at?: string | null
          hub_id?: string | null
          id?: string
          media_kind: string
          mime_type?: string | null
          moment_id?: string | null
          object_key?: string | null
          owner_id: string
          ping_id?: string | null
          playback_url?: string | null
          poster_url?: string | null
          provider?: string
          provider_asset_id?: string | null
          size_bytes?: number | null
          source_url: string
          status?: string
          updated_at?: string
          visibility?: string
        }
        Update: {
          bucket?: string | null
          captions_vtt_url?: string | null
          content_sha256?: string | null
          conversation_id?: string | null
          created_at?: string
          deleted_at?: string | null
          derivative_keys?: string[]
          duration_sec?: number | null
          error_message?: string | null
          expires_at?: string | null
          hub_id?: string | null
          id?: string
          media_kind?: string
          mime_type?: string | null
          moment_id?: string | null
          object_key?: string | null
          owner_id?: string
          ping_id?: string | null
          playback_url?: string | null
          poster_url?: string | null
          provider?: string
          provider_asset_id?: string | null
          size_bytes?: number | null
          source_url?: string
          status?: string
          updated_at?: string
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "media_assets_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_assets_hub_id_fkey"
            columns: ["hub_id"]
            isOneToOne: false
            referencedRelation: "hubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_assets_moment_id_fkey"
            columns: ["moment_id"]
            isOneToOne: false
            referencedRelation: "moments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_assets_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_assets_ping_id_fkey"
            columns: ["ping_id"]
            isOneToOne: false
            referencedRelation: "pings"
            referencedColumns: ["id"]
          },
        ]
      }
      media_deletion_queue: {
        Row: {
          attempt_count: number
          bucket: string
          claimed_at: string | null
          created_at: string
          derivative_keys: string[]
          id: string
          last_error: string | null
          max_attempts: number
          next_retry_at: string
          object_key: string
          owner_id: string | null
          processed_at: string | null
          provider: string
          size_bytes: number
          source_id: string | null
          source_type: string
          status: string
        }
        ComputedFields: never
        Insert: {
          attempt_count?: number
          bucket: string
          claimed_at?: string | null
          created_at?: string
          derivative_keys?: string[]
          id?: string
          last_error?: string | null
          max_attempts?: number
          next_retry_at?: string
          object_key: string
          owner_id?: string | null
          processed_at?: string | null
          provider?: string
          size_bytes?: number
          source_id?: string | null
          source_type: string
          status?: string
        }
        Update: {
          attempt_count?: number
          bucket?: string
          claimed_at?: string | null
          created_at?: string
          derivative_keys?: string[]
          id?: string
          last_error?: string | null
          max_attempts?: number
          next_retry_at?: string
          object_key?: string
          owner_id?: string | null
          processed_at?: string | null
          provider?: string
          size_bytes?: number
          source_id?: string | null
          source_type?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "media_deletion_queue_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      membership_plans: {
        Row: {
          badge: string
          benefits: NonNullable<Json>
          dot_price: number
          duration_days: number
          highlighted: boolean
          is_active: boolean
          name: string
          perks: string[]
          slug: string
          sort_order: number
          tagline: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          badge: string
          benefits?: NonNullable<Json>
          dot_price?: number
          duration_days?: number
          highlighted?: boolean
          is_active?: boolean
          name: string
          perks?: string[]
          slug: string
          sort_order?: number
          tagline?: string
          updated_at?: string
        }
        Update: {
          badge?: string
          benefits?: NonNullable<Json>
          dot_price?: number
          duration_days?: number
          highlighted?: boolean
          is_active?: boolean
          name?: string
          perks?: string[]
          slug?: string
          sort_order?: number
          tagline?: string
          updated_at?: string
        }
        Relationships: []
      }
      moderation_audit: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          id: string
          reason: string
          target_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          id?: string
          reason: string
          target_id: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          id?: string
          reason?: string
          target_id?: string
        }
        Relationships: []
      }
      moment_likes: {
        Row: {
          created_at: string
          id: string
          moment_id: string
          reaction: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          moment_id: string
          reaction?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          moment_id?: string
          reaction?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "moment_likes_moment_id_fkey"
            columns: ["moment_id"]
            isOneToOne: false
            referencedRelation: "moments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "moment_likes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      moment_repings: {
        Row: {
          audience: string
          caption: string | null
          created_at: string
          id: string
          moment_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          audience?: string
          caption?: string | null
          created_at?: string
          id?: string
          moment_id: string
          user_id: string
        }
        Update: {
          audience?: string
          caption?: string | null
          created_at?: string
          id?: string
          moment_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "moment_repings_moment_id_fkey"
            columns: ["moment_id"]
            isOneToOne: false
            referencedRelation: "moments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "moment_repings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      moment_replies: {
        Row: {
          created_at: string
          id: string
          message: string
          moment_id: string
          recipient_id: string
          sender_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          message: string
          moment_id: string
          recipient_id: string
          sender_id: string
        }
        Update: {
          created_at?: string
          id?: string
          message?: string
          moment_id?: string
          recipient_id?: string
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "moment_replies_moment_id_fkey"
            columns: ["moment_id"]
            isOneToOne: false
            referencedRelation: "moments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "moment_replies_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "moment_replies_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      moment_views: {
        Row: {
          id: string
          moment_id: string
          viewed_at: string
          viewer_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          moment_id: string
          viewed_at?: string
          viewer_id: string
        }
        Update: {
          id?: string
          moment_id?: string
          viewed_at?: string
          viewer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "moment_views_moment_id_fkey"
            columns: ["moment_id"]
            isOneToOne: false
            referencedRelation: "moments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "moment_views_viewer_id_fkey"
            columns: ["viewer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      moments: {
        Row: {
          allow_comments: boolean
          allow_repings: boolean
          allow_sharing: boolean
          audience: string
          author_id: string
          caption: string | null
          created_at: string
          deleted_at: string | null
          duration: number
          expires_at: string
          forum_id: string | null
          hub_id: string | null
          id: string
          is_archived: boolean
          is_discoverable: boolean
          like_count: number
          location: string | null
          media_type: string
          media_url: string
          mentions: Json | null
          overlay_text: string | null
          ping_id: string | null
          project_name: string | null
          reping_count: number
          reply_count: number
          stickers: Json | null
          updated_at: string
          view_count: number
        }
        ComputedFields: never
        Insert: {
          allow_comments?: boolean
          allow_repings?: boolean
          allow_sharing?: boolean
          audience?: string
          author_id: string
          caption?: string | null
          created_at?: string
          deleted_at?: string | null
          duration?: number
          expires_at?: string
          forum_id?: string | null
          hub_id?: string | null
          id?: string
          is_archived?: boolean
          is_discoverable?: boolean
          like_count?: number
          location?: string | null
          media_type?: string
          media_url: string
          mentions?: Json | null
          overlay_text?: string | null
          ping_id?: string | null
          project_name?: string | null
          reping_count?: number
          reply_count?: number
          stickers?: Json | null
          updated_at?: string
          view_count?: number
        }
        Update: {
          allow_comments?: boolean
          allow_repings?: boolean
          allow_sharing?: boolean
          audience?: string
          author_id?: string
          caption?: string | null
          created_at?: string
          deleted_at?: string | null
          duration?: number
          expires_at?: string
          forum_id?: string | null
          hub_id?: string | null
          id?: string
          is_archived?: boolean
          is_discoverable?: boolean
          like_count?: number
          location?: string | null
          media_type?: string
          media_url?: string
          mentions?: Json | null
          overlay_text?: string | null
          ping_id?: string | null
          project_name?: string | null
          reping_count?: number
          reply_count?: number
          stickers?: Json | null
          updated_at?: string
          view_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "moments_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "moments_forum_id_fkey"
            columns: ["forum_id"]
            isOneToOne: false
            referencedRelation: "hub_forums"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "moments_hub_id_fkey"
            columns: ["hub_id"]
            isOneToOne: false
            referencedRelation: "hubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "moments_ping_id_fkey"
            columns: ["ping_id"]
            isOneToOne: false
            referencedRelation: "pings"
            referencedColumns: ["id"]
          },
        ]
      }
      monetization_offerings: {
        Row: {
          billing_mode: string
          category: string
          display_order: number
          dot_credit_cost: number | null
          features: NonNullable<Json>
          is_compulsory: boolean
          linked_tier: string | null
          live_payment_enabled: boolean
          slug: string
          summary: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          billing_mode: string
          category: string
          display_order?: number
          dot_credit_cost?: number | null
          features?: NonNullable<Json>
          is_compulsory?: boolean
          linked_tier?: string | null
          live_payment_enabled?: boolean
          slug: string
          summary: string
          title: string
          updated_at?: string
        }
        Update: {
          billing_mode?: string
          category?: string
          display_order?: number
          dot_credit_cost?: number | null
          features?: NonNullable<Json>
          is_compulsory?: boolean
          linked_tier?: string | null
          live_payment_enabled?: boolean
          slug?: string
          summary?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      music_tracks: {
        Row: {
          artist: string
          available_regions: string[]
          created_at: string
          duration_sec: number
          id: string
          license_status: string
          ownership_declared: boolean
          preview_url: string | null
          provider: string
          provider_track_id: string | null
          title: string
          uploader_id: string | null
        }
        ComputedFields: never
        Insert: {
          artist: string
          available_regions?: string[]
          created_at?: string
          duration_sec: number
          id?: string
          license_status?: string
          ownership_declared?: boolean
          preview_url?: string | null
          provider?: string
          provider_track_id?: string | null
          title: string
          uploader_id?: string | null
        }
        Update: {
          artist?: string
          available_regions?: string[]
          created_at?: string
          duration_sec?: number
          id?: string
          license_status?: string
          ownership_declared?: boolean
          preview_url?: string | null
          provider?: string
          provider_track_id?: string | null
          title?: string
          uploader_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "music_tracks_uploader_id_fkey"
            columns: ["uploader_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          actor_id: string | null
          body: string
          comment_id: string | null
          created_at: string
          group_key: string | null
          href: string
          id: string
          kind: string
          ping_id: string | null
          read_at: string | null
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          body?: string
          comment_id?: string | null
          created_at?: string
          group_key?: string | null
          href?: string
          id?: string
          kind: string
          ping_id?: string | null
          read_at?: string | null
          title?: string
          user_id: string
        }
        Update: {
          actor_id?: string | null
          body?: string
          comment_id?: string | null
          created_at?: string
          group_key?: string | null
          href?: string
          id?: string
          kind?: string
          ping_id?: string | null
          read_at?: string | null
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_comment_id_fkey"
            columns: ["comment_id"]
            isOneToOne: false
            referencedRelation: "comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_ping_id_fkey"
            columns: ["ping_id"]
            isOneToOne: false
            referencedRelation: "pings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      oauth_access_tokens: {
        Row: {
          app_id: string
          created_at: string
          expires_at: string
          id: string
          revoked_at: string | null
          scopes: string[]
          token_hash: string
          token_prefix: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          app_id: string
          created_at?: string
          expires_at: string
          id?: string
          revoked_at?: string | null
          scopes?: string[]
          token_hash: string
          token_prefix: string
          user_id: string
        }
        Update: {
          app_id?: string
          created_at?: string
          expires_at?: string
          id?: string
          revoked_at?: string | null
          scopes?: string[]
          token_hash?: string
          token_prefix?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "oauth_access_tokens_app_id_fkey"
            columns: ["app_id"]
            isOneToOne: false
            referencedRelation: "developer_apps"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "oauth_access_tokens_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      oauth_authorization_codes: {
        Row: {
          app_id: string
          code_challenge: string
          code_challenge_method: string
          code_hash: string
          consumed_at: string | null
          created_at: string
          expires_at: string
          id: string
          redirect_uri: string
          scopes: string[]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          app_id: string
          code_challenge: string
          code_challenge_method?: string
          code_hash: string
          consumed_at?: string | null
          created_at?: string
          expires_at: string
          id?: string
          redirect_uri: string
          scopes?: string[]
          user_id: string
        }
        Update: {
          app_id?: string
          code_challenge?: string
          code_challenge_method?: string
          code_hash?: string
          consumed_at?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          redirect_uri?: string
          scopes?: string[]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "oauth_authorization_codes_app_id_fkey"
            columns: ["app_id"]
            isOneToOne: false
            referencedRelation: "developer_apps"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "oauth_authorization_codes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ping_clips: {
        Row: {
          caption: string
          captions_text: string | null
          created_at: string
          creator_id: string
          dot_tags: string[]
          duration_sec: number | null
          hidden_at: string | null
          id: string
          likes_count: number
          linked_ping_id: string | null
          poster_url: string | null
          processing_status: string
          replies_count: number
          saves_count: number
          shares_count: number
          source_moment_id: string | null
          updated_at: string
          video_url: string
          views_count: number
          visibility: string
        }
        ComputedFields: never
        Insert: {
          caption?: string
          captions_text?: string | null
          created_at?: string
          creator_id: string
          dot_tags?: string[]
          duration_sec?: number | null
          hidden_at?: string | null
          id?: string
          likes_count?: number
          linked_ping_id?: string | null
          poster_url?: string | null
          processing_status?: string
          replies_count?: number
          saves_count?: number
          shares_count?: number
          source_moment_id?: string | null
          updated_at?: string
          video_url: string
          views_count?: number
          visibility?: string
        }
        Update: {
          caption?: string
          captions_text?: string | null
          created_at?: string
          creator_id?: string
          dot_tags?: string[]
          duration_sec?: number | null
          hidden_at?: string | null
          id?: string
          likes_count?: number
          linked_ping_id?: string | null
          poster_url?: string | null
          processing_status?: string
          replies_count?: number
          saves_count?: number
          shares_count?: number
          source_moment_id?: string | null
          updated_at?: string
          video_url?: string
          views_count?: number
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "ping_clips_creator_id_fkey"
            columns: ["creator_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ping_clips_linked_ping_id_fkey"
            columns: ["linked_ping_id"]
            isOneToOne: false
            referencedRelation: "pings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ping_clips_source_moment_id_fkey"
            columns: ["source_moment_id"]
            isOneToOne: false
            referencedRelation: "moments"
            referencedColumns: ["id"]
          },
        ]
      }
      ping_dot_tags: {
        Row: {
          created_at: string
          ping_id: string
          tag_slug: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          ping_id: string
          tag_slug: string
        }
        Update: {
          created_at?: string
          ping_id?: string
          tag_slug?: string
        }
        Relationships: [
          {
            foreignKeyName: "ping_dot_tags_ping_id_fkey"
            columns: ["ping_id"]
            isOneToOne: false
            referencedRelation: "pings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ping_dot_tags_tag_slug_fkey"
            columns: ["tag_slug"]
            isOneToOne: false
            referencedRelation: "dot_tags"
            referencedColumns: ["slug"]
          },
        ]
      }
      ping_poll_options: {
        Row: {
          id: string
          label: string
          poll_id: string
          position: number
        }
        ComputedFields: never
        Insert: {
          id?: string
          label: string
          poll_id: string
          position?: number
        }
        Update: {
          id?: string
          label?: string
          poll_id?: string
          position?: number
        }
        Relationships: [
          {
            foreignKeyName: "ping_poll_options_poll_id_fkey"
            columns: ["poll_id"]
            isOneToOne: false
            referencedRelation: "ping_polls"
            referencedColumns: ["id"]
          },
        ]
      }
      ping_poll_votes: {
        Row: {
          created_at: string
          option_id: string
          poll_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          option_id: string
          poll_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          option_id?: string
          poll_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ping_poll_votes_option_id_fkey"
            columns: ["option_id"]
            isOneToOne: false
            referencedRelation: "ping_poll_options"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ping_poll_votes_poll_id_fkey"
            columns: ["poll_id"]
            isOneToOne: false
            referencedRelation: "ping_polls"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ping_poll_votes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ping_polls: {
        Row: {
          created_at: string
          created_by: string
          expires_at: string | null
          id: string
          ping_id: string
          question: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          expires_at?: string | null
          id?: string
          ping_id: string
          question: string
        }
        Update: {
          created_at?: string
          created_by?: string
          expires_at?: string | null
          id?: string
          ping_id?: string
          question?: string
        }
        Relationships: [
          {
            foreignKeyName: "ping_polls_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ping_polls_ping_id_fkey"
            columns: ["ping_id"]
            isOneToOne: true
            referencedRelation: "pings"
            referencedColumns: ["id"]
          },
        ]
      }
      ping_reactions: {
        Row: {
          created_at: string
          ping_id: string
          reaction: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          ping_id: string
          reaction: string
          user_id: string
        }
        Update: {
          created_at?: string
          ping_id?: string
          reaction?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ping_reactions_ping_id_fkey"
            columns: ["ping_id"]
            isOneToOne: false
            referencedRelation: "pings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ping_reactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ping_read_receipts: {
        Row: {
          delivered_at: string
          hub_id: string
          last_interacted_at: string
          message_id: string
          read_at: string | null
          recipient_id: string
        }
        ComputedFields: never
        Insert: {
          delivered_at?: string
          hub_id: string
          last_interacted_at?: string
          message_id: string
          read_at?: string | null
          recipient_id: string
        }
        Update: {
          delivered_at?: string
          hub_id?: string
          last_interacted_at?: string
          message_id?: string
          read_at?: string | null
          recipient_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ping_read_receipts_hub_id_fkey"
            columns: ["hub_id"]
            isOneToOne: false
            referencedRelation: "hubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ping_read_receipts_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "hub_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ping_read_receipts_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ping_video_views: {
        Row: {
          completed: boolean
          created_at: string
          id: string
          ping_id: string
          viewer_id: string | null
          watch_seconds: number
        }
        ComputedFields: never
        Insert: {
          completed?: boolean
          created_at?: string
          id?: string
          ping_id: string
          viewer_id?: string | null
          watch_seconds?: number
        }
        Update: {
          completed?: boolean
          created_at?: string
          id?: string
          ping_id?: string
          viewer_id?: string | null
          watch_seconds?: number
        }
        Relationships: [
          {
            foreignKeyName: "ping_video_views_ping_id_fkey"
            columns: ["ping_id"]
            isOneToOne: false
            referencedRelation: "pings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ping_video_views_viewer_id_fkey"
            columns: ["viewer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      pings: {
        Row: {
          captions_text: string | null
          category: string
          content: string
          content_format: string
          created_at: string
          cta_label: string | null
          cta_url: string | null
          desired_outcome: string | null
          dot_tags: string[]
          hashtags: string[]
          headline: string | null
          hidden_at: string | null
          id: string
          image_url: string | null
          imported_source_platform: string | null
          imported_source_url: string | null
          location_tag: string | null
          media_duration_sec: number | null
          media_urls: string[] | null
          mentions: string[]
          needs: string[] | null
          offers: string[] | null
          poster_url: string | null
          processing_status: string
          scheduled_for: string | null
          skills: string[] | null
          source_comment_id: string | null
          source_ping_id: string | null
          updated_at: string
          user_id: string
          visibility: string
        }
        ComputedFields: never
        Insert: {
          captions_text?: string | null
          category?: string
          content: string
          content_format?: string
          created_at?: string
          cta_label?: string | null
          cta_url?: string | null
          desired_outcome?: string | null
          dot_tags?: string[]
          hashtags?: string[]
          headline?: string | null
          hidden_at?: string | null
          id?: string
          image_url?: string | null
          imported_source_platform?: string | null
          imported_source_url?: string | null
          location_tag?: string | null
          media_duration_sec?: number | null
          media_urls?: string[] | null
          mentions?: string[]
          needs?: string[] | null
          offers?: string[] | null
          poster_url?: string | null
          processing_status?: string
          scheduled_for?: string | null
          skills?: string[] | null
          source_comment_id?: string | null
          source_ping_id?: string | null
          updated_at?: string
          user_id: string
          visibility?: string
        }
        Update: {
          captions_text?: string | null
          category?: string
          content?: string
          content_format?: string
          created_at?: string
          cta_label?: string | null
          cta_url?: string | null
          desired_outcome?: string | null
          dot_tags?: string[]
          hashtags?: string[]
          headline?: string | null
          hidden_at?: string | null
          id?: string
          image_url?: string | null
          imported_source_platform?: string | null
          imported_source_url?: string | null
          location_tag?: string | null
          media_duration_sec?: number | null
          media_urls?: string[] | null
          mentions?: string[]
          needs?: string[] | null
          offers?: string[] | null
          poster_url?: string | null
          processing_status?: string
          scheduled_for?: string | null
          skills?: string[] | null
          source_comment_id?: string | null
          source_ping_id?: string | null
          updated_at?: string
          user_id?: string
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "pings_source_comment_id_fkey"
            columns: ["source_comment_id"]
            isOneToOne: false
            referencedRelation: "comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pings_source_ping_id_fkey"
            columns: ["source_ping_id"]
            isOneToOne: false
            referencedRelation: "pings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      private_message_reactions: {
        Row: {
          created_at: string
          emoji: string
          message_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          emoji: string
          message_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          emoji?: string
          message_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "private_message_reactions_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "private_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "private_message_reactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      private_messages: {
        Row: {
          content: string
          conversation_id: string
          created_at: string
          deleted_at: string | null
          edited_at: string | null
          expired_at: string | null
          expires_at: string | null
          first_viewed_at: string | null
          forwarded_from_id: string | null
          id: string
          is_pending_request_msg: boolean
          is_pinned: boolean
          is_saved_in_chat: boolean
          is_system: boolean
          media_meta: NonNullable<Json>
          media_size_bytes: number
          media_type: string | null
          media_url: string | null
          reply_to_id: string | null
          retention_policy: string | null
          sender_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          content: string
          conversation_id: string
          created_at?: string
          deleted_at?: string | null
          edited_at?: string | null
          expired_at?: string | null
          expires_at?: string | null
          first_viewed_at?: string | null
          forwarded_from_id?: string | null
          id?: string
          is_pending_request_msg?: boolean
          is_pinned?: boolean
          is_saved_in_chat?: boolean
          is_system?: boolean
          media_meta?: NonNullable<Json>
          media_size_bytes?: number
          media_type?: string | null
          media_url?: string | null
          reply_to_id?: string | null
          retention_policy?: string | null
          sender_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          content?: string
          conversation_id?: string
          created_at?: string
          deleted_at?: string | null
          edited_at?: string | null
          expired_at?: string | null
          expires_at?: string | null
          first_viewed_at?: string | null
          forwarded_from_id?: string | null
          id?: string
          is_pending_request_msg?: boolean
          is_pinned?: boolean
          is_saved_in_chat?: boolean
          is_system?: boolean
          media_meta?: NonNullable<Json>
          media_size_bytes?: number
          media_type?: string | null
          media_url?: string | null
          reply_to_id?: string | null
          retention_policy?: string | null
          sender_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "private_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "private_messages_reply_to_id_fkey"
            columns: ["reply_to_id"]
            isOneToOne: false
            referencedRelation: "private_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "private_messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profile_connections: {
        Row: {
          created_at: string
          handle: string
          id: string
          is_primary: boolean
          is_public: boolean
          platform: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          handle: string
          id?: string
          is_primary?: boolean
          is_public?: boolean
          platform: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          handle?: string
          id?: string
          is_primary?: boolean
          is_public?: boolean
          platform?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profile_connections_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profile_reports: {
        Row: {
          created_at: string
          details: string | null
          id: string
          reason: string
          reported_user_id: string
          reporter_id: string
          resolved_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          details?: string | null
          id?: string
          reason: string
          reported_user_id: string
          reporter_id: string
          resolved_at?: string | null
        }
        Update: {
          created_at?: string
          details?: string | null
          id?: string
          reason?: string
          reported_user_id?: string
          reporter_id?: string
          resolved_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "profile_reports_reported_user_id_fkey"
            columns: ["reported_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profile_reports_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          appearance_preferences: NonNullable<Json>
          avatar_url: string | null
          bio: string
          country: string
          created_at: string
          display_name: string
          id: string
          interests: string[]
          location: string
          low_bandwidth_mode: boolean
          onboarding_completed_at: string | null
          participation_pathways: string[]
          preferred_locale: string
          profile_visibility: string
          username: string
          website_url: string | null
        }
        ComputedFields: never
        Insert: {
          appearance_preferences?: NonNullable<Json>
          avatar_url?: string | null
          bio?: string
          country?: string
          created_at?: string
          display_name?: string
          id: string
          interests?: string[]
          location?: string
          low_bandwidth_mode?: boolean
          onboarding_completed_at?: string | null
          participation_pathways?: string[]
          preferred_locale?: string
          profile_visibility?: string
          username: string
          website_url?: string | null
        }
        Update: {
          appearance_preferences?: NonNullable<Json>
          avatar_url?: string | null
          bio?: string
          country?: string
          created_at?: string
          display_name?: string
          id?: string
          interests?: string[]
          location?: string
          low_bandwidth_mode?: boolean
          onboarding_completed_at?: string | null
          participation_pathways?: string[]
          preferred_locale?: string
          profile_visibility?: string
          username?: string
          website_url?: string | null
        }
        Relationships: []
      }
      reports: {
        Row: {
          created_at: string
          details: string | null
          id: string
          ping_id: string
          reason: string
          reporter_id: string
          resolved_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          details?: string | null
          id?: string
          ping_id: string
          reason: string
          reporter_id: string
          resolved_at?: string | null
        }
        Update: {
          created_at?: string
          details?: string | null
          id?: string
          ping_id?: string
          reason?: string
          reporter_id?: string
          resolved_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "reports_ping_id_fkey"
            columns: ["ping_id"]
            isOneToOne: false
            referencedRelation: "pings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      saved_messages: {
        Row: {
          created_at: string
          message_id: string
          saved_bytes: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          message_id: string
          saved_bytes?: number
          user_id: string
        }
        Update: {
          created_at?: string
          message_id?: string
          saved_bytes?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "saved_messages_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "private_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "saved_messages_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      saved_pings: {
        Row: {
          created_at: string
          ping_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          ping_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          ping_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "saved_pings_ping_id_fkey"
            columns: ["ping_id"]
            isOneToOne: false
            referencedRelation: "pings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "saved_pings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      share_events: {
        Row: {
          created_at: string
          destination: string
          event_kind: string
          id: string
          referrer_domain: string | null
          share_code: string | null
          sharer_id: string | null
          target_id: string
          target_type: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          destination?: string
          event_kind: string
          id?: string
          referrer_domain?: string | null
          share_code?: string | null
          sharer_id?: string | null
          target_id: string
          target_type: string
        }
        Update: {
          created_at?: string
          destination?: string
          event_kind?: string
          id?: string
          referrer_domain?: string | null
          share_code?: string | null
          sharer_id?: string | null
          target_id?: string
          target_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "share_events_sharer_id_fkey"
            columns: ["sharer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      signal_applications: {
        Row: {
          applicant_id: string
          cover_note: string
          created_at: string
          id: string
          opportunity_id: string
          portfolio_url: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          applicant_id: string
          cover_note: string
          created_at?: string
          id?: string
          opportunity_id: string
          portfolio_url?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          applicant_id?: string
          cover_note?: string
          created_at?: string
          id?: string
          opportunity_id?: string
          portfolio_url?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "signal_applications_applicant_id_fkey"
            columns: ["applicant_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "signal_applications_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "signal_opportunities"
            referencedColumns: ["id"]
          },
        ]
      }
      signal_followers: {
        Row: {
          created_at: string
          notifications_enabled: boolean
          signal_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          notifications_enabled?: boolean
          signal_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          notifications_enabled?: boolean
          signal_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "signal_followers_signal_id_fkey"
            columns: ["signal_id"]
            isOneToOne: false
            referencedRelation: "signals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "signal_followers_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      signal_messages: {
        Row: {
          content: string
          created_at: string
          deleted_at: string | null
          id: string
          parent_id: string | null
          sender_id: string
          signal_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          parent_id?: string | null
          sender_id: string
          signal_id: string
          updated_at?: string
        }
        Update: {
          content?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          parent_id?: string | null
          sender_id?: string
          signal_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "signal_messages_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "signal_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "signal_messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "signal_messages_signal_id_fkey"
            columns: ["signal_id"]
            isOneToOne: false
            referencedRelation: "signals"
            referencedColumns: ["id"]
          },
        ]
      }
      signal_opportunities: {
        Row: {
          category: string
          created_at: string
          description: string
          eligibility: string
          expires_at: string | null
          id: string
          location: string
          publisher_id: string
          required_info: string
          signal_id: string | null
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          description: string
          eligibility?: string
          expires_at?: string | null
          id?: string
          location?: string
          publisher_id: string
          required_info?: string
          signal_id?: string | null
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          description?: string
          eligibility?: string
          expires_at?: string | null
          id?: string
          location?: string
          publisher_id?: string
          required_info?: string
          signal_id?: string | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "signal_opportunities_publisher_id_fkey"
            columns: ["publisher_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "signal_opportunities_signal_id_fkey"
            columns: ["signal_id"]
            isOneToOne: false
            referencedRelation: "signals"
            referencedColumns: ["id"]
          },
        ]
      }
      signal_posts: {
        Row: {
          author_id: string
          category: string
          content: string
          created_at: string
          id: string
          is_urgent: boolean
          media_urls: NonNullable<Json>
          read_count: number
          signal_id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          category?: string
          content: string
          created_at?: string
          id?: string
          is_urgent?: boolean
          media_urls?: NonNullable<Json>
          read_count?: number
          signal_id: string
          title: string
          updated_at?: string
        }
        Update: {
          author_id?: string
          category?: string
          content?: string
          created_at?: string
          id?: string
          is_urgent?: boolean
          media_urls?: NonNullable<Json>
          read_count?: number
          signal_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "signal_posts_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "signal_posts_signal_id_fkey"
            columns: ["signal_id"]
            isOneToOne: false
            referencedRelation: "signals"
            referencedColumns: ["id"]
          },
        ]
      }
      signal_publishers: {
        Row: {
          assigned_by: string | null
          created_at: string
          role: string
          signal_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_by?: string | null
          created_at?: string
          role?: string
          signal_id: string
          user_id: string
        }
        Update: {
          assigned_by?: string | null
          created_at?: string
          role?: string
          signal_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "signal_publishers_assigned_by_fkey"
            columns: ["assigned_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "signal_publishers_signal_id_fkey"
            columns: ["signal_id"]
            isOneToOne: false
            referencedRelation: "signals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "signal_publishers_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      signal_reads: {
        Row: {
          post_id: string
          read_at: string
          signal_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          post_id: string
          read_at?: string
          signal_id: string
          user_id: string
        }
        Update: {
          post_id?: string
          read_at?: string
          signal_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "signal_reads_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "signal_posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "signal_reads_signal_id_fkey"
            columns: ["signal_id"]
            isOneToOne: false
            referencedRelation: "signals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "signal_reads_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      signals: {
        Row: {
          avatar_url: string | null
          cover_url: string | null
          created_at: string
          created_by: string
          description: string
          follower_count: number
          id: string
          institution_type: string
          name: string
          post_count: number
          slug: string
          tagline: string
          updated_at: string
          verification_details: NonNullable<Json>
          verification_status: string
          verified: boolean
          website_url: string | null
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          cover_url?: string | null
          created_at?: string
          created_by: string
          description?: string
          follower_count?: number
          id?: string
          institution_type?: string
          name: string
          post_count?: number
          slug: string
          tagline?: string
          updated_at?: string
          verification_details?: NonNullable<Json>
          verification_status?: string
          verified?: boolean
          website_url?: string | null
        }
        Update: {
          avatar_url?: string | null
          cover_url?: string | null
          created_at?: string
          created_by?: string
          description?: string
          follower_count?: number
          id?: string
          institution_type?: string
          name?: string
          post_count?: number
          slug?: string
          tagline?: string
          updated_at?: string
          verification_details?: NonNullable<Json>
          verification_status?: string
          verified?: boolean
          website_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "signals_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      spotlight_candidates: {
        Row: {
          ai_advisory_summary: string | null
          business_id: string | null
          created_at: string
          created_by: string | null
          evidence_urls: string[]
          founder_id: string
          headline: string
          human_approved_at: string | null
          human_approved_by: string | null
          id: string
          is_private_submission: boolean
          pro_verified_at: string | null
          problem_statement: string
          selection_reason: string
          source_ref_id: string | null
          source_type: string
          status: string
          story_pitch: string
          traction_evidence: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ai_advisory_summary?: string | null
          business_id?: string | null
          created_at?: string
          created_by?: string | null
          evidence_urls?: string[]
          founder_id: string
          headline: string
          human_approved_at?: string | null
          human_approved_by?: string | null
          id?: string
          is_private_submission?: boolean
          pro_verified_at?: string | null
          problem_statement?: string
          selection_reason?: string
          source_ref_id?: string | null
          source_type: string
          status?: string
          story_pitch: string
          traction_evidence?: string
          updated_at?: string
        }
        Update: {
          ai_advisory_summary?: string | null
          business_id?: string | null
          created_at?: string
          created_by?: string | null
          evidence_urls?: string[]
          founder_id?: string
          headline?: string
          human_approved_at?: string | null
          human_approved_by?: string | null
          id?: string
          is_private_submission?: boolean
          pro_verified_at?: string | null
          problem_statement?: string
          selection_reason?: string
          source_ref_id?: string | null
          source_type?: string
          status?: string
          story_pitch?: string
          traction_evidence?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "spotlight_candidates_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "business_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "spotlight_candidates_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "spotlight_candidates_founder_id_fkey"
            columns: ["founder_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "spotlight_candidates_human_approved_by_fkey"
            columns: ["human_approved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      spotlight_distribution_records: {
        Row: {
          channel: string
          clicks_count: number
          id: string
          impressions_count: number
          notifications_sent: number
          publication_id: string
          shares_count: number
          updated_at: string
          views_count: number
        }
        ComputedFields: never
        Insert: {
          channel: string
          clicks_count?: number
          id?: string
          impressions_count?: number
          notifications_sent?: number
          publication_id: string
          shares_count?: number
          updated_at?: string
          views_count?: number
        }
        Update: {
          channel?: string
          clicks_count?: number
          id?: string
          impressions_count?: number
          notifications_sent?: number
          publication_id?: string
          shares_count?: number
          updated_at?: string
          views_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "spotlight_distribution_records_publication_id_fkey"
            columns: ["publication_id"]
            isOneToOne: false
            referencedRelation: "spotlight_publications"
            referencedColumns: ["id"]
          },
        ]
      }
      spotlight_editorial_audit_logs: {
        Row: {
          action: string
          actor_id: string
          created_at: string
          id: string
          metadata: NonNullable<Json>
          reason: string
          target_id: string | null
          target_type: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id: string
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          reason?: string
          target_id?: string | null
          target_type: string
        }
        Update: {
          action?: string
          actor_id?: string
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          reason?: string
          target_id?: string | null
          target_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "spotlight_editorial_audit_logs_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      spotlight_evaluations: {
        Row: {
          candidate_id: string
          created_at: string
          evaluator_id: string
          id: string
          internal_notes: string
          recommendation: string
          scores: NonNullable<Json>
          updated_at: string
          weighted_total: number
        }
        ComputedFields: never
        Insert: {
          candidate_id: string
          created_at?: string
          evaluator_id: string
          id?: string
          internal_notes?: string
          recommendation?: string
          scores?: NonNullable<Json>
          updated_at?: string
          weighted_total?: number
        }
        Update: {
          candidate_id?: string
          created_at?: string
          evaluator_id?: string
          id?: string
          internal_notes?: string
          recommendation?: string
          scores?: NonNullable<Json>
          updated_at?: string
          weighted_total?: number
        }
        Relationships: [
          {
            foreignKeyName: "spotlight_evaluations_candidate_id_fkey"
            columns: ["candidate_id"]
            isOneToOne: false
            referencedRelation: "spotlight_candidates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "spotlight_evaluations_evaluator_id_fkey"
            columns: ["evaluator_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      spotlight_nominations: {
        Row: {
          candidate_id: string
          created_at: string
          id: string
          nomination_reason: string
          nominator_id: string
          supporting_links: string[]
        }
        ComputedFields: never
        Insert: {
          candidate_id: string
          created_at?: string
          id?: string
          nomination_reason: string
          nominator_id: string
          supporting_links?: string[]
        }
        Update: {
          candidate_id?: string
          created_at?: string
          id?: string
          nomination_reason?: string
          nominator_id?: string
          supporting_links?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "spotlight_nominations_candidate_id_fkey"
            columns: ["candidate_id"]
            isOneToOne: false
            referencedRelation: "spotlight_candidates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "spotlight_nominations_nominator_id_fkey"
            columns: ["nominator_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      spotlight_publications: {
        Row: {
          business_description: string
          business_id: string | null
          candidate_id: string | null
          correction_note: string
          created_at: string
          distribution_config: NonNullable<Json>
          dot_tags: string[]
          editor_id: string | null
          editorial_intro: string
          evidence_achievements: string[]
          featured_clip_ids: string[]
          featured_moment_ids: string[]
          featured_ping_ids: string[]
          founder_id: string
          founder_portrait_url: string | null
          founder_story: string
          id: string
          media_urls: string[]
          problem_solved: string
          product_solution: string
          published_at: string | null
          published_by_official_account: boolean
          retracted_at: string | null
          scheduled_for: string | null
          slug: string
          status: string
          template_layout: string
          title: string
          updated_at: string
          video_interview_url: string | null
        }
        ComputedFields: never
        Insert: {
          business_description?: string
          business_id?: string | null
          candidate_id?: string | null
          correction_note?: string
          created_at?: string
          distribution_config?: NonNullable<Json>
          dot_tags?: string[]
          editor_id?: string | null
          editorial_intro?: string
          evidence_achievements?: string[]
          featured_clip_ids?: string[]
          featured_moment_ids?: string[]
          featured_ping_ids?: string[]
          founder_id: string
          founder_portrait_url?: string | null
          founder_story: string
          id?: string
          media_urls?: string[]
          problem_solved?: string
          product_solution?: string
          published_at?: string | null
          published_by_official_account?: boolean
          retracted_at?: string | null
          scheduled_for?: string | null
          slug: string
          status?: string
          template_layout?: string
          title: string
          updated_at?: string
          video_interview_url?: string | null
        }
        Update: {
          business_description?: string
          business_id?: string | null
          candidate_id?: string | null
          correction_note?: string
          created_at?: string
          distribution_config?: NonNullable<Json>
          dot_tags?: string[]
          editor_id?: string | null
          editorial_intro?: string
          evidence_achievements?: string[]
          featured_clip_ids?: string[]
          featured_moment_ids?: string[]
          featured_ping_ids?: string[]
          founder_id?: string
          founder_portrait_url?: string | null
          founder_story?: string
          id?: string
          media_urls?: string[]
          problem_solved?: string
          product_solution?: string
          published_at?: string | null
          published_by_official_account?: boolean
          retracted_at?: string | null
          scheduled_for?: string | null
          slug?: string
          status?: string
          template_layout?: string
          title?: string
          updated_at?: string
          video_interview_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "spotlight_publications_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "business_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "spotlight_publications_candidate_id_fkey"
            columns: ["candidate_id"]
            isOneToOne: true
            referencedRelation: "spotlight_candidates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "spotlight_publications_editor_id_fkey"
            columns: ["editor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "spotlight_publications_founder_id_fkey"
            columns: ["founder_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      spotlight_rubric_config: {
        Row: {
          dimensions: NonNullable<Json>
          id: string
          monthly_selection_capacity: number | null
          notification_frequency_cap_days: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          dimensions?: NonNullable<Json>
          id?: string
          monthly_selection_capacity?: number | null
          notification_frequency_cap_days?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          dimensions?: NonNullable<Json>
          id?: string
          monthly_selection_capacity?: number | null
          notification_frequency_cap_days?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "spotlight_rubric_config_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      subscription_entitlements: {
        Row: {
          auto_renew: boolean
          cancelled_at: string | null
          entitlements: NonNullable<Json>
          expires_at: string | null
          metadata: NonNullable<Json>
          plan_slug: string
          started_at: string
          status: string
          status_updated_by: string | null
          suspended_reason: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auto_renew?: boolean
          cancelled_at?: string | null
          entitlements?: NonNullable<Json>
          expires_at?: string | null
          metadata?: NonNullable<Json>
          plan_slug: string
          started_at?: string
          status?: string
          status_updated_by?: string | null
          suspended_reason?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          auto_renew?: boolean
          cancelled_at?: string | null
          entitlements?: NonNullable<Json>
          expires_at?: string | null
          metadata?: NonNullable<Json>
          plan_slug?: string
          started_at?: string
          status?: string
          status_updated_by?: string | null
          suspended_reason?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscription_entitlements_plan_slug_fkey"
            columns: ["plan_slug"]
            isOneToOne: false
            referencedRelation: "membership_plans"
            referencedColumns: ["slug"]
          },
          {
            foreignKeyName: "subscription_entitlements_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      subscription_receipts: {
        Row: {
          action: string
          created_at: string
          dot_charged: number
          id: string
          idempotency_key: string | null
          note: string
          period_end: string | null
          period_start: string
          plan_slug: string
          receipt_number: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          dot_charged?: number
          id?: string
          idempotency_key?: string | null
          note?: string
          period_end?: string | null
          period_start?: string
          plan_slug: string
          receipt_number: string
          user_id: string
        }
        Update: {
          action?: string
          created_at?: string
          dot_charged?: number
          id?: string
          idempotency_key?: string | null
          note?: string
          period_end?: string | null
          period_start?: string
          plan_slug?: string
          receipt_number?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscription_receipts_plan_slug_fkey"
            columns: ["plan_slug"]
            isOneToOne: false
            referencedRelation: "membership_plans"
            referencedColumns: ["slug"]
          },
          {
            foreignKeyName: "subscription_receipts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      system_error_logs: {
        Row: {
          category: string
          context: NonNullable<Json>
          created_at: string
          id: string
          message: string
          severity: string
          source: string
          status: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          context?: NonNullable<Json>
          created_at?: string
          id?: string
          message: string
          severity?: string
          source?: string
          status?: string
        }
        Update: {
          category?: string
          context?: NonNullable<Json>
          created_at?: string
          id?: string
          message?: string
          severity?: string
          source?: string
          status?: string
        }
        Relationships: []
      }
      user_blocks: {
        Row: {
          blocked_id: string
          blocker_id: string
          created_at: string
        }
        ComputedFields: never
        Insert: {
          blocked_id: string
          blocker_id: string
          created_at?: string
        }
        Update: {
          blocked_id?: string
          blocker_id?: string
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_blocks_blocked_id_fkey"
            columns: ["blocked_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_blocks_blocker_id_fkey"
            columns: ["blocker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_close_circle: {
        Row: {
          created_at: string
          id: string
          member_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          member_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          member_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_close_circle_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_close_circle_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_dot_tag_follows: {
        Row: {
          created_at: string
          tag_slug: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          tag_slug: string
          user_id: string
        }
        Update: {
          created_at?: string
          tag_slug?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_dot_tag_follows_tag_slug_fkey"
            columns: ["tag_slug"]
            isOneToOne: false
            referencedRelation: "dot_tags"
            referencedColumns: ["slug"]
          },
          {
            foreignKeyName: "user_dot_tag_follows_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_mutes: {
        Row: {
          created_at: string
          muted_id: string
          muter_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          muted_id: string
          muter_id: string
        }
        Update: {
          created_at?: string
          muted_id?: string
          muter_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_mutes_muted_id_fkey"
            columns: ["muted_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_mutes_muter_id_fkey"
            columns: ["muter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_presence_heartbeats: {
        Row: {
          last_seen_at: string
          surface: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          last_seen_at?: string
          surface?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          last_seen_at?: string
          surface?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_privacy_preferences: {
        Row: {
          active_presence_enabled: boolean
          default_chat_retention_policy: string
          dm_permission: string
          last_active_enabled: boolean
          notification_preferences: NonNullable<Json>
          read_receipts_enabled: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active_presence_enabled?: boolean
          default_chat_retention_policy?: string
          dm_permission?: string
          last_active_enabled?: boolean
          notification_preferences?: NonNullable<Json>
          read_receipts_enabled?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          active_presence_enabled?: boolean
          default_chat_retention_policy?: string
          dm_permission?: string
          last_active_enabled?: boolean
          notification_preferences?: NonNullable<Json>
          read_receipts_enabled?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_privacy_preferences_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: string
          user_id?: string
        }
        Relationships: []
      }
      user_saved_accounts: {
        Row: {
          created_at: string
          target_user_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          target_user_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          target_user_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_saved_accounts_target_user_id_fkey"
            columns: ["target_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_saved_accounts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_topic_follows: {
        Row: {
          created_at: string
          topic_slug: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          topic_slug: string
          user_id: string
        }
        Update: {
          created_at?: string
          topic_slug?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_topic_follows_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      verification_audit: {
        Row: {
          actor_id: string | null
          created_at: string
          id: string
          new_status: string
          pathway_type: string
          previous_status: string | null
          reason: string
          user_id: string
          verification_domain: string
          verification_id: string | null
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          created_at?: string
          id?: string
          new_status: string
          pathway_type: string
          previous_status?: string | null
          reason?: string
          user_id: string
          verification_domain: string
          verification_id?: string | null
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          id?: string
          new_status?: string
          pathway_type?: string
          previous_status?: string | null
          reason?: string
          user_id?: string
          verification_domain?: string
          verification_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "verification_audit_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "verification_audit_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "verification_audit_verification_id_fkey"
            columns: ["verification_id"]
            isOneToOne: false
            referencedRelation: "account_verifications"
            referencedColumns: ["id"]
          },
        ]
      }
      verified_economic_outcomes: {
        Row: {
          beneficiary_user_id: string | null
          created_at: string
          currency: string
          external_reference: string
          gross_amount_minor: number
          id: string
          lead_event_id: string | null
          metadata: NonNullable<Json>
          net_amount_minor: number | null
          outcome_type: string
          payer_user_id: string | null
          platform_fee_minor: number
          provider: string
          settlement_status: string
          target_id: string | null
          target_type: string | null
          verified_at: string | null
          verified_by: string
        }
        ComputedFields: never
        Insert: {
          beneficiary_user_id?: string | null
          created_at?: string
          currency?: string
          external_reference: string
          gross_amount_minor: number
          id?: string
          lead_event_id?: string | null
          metadata?: NonNullable<Json>
          net_amount_minor?: never
          outcome_type: string
          payer_user_id?: string | null
          platform_fee_minor?: number
          provider: string
          settlement_status?: string
          target_id?: string | null
          target_type?: string | null
          verified_at?: string | null
          verified_by: string
        }
        Update: {
          beneficiary_user_id?: string | null
          created_at?: string
          currency?: string
          external_reference?: string
          gross_amount_minor?: number
          id?: string
          lead_event_id?: string | null
          metadata?: NonNullable<Json>
          net_amount_minor?: never
          outcome_type?: string
          payer_user_id?: string | null
          platform_fee_minor?: number
          provider?: string
          settlement_status?: string
          target_id?: string | null
          target_type?: string | null
          verified_at?: string | null
          verified_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "verified_economic_outcomes_beneficiary_user_id_fkey"
            columns: ["beneficiary_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "verified_economic_outcomes_lead_event_id_fkey"
            columns: ["lead_event_id"]
            isOneToOne: false
            referencedRelation: "economic_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "verified_economic_outcomes_payer_user_id_fkey"
            columns: ["payer_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      _emit_economic_event_internal: {
        Args: {
          _actor_user_id: string
          _attribution?: Json
          _dedupe_key?: string
          _event_category: string
          _event_type: string
          _metadata?: Json
          _source?: string
          _subject_user_id?: string
          _target_id?: string
          _target_type?: string
          _verification_tier?: string
        }
        Returns: string
      }
      accept_message_request: {
        Args: { p_conversation_id: string }
        Returns: Json
      }
      add_group_member: {
        Args: { p_conversation_id: string; p_target_user_id: string }
        Returns: boolean
      }
      add_signal_publisher: {
        Args: { _role?: string; _signal: string; _user: string }
        Returns: undefined
      }
      admin_control_centre_metrics: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      admin_economic_readiness: { Args: { _days?: number }; Returns: Json }
      admin_manage_feature_grant: {
        Args: {
          p_effect: string
          p_expires_at?: string
          p_feature_key: string
          p_reason?: string
          p_target_user_id: string
        }
        Returns: Json
      }
      admin_metrics: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_moderate: {
        Args: {
          _action: string
          _actor: string
          _reason: string
          _target: string
        }
        Returns: undefined
      }
      admin_moderate_boost_campaign: {
        Args: {
          p_action: string
          p_campaign_id: string
          p_reason: string
          p_refund_dots?: number
        }
        Returns: Json
      }
      admin_moderate_dot_tag: {
        Args: { p_slug: string; p_status: string }
        Returns: {
          category: string
          created_at: string
          created_by: string | null
          display_tag: string
          featured: boolean
          follower_count: number
          slug: string
          status: string
          updated_at: string
          usage_count: number
        }
        SetofOptions: {
          from: "*"
          to: "dot_tags"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_revoke_feature_grant: {
        Args: { p_grant_id: string; p_reason?: string }
        Returns: Json
      }
      admin_set_user_membership: {
        Args: {
          p_expires_at?: string
          p_plan_slug: string
          p_reason?: string
          p_status: string
          p_target_user_id: string
        }
        Returns: Json
      }
      admin_update_course_release_schedule: {
        Args: {
          p_courses_per_cycle: number
          p_interval_days: number
          p_min_score: number
          p_release_order: string[]
          p_require_leapfrog: boolean
        }
        Returns: {
          courses_per_cycle: number
          id: string
          min_assessment_score: number
          release_interval_days: number
          release_order: string[]
          require_leapfrog_completion: boolean
          updated_at: string
          updated_by: string | null
        }
        SetofOptions: {
          from: "*"
          to: "course_release_schedules"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_upsert_membership_plan: {
        Args: {
          p_badge: string
          p_benefits: Json
          p_dot_price: number
          p_duration_days: number
          p_is_active?: boolean
          p_name: string
          p_perks: string[]
          p_slug: string
          p_tagline: string
        }
        Returns: {
          badge: string
          benefits: NonNullable<Json>
          dot_price: number
          duration_days: number
          highlighted: boolean
          is_active: boolean
          name: string
          perks: string[]
          slug: string
          sort_order: number
          tagline: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "membership_plans"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      assert_can_send_to_conversation: {
        Args: {
          p_conversation_id: string
          p_media_type?: string
          p_media_url?: string
          p_sender_id: string
        }
        Returns: {
          avatar_url: string | null
          created_at: string
          created_by: string | null
          description: string
          direct_pair_key: string | null
          id: string
          last_message_at: string
          last_message_preview: string | null
          only_admins_can_post: boolean
          request_recipient_id: string | null
          request_responded_at: string | null
          request_status: string
          requested_by: string | null
          retention_policy: string
          retention_updated_at: string | null
          retention_updated_by: string | null
          title: string | null
          type: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "conversations"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      assert_user_owns_storage_object: {
        Args: { p_bucket: string; p_object_key: string; p_user_id: string }
        Returns: number
      }
      block_user: { Args: { p_target_id: string }; Returns: undefined }
      can_access_clip_storage_object: {
        Args: { p_object_name: string }
        Returns: boolean
      }
      can_access_private_moment_object: {
        Args: { p_object_name: string }
        Returns: boolean
      }
      can_read_dm_media_object: {
        Args: { p_conversation_id: string; p_object_key: string }
        Returns: boolean
      }
      can_view_hub_content: { Args: { _hub: string }; Returns: boolean }
      can_view_moment: {
        Args: { _moment_id: string; _viewer?: string }
        Returns: boolean
      }
      can_view_profile_content: {
        Args: { _profile_id: string }
        Returns: boolean
      }
      cancel_my_dot_subscription: { Args: { p_reason?: string }; Returns: Json }
      chat_retention_policy_from_rank: {
        Args: { p_rank: number }
        Returns: string
      }
      chat_retention_policy_rank: {
        Args: { p_policy: string }
        Returns: number
      }
      check_feature_entitlement: {
        Args: {
          p_feature_key: string
          p_log_denial?: boolean
          p_min_tier: string
          p_surface?: string
          p_user_id: string
        }
        Returns: Json
      }
      check_server_rate_limit: {
        Args: { p_action: string; p_limit?: number; p_window_seconds?: number }
        Returns: Json
      }
      claim_daily_dot: { Args: Record<PropertyKey, never>; Returns: Json }
      claim_media_deletion_jobs: {
        Args: { p_batch_size?: number }
        Returns: {
          attempt_count: number
          bucket: string
          claimed_at: string | null
          created_at: string
          derivative_keys: string[]
          id: string
          last_error: string | null
          max_attempts: number
          next_retry_at: string
          object_key: string
          owner_id: string | null
          processed_at: string | null
          provider: string
          size_bytes: number
          source_id: string | null
          source_type: string
          status: string
        }[]
        SetofOptions: {
          from: "*"
          to: "media_deletion_queue"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      complete_media_deletion_job: {
        Args: { p_error?: string; p_job_id: string; p_success: boolean }
        Returns: undefined
      }
      complete_my_onboarding: {
        Args: {
          _avatar_url?: string
          _bio?: string
          _country?: string
          _display_name?: string
          _interests?: string[]
          _mark_complete?: boolean
          _participation_pathways?: string[]
          _skip?: boolean
          _username?: string
        }
        Returns: {
          appearance_preferences: NonNullable<Json>
          avatar_url: string | null
          bio: string
          country: string
          created_at: string
          display_name: string
          id: string
          interests: string[]
          location: string
          low_bandwidth_mode: boolean
          onboarding_completed_at: string | null
          participation_pathways: string[]
          preferred_locale: string
          profile_visibility: string
          username: string
          website_url: string | null
        }
        SetofOptions: {
          from: "*"
          to: "profiles"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      compute_retention_expires_at: {
        Args: { p_base_time?: string; p_policy: string }
        Returns: string
      }
      create_boost_campaign: {
        Args: {
          p_audience?: string
          p_content_id: string
          p_content_type: string
          p_duration_hours: number
          p_idempotency_key?: string
          p_target_interests?: string[]
          p_target_regions?: string[]
        }
        Returns: Json
      }
      create_conversation: { Args: { p_recipient_id: string }; Returns: string }
      create_dot_topup_intent: {
        Args: {
          p_currency?: string
          p_dot_amount: number
          p_fiat_amount_minor?: number
          p_rail?: string
        }
        Returns: Json
      }
      create_group_conversation: {
        Args: {
          p_description?: string
          p_member_ids?: string[]
          p_only_admins_can_post?: boolean
          p_title: string
        }
        Returns: string
      }
      create_hub: {
        Args: {
          _access?: string
          _category?: string
          _description?: string
          _name: string
          _resources?: Json
          _rules?: string
          _slug: string
          _tagline?: string
        }
        Returns: Json
      }
      create_hub_invite: {
        Args: { _days?: number; _hub: string; _max_uses?: number }
        Returns: string
      }
      create_oauth_authorization_code: {
        Args: {
          p_client_id: string
          p_code_challenge: string
          p_code_hash: string
          p_redirect_uri: string
          p_scopes: string[]
        }
        Returns: Json
      }
      create_signal: {
        Args: {
          _description?: string
          _institution_type?: string
          _name: string
          _slug: string
          _tagline?: string
          _website_url?: string
        }
        Returns: Json
      }
      decline_message_request: {
        Args: { p_conversation_id: string }
        Returns: Json
      }
      delete_hub: { Args: { _hub: string }; Returns: undefined }
      delete_reping: { Args: { _reping_id: string }; Returns: undefined }
      delete_user_account: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      edit_private_message: {
        Args: { p_content: string; p_message_id: string }
        Returns: Json
      }
      editor_decide_spotlight_candidate: {
        Args: {
          p_candidate_id: string
          p_internal_notes?: string
          p_scores?: Json
          p_selection_reason: string
          p_status: string
          p_weighted_total?: number
        }
        Returns: {
          ai_advisory_summary: string | null
          business_id: string | null
          created_at: string
          created_by: string | null
          evidence_urls: string[]
          founder_id: string
          headline: string
          human_approved_at: string | null
          human_approved_by: string | null
          id: string
          is_private_submission: boolean
          pro_verified_at: string | null
          problem_statement: string
          selection_reason: string
          source_ref_id: string | null
          source_type: string
          status: string
          story_pitch: string
          traction_evidence: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "spotlight_candidates"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      editor_publish_spotlight: {
        Args: {
          p_business_description: string
          p_business_id: string
          p_candidate_id: string
          p_correction_note?: string
          p_dot_tags: string[]
          p_editorial_intro: string
          p_evidence_achievements: string[]
          p_featured_clip_ids: string[]
          p_featured_ping_ids: string[]
          p_founder_id: string
          p_founder_portrait_url?: string
          p_founder_story: string
          p_problem_solved: string
          p_product_solution: string
          p_slug: string
          p_status?: string
          p_title: string
          p_video_interview_url?: string
        }
        Returns: {
          business_description: string
          business_id: string | null
          candidate_id: string | null
          correction_note: string
          created_at: string
          distribution_config: NonNullable<Json>
          dot_tags: string[]
          editor_id: string | null
          editorial_intro: string
          evidence_achievements: string[]
          featured_clip_ids: string[]
          featured_moment_ids: string[]
          featured_ping_ids: string[]
          founder_id: string
          founder_portrait_url: string | null
          founder_story: string
          id: string
          media_urls: string[]
          problem_solved: string
          product_solution: string
          published_at: string | null
          published_by_official_account: boolean
          retracted_at: string | null
          scheduled_for: string | null
          slug: string
          status: string
          template_layout: string
          title: string
          updated_at: string
          video_interview_url: string | null
        }
        SetofOptions: {
          from: "*"
          to: "spotlight_publications"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      enqueue_media_object_deletion: {
        Args: {
          p_default_bucket: string
          p_derivative_keys?: string[]
          p_media_ref: string
          p_owner_id?: string
          p_size_bytes?: number
          p_source_id?: string
          p_source_type: string
        }
        Returns: boolean
      }
      enqueue_orphaned_staging_media: {
        Args: { p_batch_size?: number; p_older_than_hours?: number }
        Returns: number
      }
      ensure_my_profile: {
        Args: Record<PropertyKey, never>
        Returns: {
          appearance_preferences: NonNullable<Json>
          avatar_url: string | null
          bio: string
          country: string
          created_at: string
          display_name: string
          id: string
          interests: string[]
          location: string
          low_bandwidth_mode: boolean
          onboarding_completed_at: string | null
          participation_pathways: string[]
          preferred_locale: string
          profile_visibility: string
          username: string
          website_url: string | null
        }
        SetofOptions: {
          from: "*"
          to: "profiles"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      export_my_account_data: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_chat_retention_metrics: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_conversation_retention_info: {
        Args: { p_conversation_id: string }
        Returns: Json
      }
      get_creator_analytics: { Args: { _days?: number }; Returns: Json }
      get_creator_economic_summary: { Args: { _days?: number }; Returns: Json }
      get_effective_user_entitlements: {
        Args: { p_user_id?: string }
        Returns: Json
      }
      get_message_read_summary: { Args: { _message_id: string }; Returns: Json }
      get_monetization_foundation: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_my_admin_profile: { Args: Record<PropertyKey, never>; Returns: Json }
      get_my_business_enquiries: {
        Args: Record<PropertyKey, never>
        Returns: {
          business_id: string
          created_at: string
          customer_id: string
          enquiry_type: string
          first_response_at: string
          id: string
          lead_status: string
          message: string
          offering_id: string
          preferred_date: string
          reply_message: string
          subject: string
          updated_at: string
        }[]
      }
      get_my_chat_retention_entitlement: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_my_conversations_summary: {
        Args: { _limit?: number; _offset?: number }
        Returns: Json
      }
      get_my_dot_summary: { Args: Record<PropertyKey, never>; Returns: Json }
      get_oauth_app_public_info: {
        Args: { p_client_id: string }
        Returns: Json
      }
      get_or_create_conversation: {
        Args: { p_recipient_id: string }
        Returns: string
      }
      get_or_create_direct_conversation: {
        Args: { p_target_user_id: string }
        Returns: string
      }
      get_public_account_tier: { Args: { _user_id: string }; Returns: string }
      get_public_account_tiers: {
        Args: { p_user_ids: string[] }
        Returns: Json
      }
      get_public_verification_badges: {
        Args: { _user_id: string }
        Returns: Json
      }
      get_signal_post_analytics: { Args: { _post_id: string }; Returns: Json }
      get_user_privacy: { Args: { _user: string }; Returns: Json }
      has_active_pro_membership: {
        Args: { _user_id: string }
        Returns: boolean
      }
      has_admin_access: { Args: Record<PropertyKey, never>; Returns: boolean }
      has_admin_permission: { Args: { p_permission: string }; Returns: boolean }
      has_admin_permission_for_user: {
        Args: { p_permission: string; p_user_id: string }
        Returns: boolean
      }
      has_block_between: {
        Args: { _user_a: string; _user_b: string }
        Returns: boolean
      }
      hide_or_delete_conversation: {
        Args: { p_conversation_id: string }
        Returns: undefined
      }
      hub_role: { Args: { _hub: string; _user: string }; Returns: string }
      invite_to_hub: {
        Args: { _hub: string; _username: string }
        Returns: undefined
      }
      is_admin: { Args: { _user?: string }; Returns: boolean }
      is_allowed_storage_bucket: {
        Args: { p_bucket: string }
        Returns: boolean
      }
      is_blocked_with: { Args: { _other_user_id: string }; Returns: boolean }
      is_business_member: {
        Args: { _business_id: string; _roles?: string[]; _user_id?: string }
        Returns: boolean
      }
      is_close_circle_member: {
        Args: { _member_id?: string; _owner_id: string }
        Returns: boolean
      }
      is_conversation_blocked_for_me: {
        Args: { _conversation_id: string }
        Returns: boolean
      }
      is_conversation_member: {
        Args: { _conversation_id: string; _user_id?: string }
        Returns: boolean
      }
      is_financial_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_in_close_circle: {
        Args: { _author: string; _viewer: string }
        Returns: boolean
      }
      is_learn_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_mutual_follow: {
        Args: { _user_a: string; _user_b: string }
        Returns: boolean
      }
      is_ping_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_platform_owner: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_spotlight_editor: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      is_storage_object_actively_referenced: {
        Args: { p_bucket: string; p_object_key: string }
        Returns: boolean
      }
      is_storage_object_pending_deletion: {
        Args: { p_bucket: string; p_object_key: string }
        Returns: boolean
      }
      join_hub: { Args: { _hub: string; _token?: string }; Returns: string }
      leave_hub: { Args: { _hub: string }; Returns: undefined }
      lookup_authoritative_storage_object: {
        Args: { p_bucket: string; p_object_key: string }
        Returns: {
          mime_type: string
          object_exists: boolean
          owner_id: string
          size_bytes: number
        }[]
      }
      manage_hub_member: {
        Args: { _action: string; _hub: string; _role?: string; _user: string }
        Returns: undefined
      }
      manage_signal_publisher: {
        Args: {
          _action: string
          _role?: string
          _signal: string
          _username: string
        }
        Returns: undefined
      }
      mark_conversation_read: {
        Args: { p_conversation_id: string }
        Returns: undefined
      }
      mark_hub_broadcast_read: {
        Args: { _broadcast_id: string }
        Returns: undefined
      }
      mark_hub_messages_read: {
        Args: { _hub_id: string; _message_ids: string[] }
        Returns: undefined
      }
      mark_notifications_read: {
        Args: { p_notification_ids?: string[] }
        Returns: number
      }
      mark_signal_read: { Args: { _post_id: string }; Returns: undefined }
      moderate_hub_ping: {
        Args: { _action: string; _hub: string; _ping: string }
        Returns: undefined
      }
      nominate_for_spotlight: {
        Args: {
          p_business_id?: string
          p_founder_id: string
          p_reason: string
          p_source_ref_id?: string
          p_source_type?: string
          p_supporting_links?: string[]
        }
        Returns: Json
      }
      owner_appoint_admin: {
        Args: { p_reason: string; p_role: string; p_target_user_id: string }
        Returns: Json
      }
      owner_revoke_admin: {
        Args: { p_reason?: string; p_role?: string; p_target_user_id: string }
        Returns: Json
      }
      owner_set_user_permission: {
        Args: {
          p_effect: string
          p_permission: string
          p_reason: string
          p_target_user_id: string
        }
        Returns: Json
      }
      process_expired_private_messages_batch: {
        Args: { p_batch_size?: number }
        Returns: Json
      }
      publish_moment_as_clip: {
        Args: {
          p_caption?: string
          p_dot_tags?: string[]
          p_moment_id: string
          p_visibility?: string
        }
        Returns: {
          caption: string
          captions_text: string | null
          created_at: string
          creator_id: string
          dot_tags: string[]
          duration_sec: number | null
          hidden_at: string | null
          id: string
          likes_count: number
          linked_ping_id: string | null
          poster_url: string | null
          processing_status: string
          replies_count: number
          saves_count: number
          shares_count: number
          source_moment_id: string | null
          updated_at: string
          video_url: string
          views_count: number
          visibility: string
        }
        SetofOptions: {
          from: "*"
          to: "ping_clips"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      recalculate_private_message_save_state: {
        Args: { p_message_id: string }
        Returns: undefined
      }
      record_boost_event: {
        Args: { p_campaign_id: string; p_event_type: string }
        Returns: undefined
      }
      record_clip_share: { Args: { p_clip_id: string }; Returns: undefined }
      record_clip_view: { Args: { p_clip_id: string }; Returns: number }
      record_download_attribution: {
        Args: {
          p_app_version?: string
          p_event_kind: string
          p_platform?: string
          p_referral_source?: string
          p_source_site?: string
          p_utm_campaign?: string
          p_utm_source?: string
        }
        Returns: undefined
      }
      record_network_event: {
        Args: {
          _attribution?: Json
          _dedupe_key?: string
          _event_type: string
          _metadata?: Json
          _source?: string
          _target_id?: string
          _target_type?: string
        }
        Returns: string
      }
      record_ping_video_view: {
        Args: {
          p_completed?: boolean
          p_ping_id: string
          p_watch_seconds?: number
        }
        Returns: Json
      }
      record_presence_heartbeat: {
        Args: { p_surface?: string }
        Returns: undefined
      }
      record_share_event: {
        Args: {
          p_destination?: string
          p_event_kind: string
          p_referrer_domain?: string
          p_share_code?: string
          p_target_id: string
          p_target_type: string
        }
        Returns: string
      }
      record_spotlight_event: {
        Args: {
          p_channel: string
          p_event_type: string
          p_publication_id: string
        }
        Returns: undefined
      }
      record_verified_economic_outcome: {
        Args: {
          _beneficiary_user_id: string
          _currency: string
          _external_reference?: string
          _gross_amount_minor: number
          _lead_event_id?: string
          _metadata?: Json
          _outcome_type: string
          _payer_user_id: string
          _platform_fee_minor?: number
          _provider?: string
          _settlement_status?: string
          _target_id?: string
          _target_type?: string
          _verified_by?: string
        }
        Returns: string
      }
      register_early_access: {
        Args: {
          p_device_model?: string
          p_email: string
          p_notes?: string
          p_platform: string
          p_referral_source?: string
          p_source_site?: string
          p_utm_campaign?: string
          p_utm_medium?: string
          p_utm_source?: string
        }
        Returns: Json
      }
      register_my_media_asset: {
        Args: {
          p_bucket: string
          p_content_sha256?: string
          p_conversation_id?: string
          p_hub_id?: string
          p_media_kind: string
          p_mime_type?: string
          p_moment_id?: string
          p_object_key: string
        }
        Returns: Json
      }
      register_server_media_asset: {
        Args: {
          p_bucket: string
          p_conversation_id?: string
          p_hub_id?: string
          p_media_kind: string
          p_mime_type?: string
          p_moment_id?: string
          p_object_key: string
          p_owner_id: string
          p_provider: string
          p_size_bytes: number
        }
        Returns: Json
      }
      remove_group_member: {
        Args: { p_conversation_id: string; p_target_user_id: string }
        Returns: boolean
      }
      remove_moment_from_highlight: {
        Args: { _highlight_id: string; _moment_id: string }
        Returns: undefined
      }
      remove_signal_publisher: {
        Args: { _signal: string; _user: string }
        Returns: undefined
      }
      reping_moment: {
        Args: { _audience?: string; _caption?: string; _moment_id: string }
        Returns: string
      }
      request_signal_verification: {
        Args: { _details?: Json; _signal: string }
        Returns: undefined
      }
      resolve_canonical_membership_tier: {
        Args: { p_user_id: string }
        Returns: string
      }
      resolve_conversation_max_retention_policy: {
        Args: { p_conversation_id: string }
        Returns: string
      }
      resolve_user_chat_retention_entitlement: {
        Args: { p_user_id: string }
        Returns: Json
      }
      reverse_dot_topup_intent: {
        Args: { p_provider_reference: string; p_reason: string }
        Returns: Json
      }
      review_verification_request: {
        Args: {
          _reviewer_note?: string
          _status: string
          _verification_id: string
        }
        Returns: {
          business_id: string | null
          created_at: string
          evidence_url: string | null
          expires_at: string | null
          id: string
          organization_name: string
          pathway_type: string
          reviewed_at: string | null
          reviewer_id: string | null
          reviewer_note: string
          status: string
          submission_note: string
          updated_at: string
          user_id: string
          verification_domain: string
          verified_at: string | null
          verified_display_name: string | null
        }
        SetofOptions: {
          from: "*"
          to: "account_verifications"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      review_verification_request_v2: {
        Args: {
          _expires_at?: string
          _reviewer_note?: string
          _status: string
          _verification_id: string
        }
        Returns: {
          business_id: string | null
          created_at: string
          evidence_url: string | null
          expires_at: string | null
          id: string
          organization_name: string
          pathway_type: string
          reviewed_at: string | null
          reviewer_id: string | null
          reviewer_note: string
          status: string
          submission_note: string
          updated_at: string
          user_id: string
          verification_domain: string
          verified_at: string | null
          verified_display_name: string | null
        }
        SetofOptions: {
          from: "*"
          to: "account_verifications"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      revoke_hub_invite: { Args: { _invite: string }; Returns: undefined }
      save_profile_connection: {
        Args: {
          _handle: string
          _is_primary: boolean
          _is_public: boolean
          _platform: string
        }
        Returns: undefined
      }
      send_message: {
        Args: {
          p_content: string
          p_conversation_id: string
          p_media_type?: string
          p_media_url?: string
        }
        Returns: Json
      }
      send_private_message: {
        Args: {
          p_content: string
          p_conversation_id: string
          p_media_type?: string
          p_media_url?: string
        }
        Returns: Json
      }
      set_conversation_retention_policy: {
        Args: { p_conversation_id: string; p_policy: string }
        Returns: Json
      }
      set_my_default_chat_retention: {
        Args: { p_policy: string }
        Returns: Json
      }
      settle_dot_topup_intent: {
        Args: {
          p_currency: string
          p_provider_event_id: string
          p_provider_reference: string
          p_verified_amount_minor: number
        }
        Returns: Json
      }
      share_ping_to_hub: {
        Args: { _hub: string; _intent?: string; _ping: string }
        Returns: undefined
      }
      signal_role: { Args: { _signal: string; _user: string }; Returns: string }
      submit_learn_assessment: {
        Args: { p_course_slug: string; p_score: number }
        Returns: Json
      }
      submit_learn_lesson_progress: {
        Args: {
          p_course_slug: string
          p_exercise_submission?: string
          p_lesson_id: string
        }
        Returns: {
          assessment_attempts: number
          assessment_passed: boolean
          assessment_score: number | null
          certificate_code: string | null
          certificate_issued_at: string | null
          completed_at: string | null
          completed_lesson_ids: string[]
          course_slug: string
          id: string
          milestones_completed: number
          submitted_exercises: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "learn_course_progress"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      submit_signal_application: {
        Args: {
          p_cover_note: string
          p_opportunity_id: string
          p_portfolio_url?: string
        }
        Returns: Json
      }
      submit_spotlight_story: {
        Args: {
          p_business_id?: string
          p_evidence_urls?: string[]
          p_headline: string
          p_problem_statement?: string
          p_story_pitch: string
          p_traction_evidence?: string
        }
        Returns: {
          ai_advisory_summary: string | null
          business_id: string | null
          created_at: string
          created_by: string | null
          evidence_urls: string[]
          founder_id: string
          headline: string
          human_approved_at: string | null
          human_approved_by: string | null
          id: string
          is_private_submission: boolean
          pro_verified_at: string | null
          problem_statement: string
          selection_reason: string
          source_ref_id: string | null
          source_type: string
          status: string
          story_pitch: string
          traction_evidence: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "spotlight_candidates"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      submit_verification_request: {
        Args: {
          _evidence_url?: string
          _organization_name?: string
          _pathway_type: string
          _submission_note?: string
          _verification_domain: string
        }
        Returns: {
          business_id: string | null
          created_at: string
          evidence_url: string | null
          expires_at: string | null
          id: string
          organization_name: string
          pathway_type: string
          reviewed_at: string | null
          reviewer_id: string | null
          reviewer_note: string
          status: string
          submission_note: string
          updated_at: string
          user_id: string
          verification_domain: string
          verified_at: string | null
          verified_display_name: string | null
        }
        SetofOptions: {
          from: "*"
          to: "account_verifications"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      subscribe_with_dots: {
        Args: { p_idempotency_key: string; p_plan_slug: string }
        Returns: Json
      }
      sync_my_learn_entitlements: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      toggle_follow_signal: { Args: { _signal: string }; Returns: boolean }
      toggle_hub_message_reaction: {
        Args: { _message_id: string; _reaction?: string }
        Returns: Json
      }
      toggle_like_moment: {
        Args: { _moment_id: string; _reaction?: string }
        Returns: boolean
      }
      toggle_pin_private_message: {
        Args: { p_message_id: string }
        Returns: Json
      }
      toggle_ping_reaction: {
        Args: { _ping_id: string; _reaction: string }
        Returns: Json
      }
      toggle_private_message_reaction: {
        Args: { p_emoji: string; p_message_id: string }
        Returns: Json
      }
      toggle_save_private_message: {
        Args: { p_message_id: string; p_save: boolean }
        Returns: Json
      }
      unblock_user: { Args: { p_target_id: string }; Returns: undefined }
      update_conversation_member_prefs: {
        Args: {
          p_conversation_id: string
          p_is_archived?: boolean
          p_is_muted?: boolean
        }
        Returns: Json
      }
      update_group_conversation: {
        Args: {
          p_conversation_id: string
          p_description?: string
          p_only_admins_can_post?: boolean
          p_title?: string
        }
        Returns: Json
      }
      update_group_member_role: {
        Args: {
          p_conversation_id: string
          p_role: string
          p_target_user_id: string
        }
        Returns: boolean
      }
      update_highlight: {
        Args: {
          _cover_url?: string
          _highlight_id: string
          _is_private?: boolean
          _title: string
        }
        Returns: undefined
      }
      update_hub: {
        Args: {
          _access?: string
          _category?: string
          _description?: string
          _hub: string
          _name: string
          _resources?: Json
          _rules?: string
          _tagline?: string
        }
        Returns: {
          access: string
          allow_member_broadcasts: boolean
          avatar_url: string | null
          category: string
          created_at: string
          description: string
          hidden_at: string | null
          id: string
          member_count: number
          member_limit: number
          membership_model: string
          name: string
          owner_id: string
          ping_count: number
          resources: NonNullable<Json>
          rules: string
          slug: string
          tagline: string
          updated_at: string
          verification_status: string
          verified: boolean
        }
        SetofOptions: {
          from: "*"
          to: "hubs"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      update_my_boost_status: {
        Args: { p_campaign_id: string; p_status: string }
        Returns: {
          audience: string
          clicks_count: number
          content_id: string
          content_type: string
          created_at: string
          dot_cost: number
          duration_hours: number
          ends_at: string
          engagement_count: number
          id: string
          idempotency_key: string | null
          impressions_count: number
          moderation_note: string
          reach_count: number
          receipt_number: string
          starts_at: string
          status: string
          target_interests: string[]
          target_regions: string[]
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "boost_campaigns"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      update_signal: {
        Args: {
          _avatar_url?: string
          _description?: string
          _institution_type?: string
          _name: string
          _signal: string
          _tagline?: string
          _website_url?: string
        }
        Returns: Json
      }
      update_signal_application_status: {
        Args: { p_application_id: string; p_status: string }
        Returns: Json
      }
      upgrade_account_with_dots: {
        Args: { _billing_cycle?: string; _tier: string }
        Returns: Json
      }
      validate_storage_object_scope: {
        Args: { p_bucket: string; p_object_key: string }
        Returns: boolean
      }
      verify_api_key_hash: { Args: { p_key_hash: string }; Returns: Json }
      verify_signal: {
        Args: { _signal: string; _status: string }
        Returns: undefined
      }
      view_moment: { Args: { _moment_id: string }; Returns: undefined }
      vote_ping_poll: {
        Args: { _option_id: string; _poll_id: string }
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
